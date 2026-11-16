// Step 2 of linking Google Calendar: Google redirects back here with a one-time code.
import { redirect } from '@sveltejs/kit';
import { finishConnect } from '#lib/features/calendar/calendar.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
	await guard(event, 'admin');
	const { url, cookies } = event;
	const expected = cookies.get('cp_oauth_state');
	cookies.delete('cp_oauth_state', { path: '/api/calendar' });

	let problem: string | null = null;
	const code = url.searchParams.get('code');
	if (url.searchParams.get('error')) problem = 'Google sign-in was cancelled.';
	else if (!code || !expected || url.searchParams.get('state') !== expected) problem = 'Sign-in expired. Please try again.';
	else {
		try {
			await finishConnect(code, url.origin);
		} catch (err) {
			problem = err instanceof Error ? err.message : 'Could not connect the calendar.';
		}
	}
	redirect(303, problem ? `/settings?calendar=${encodeURIComponent(problem)}` : '/settings');
};
