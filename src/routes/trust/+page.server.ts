// Trusting a device: enter TRUST_KEY once (or open /trust?key=...) and this browser
// gets a long-lived cookie that lets it make changes (without it, it can only view).
import { fail, redirect } from '@sveltejs/kit';
import { recordFailedTrustAttempt, trustAttemptsExhausted } from '#lib/features/devices/guard.server.ts';
import { forgetDevice, isCorrectKey, isTrustConfigured, trustDevice } from '#lib/features/devices/trust.server.ts';
import type { Actions, PageServerLoad } from './$types';

const LOCKED = 'Too many wrong attempts. Try again in an hour.';
const WRONG = 'That key is not correct.';

async function attempt(key: string): Promise<string | null> {
	if (await trustAttemptsExhausted()) return LOCKED;
	if (isCorrectKey(key)) return null;
	await recordFailedTrustAttempt();
	return WRONG;
}

export const load: PageServerLoad = async ({ url, cookies, locals }) => {
	const configured = isTrustConfigured();
	const key = url.searchParams.get('key');
	let problem: string | null = null;
	if (configured && key && !locals.device.trusted) {
		problem = await attempt(key);
		if (!problem) {
			trustDevice(cookies);
			redirect(303, '/');
		}
	}
	return { configured, problem };
};

export const actions: Actions = {
	trust: async ({ request, cookies }) => {
		const key = String((await request.formData()).get('key') ?? '');
		const problem = await attempt(key);
		if (problem) return fail(400, { problem });
		trustDevice(cookies);
		redirect(303, '/');
	},
	forget: async ({ cookies }) => {
		forgetDevice(cookies);
		redirect(303, '/settings');
	}
};
