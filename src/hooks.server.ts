import type { Handle } from '@sveltejs/kit/hooks';
import { isTrusted } from '#lib/features/devices/trust.server.ts';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.device = { trusted: isTrusted(event.cookies) };
	return resolve(event);
};
