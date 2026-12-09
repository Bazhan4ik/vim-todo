// Light or dark, remembered per device in a cookie. The server reads it (hooks.server.ts)
// and renders `<html data-theme="...">`, so the page never flashes the other theme; the
// colors themselves are the tokens in app.css.

export const THEMES = ['light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_COOKIE = 'theme';

/** The theme in the cookie's value (light when there is none). */
export function readTheme(value: string | undefined): Theme {
	return value === 'dark' ? 'dark' : 'light';
}

/** Shows the theme now and remembers it on this device (browser only). */
export function applyTheme(theme: Theme) {
	document.documentElement.dataset.theme = theme;
	document.cookie = `${THEME_COOKIE}=${theme}; path=/; max-age=${365 * 24 * 60 * 60}; samesite=lax`;
}
