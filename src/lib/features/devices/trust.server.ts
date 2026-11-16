// Device trust: a signed cookie derived from TRUST_KEY. Stateless — changing
// TRUST_KEY revokes every device at once.
import { createHmac, timingSafeEqual } from 'node:crypto';
import type { Cookies } from '@sveltejs/kit';
import { TRUST_KEY } from '$app/env/private';
import { DAY } from '#lib/core/time.ts';
import { TRUST_COOKIE, TRUST_COOKIE_MAX_AGE_DAYS } from './policy';

function safeEqual(a: string, b: string): boolean {
	const left = Buffer.from(a);
	const right = Buffer.from(b);
	return left.length === right.length && timingSafeEqual(left, right);
}

function expectedToken(): string | null {
	if (!TRUST_KEY) return null;
	return createHmac('sha256', TRUST_KEY).update('control-panel:trusted-device:v1').digest('base64url');
}

export function isTrustConfigured(): boolean {
	return Boolean(TRUST_KEY);
}

export function isTrusted(cookies: Cookies): boolean {
	const expected = expectedToken();
	const actual = cookies.get(TRUST_COOKIE);
	return Boolean(expected && actual && safeEqual(actual, expected));
}

export function isCorrectKey(key: string): boolean {
	return Boolean(TRUST_KEY) && safeEqual(key.trim(), TRUST_KEY!);
}

export function trustDevice(cookies: Cookies) {
	const token = expectedToken();
	if (!token) return;
	cookies.set(TRUST_COOKIE, token, {
		path: '/',
		httpOnly: true,
		sameSite: 'lax',
		maxAge: (TRUST_COOKIE_MAX_AGE_DAYS * DAY) / 1000
	});
}

export function forgetDevice(cookies: Cookies) {
	cookies.delete(TRUST_COOKIE, { path: '/' });
}
