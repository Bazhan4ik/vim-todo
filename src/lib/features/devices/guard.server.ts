// Write limits for unrecognized devices. Every mutating route calls `guard()` first.
// Usage is recorded in the `guard_events` collection (auto-expiring).
import { error, type RequestEvent } from '@sveltejs/kit';
import { collection } from '#lib/core/db.server.ts';
import { MINUTE } from '#lib/core/time.ts';
import { TRUST_ATTEMPTS, UNTRUSTED_LIMITS } from './policy';
import type { GuardAction } from './types';

interface GuardEventDoc {
	action: string;
	at: Date;
}

const events = () =>
	collection<GuardEventDoc>('guard_events', (col) =>
		col.createIndex({ at: 1 }, { expireAfterSeconds: 24 * 60 * 60 })
	);

async function used(action: string, windowMinutes: number): Promise<number> {
	const since = new Date(Date.now() - windowMinutes * MINUTE);
	return (await events()).countDocuments({ action, at: { $gte: since } });
}

async function record(action: string, count: number) {
	const at = new Date();
	await (await events()).insertMany(Array.from({ length: count }, () => ({ action, at })));
}

/**
 * Allows the request, or responds 403/429. Trusted devices always pass.
 * `count` is how many items the request adds/removes/changes.
 */
export async function guard(event: RequestEvent, action: GuardAction, count = 1): Promise<void> {
	if (event.locals.device.trusted || count <= 0) return;

	if (action === 'admin') {
		error(403, {
			message: 'This device is not recognized. Open /trust on it to unlock this action.',
			code: 'untrusted'
		});
	}

	const limit = UNTRUSTED_LIMITS[action];
	if ((await used(action, limit.windowMinutes)) + count > limit.max) {
		const verb = { create: 'add', delete: 'remove', edit: 'change' }[action];
		error(429, {
			message: `This device is not recognized, so it can only ${verb} ${limit.max} items per ${limit.windowMinutes} minutes. Open /trust to lift the limit.`,
			code: 'untrusted_limit'
		});
	}
	await record(action, count);
}

/** Brute-force protection for the /trust form. */
export async function trustAttemptsExhausted(): Promise<boolean> {
	return (await used('trust-fail', TRUST_ATTEMPTS.windowMinutes)) >= TRUST_ATTEMPTS.max;
}

export async function recordFailedTrustAttempt() {
	await record('trust-fail', 1);
}
