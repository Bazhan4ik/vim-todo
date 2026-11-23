// Only trusted devices can change anything. Every mutating route calls `guard()` first.
// Failed /trust attempts are recorded in the `guard_events` collection (auto-expiring).
import { error, type RequestEvent } from '@sveltejs/kit';
import { collection } from '#lib/core/db.server.ts';
import { MINUTE } from '#lib/core/time.ts';
import { READ_ONLY_MESSAGE, TRUST_ATTEMPTS } from './policy';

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

/** Allows the request on a trusted device; responds 403 everywhere else. */
export function guard(event: RequestEvent): void {
	if (!event.locals.device.trusted) error(403, { message: READ_ONLY_MESSAGE, code: 'read_only' });
}

/** Brute-force protection for the /trust form. */
export async function trustAttemptsExhausted(): Promise<boolean> {
	return (await used('trust-fail', TRUST_ATTEMPTS.windowMinutes)) >= TRUST_ATTEMPTS.max;
}

export async function recordFailedTrustAttempt() {
	await (await events()).insertOne({ action: 'trust-fail', at: new Date() });
}
