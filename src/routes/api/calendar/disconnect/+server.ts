import { disconnect } from '#lib/features/calendar/calendar.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	await guard(event, 'admin');
	await disconnect();
	return new Response(null, { status: 204 });
};
