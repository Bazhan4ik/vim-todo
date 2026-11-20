// Folds (`za`) are remembered per device in a cookie, so the server already renders the
// list folded the way it was left (no flash of everything open on load).

export const FOLDS_COOKIE = 'folds';

/** A cookie holds about 4 KB: that is room for this many ids. */
const MAX_REMEMBERED = 80;
const ID = /^[\w-]{1,64}$/;

/** The folded line ids in the cookie's value. */
export function readFolds(value: string | undefined): string[] {
	return (value ?? '').split(',').filter((id) => ID.test(id)).slice(-MAX_REMEMBERED);
}

/** Remembers the folded lines on this device (browser only). */
export function rememberFolds(ids: readonly string[]) {
	const value = ids.filter((id) => ID.test(id)).slice(-MAX_REMEMBERED).join(',');
	const maxAge = value ? 365 * 24 * 60 * 60 : 0;
	document.cookie = `${FOLDS_COOKIE}=${value}; path=/; max-age=${maxAge}; samesite=lax`;
}
