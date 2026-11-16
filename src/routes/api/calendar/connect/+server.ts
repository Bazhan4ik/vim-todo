// Step 1 of linking Google Calendar: send the browser to Google's consent screen.
import { redirect } from '@sveltejs/kit';
import { connectUrl } from '#lib/features/calendar/calendar.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async (event) => {
	await guard(event, 'admin');
	const state = crypto.randomUUID();
	event.cookies.set('cp_oauth_state', state, { path: '/api/calendar', httpOnly: true, sameSite: 'lax', maxAge: 600 });
	// SvelteKit refuses redirects that leave the site unless the destination is allowed here.
	redirect(302, connectUrl(event.url.origin, state), { external: ['https://accounts.google.com'] });
};
