// Raw Google OAuth + Calendar REST calls. No state, no database: see calendar.server.ts
// for token storage and caching. Replace this file to support another calendar provider.
import { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET } from '$app/env/private';
import type { CalendarEvent } from './types';

const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const REVOKE_URL = 'https://oauth2.googleapis.com/revoke';
const API = 'https://www.googleapis.com/calendar/v3';

export interface TokenResponse {
	accessToken: string;
	expiresAt: number;
	refreshToken?: string;
}

export function isConfigured(): boolean {
	return Boolean(GOOGLE_CLIENT_ID && GOOGLE_CLIENT_SECRET);
}

export function buildAuthUrl(redirectUri: string, state: string): string {
	const params = new URLSearchParams({
		client_id: GOOGLE_CLIENT_ID ?? '',
		redirect_uri: redirectUri,
		response_type: 'code',
		scope: SCOPE,
		access_type: 'offline',
		prompt: 'consent',
		state
	});
	return `${AUTH_URL}?${params}`;
}

async function tokenRequest(body: Record<string, string>): Promise<TokenResponse> {
	const res = await fetch(TOKEN_URL, {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({
			client_id: GOOGLE_CLIENT_ID ?? '',
			client_secret: GOOGLE_CLIENT_SECRET ?? '',
			...body
		})
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) {
		throw new Error(`Google sign-in failed: ${data.error_description ?? data.error ?? res.status}`);
	}
	return {
		accessToken: data.access_token,
		expiresAt: Date.now() + (data.expires_in ?? 3600) * 1000,
		refreshToken: data.refresh_token
	};
}

export function exchangeCode(code: string, redirectUri: string) {
	return tokenRequest({ grant_type: 'authorization_code', code, redirect_uri: redirectUri });
}

export function refreshAccessToken(refreshToken: string) {
	return tokenRequest({ grant_type: 'refresh_token', refresh_token: refreshToken });
}

export async function revokeToken(token: string) {
	await fetch(`${REVOKE_URL}?token=${encodeURIComponent(token)}`, { method: 'POST' }).catch(() => {});
}

async function get<T>(accessToken: string, path: string, params: Record<string, string>): Promise<T> {
	const res = await fetch(`${API}${path}?${new URLSearchParams(params)}`, {
		headers: { authorization: `Bearer ${accessToken}` }
	});
	if (!res.ok) throw new Error(`Google Calendar request failed (${res.status}).`);
	return res.json();
}

interface CalendarListEntry {
	id: string;
	primary?: boolean;
	selected?: boolean;
}

/** The calendars ticked in the user's Google Calendar sidebar, plus the account name. */
export async function listCalendars(
	accessToken: string
): Promise<{ account: string | null; calendarIds: string[] }> {
	const data = await get<{ items?: CalendarListEntry[] }>(accessToken, '/users/me/calendarList', {
		minAccessRole: 'reader',
		maxResults: '250'
	});
	const items = data.items ?? [];
	const primary = items.find((c) => c.primary);
	const selected = items.filter((c) => c.selected || c.primary).map((c) => c.id);
	return { account: primary?.id ?? null, calendarIds: selected.length ? selected : ['primary'] };
}

interface GoogleEvent {
	status?: string;
	summary?: string;
	transparency?: string;
	start?: { dateTime?: string; date?: string };
	end?: { dateTime?: string; date?: string };
	attendees?: { self?: boolean; responseStatus?: string }[];
}

/**
 * Timed events that actually block time: all-day events, events marked "free",
 * cancelled events and declined invitations are skipped.
 */
export async function listBusyEvents(
	accessToken: string,
	calendarId: string,
	from: Date,
	to: Date
): Promise<CalendarEvent[]> {
	const data = await get<{ items?: GoogleEvent[] }>(
		accessToken,
		`/calendars/${encodeURIComponent(calendarId)}/events`,
		{
			timeMin: from.toISOString(),
			timeMax: to.toISOString(),
			singleEvents: 'true',
			orderBy: 'startTime',
			maxResults: '500',
			fields: 'items(status,summary,transparency,start,end,attendees(self,responseStatus))'
		}
	);
	const events: CalendarEvent[] = [];
	for (const item of data.items ?? []) {
		if (item.status === 'cancelled' || item.transparency === 'transparent') continue;
		if (!item.start?.dateTime || !item.end?.dateTime) continue;
		if (item.attendees?.some((a) => a.self && a.responseStatus === 'declined')) continue;
		events.push({
			start: new Date(item.start.dateTime).toISOString(),
			end: new Date(item.end.dateTime).toISOString(),
			title: item.summary ?? 'Busy'
		});
	}
	return events;
}
