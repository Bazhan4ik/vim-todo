// Calendar service: the only calendar API other features use.
// `getBusyEvents()` answers "when am I busy?" and never throws — if the calendar is
// not connected or Google is unreachable, it returns no events.
import { deleteSetting, getSetting, setSetting } from '#lib/core/settings.server.ts';
import { MINUTE } from '#lib/core/time.ts';
import * as google from './google.server';
import type { BusyResult, CalendarEvent, CalendarStatus } from './types';

const SETTING_KEY = 'calendar.google';
const CACHE_TTL = 5 * MINUTE;

interface StoredConnection {
	refreshToken: string;
	accessToken: string;
	expiresAt: number;
	account: string | null;
	calendarIds: string[];
	error: string | null;
}

let cache: { key: string; at: number; events: CalendarEvent[] } | null = null;

export function redirectUri(origin: string): string {
	return `${origin}/api/calendar/callback`;
}

export async function getStatus(): Promise<CalendarStatus> {
	const stored = await getSetting<StoredConnection>(SETTING_KEY);
	return {
		configured: google.isConfigured(),
		connected: Boolean(stored),
		account: stored?.account ?? null,
		error: stored?.error ?? null
	};
}

export function connectUrl(origin: string, state: string): string {
	return google.buildAuthUrl(redirectUri(origin), state);
}

/** Second half of the OAuth flow: stores the tokens Google hands back. */
export async function finishConnect(code: string, origin: string): Promise<void> {
	const tokens = await google.exchangeCode(code, redirectUri(origin));
	if (!tokens.refreshToken) {
		throw new Error('Google did not return a refresh token. Remove the app at myaccount.google.com/permissions and connect again.');
	}
	const { account, calendarIds } = await google.listCalendars(tokens.accessToken);
	await setSetting<StoredConnection>(SETTING_KEY, {
		refreshToken: tokens.refreshToken,
		accessToken: tokens.accessToken,
		expiresAt: tokens.expiresAt,
		account,
		calendarIds,
		error: null
	});
	cache = null;
}

export async function disconnect(): Promise<void> {
	const stored = await getSetting<StoredConnection>(SETTING_KEY);
	if (stored) await google.revokeToken(stored.refreshToken);
	await deleteSetting(SETTING_KEY);
	cache = null;
}

async function freshAccessToken(stored: StoredConnection): Promise<string> {
	if (stored.expiresAt > Date.now() + MINUTE) return stored.accessToken;
	const tokens = await google.refreshAccessToken(stored.refreshToken);
	stored.accessToken = tokens.accessToken;
	stored.expiresAt = tokens.expiresAt;
	return tokens.accessToken;
}

/** Busy blocks between two instants, across all selected calendars. Cached briefly. */
export async function getBusyEvents(from: Date, to: Date): Promise<BusyResult> {
	const stored = await getSetting<StoredConnection>(SETTING_KEY);
	if (!stored || !google.isConfigured()) return { connected: false, events: [] };

	// Round the range so that repeated calls within a few minutes share a cache entry.
	const start = new Date(Math.floor(from.getTime() / CACHE_TTL) * CACHE_TTL);
	const end = new Date(Math.ceil(to.getTime() / CACHE_TTL) * CACHE_TTL);
	const key = `${start.getTime()}-${end.getTime()}`;
	if (cache && cache.key === key && Date.now() - cache.at < CACHE_TTL) {
		return { connected: true, events: cache.events };
	}

	try {
		const accessToken = await freshAccessToken(stored);
		// Pick up calendars added or unticked since the account was linked.
		const { calendarIds } = await google.listCalendars(accessToken);
		const lists = await Promise.all(
			calendarIds.map((id) => google.listBusyEvents(accessToken, id, start, end).catch(() => []))
		);
		const events = lists.flat().sort((a, b) => a.start.localeCompare(b.start));
		cache = { key, at: Date.now(), events };
		await setSetting<StoredConnection>(SETTING_KEY, { ...stored, calendarIds, error: null });
		return { connected: true, events };
	} catch (err) {
		const message = err instanceof Error ? err.message : 'Calendar sync failed.';
		await setSetting<StoredConnection>(SETTING_KEY, { ...stored, error: message }).catch(() => {});
		return { connected: false, events: [] };
	}
}
