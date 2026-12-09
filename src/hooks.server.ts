import type { Handle } from '@sveltejs/kit/hooks';
import { isTrusted } from '#lib/features/devices/trust.server.ts';
import { readTheme, THEME_COOKIE } from '#lib/features/theme/theme.ts';

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.device = { trusted: isTrusted(event.cookies) };
	const theme = readTheme(event.cookies.get(THEME_COOKIE));
	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%theme%', theme)
	});
};
