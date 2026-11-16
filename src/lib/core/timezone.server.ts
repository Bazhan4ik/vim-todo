import { APP_TIMEZONE } from '$app/env/private';
import { isValidTimeZone } from './time';

/**
 * The timezone to reason in: the one the browser reports if given, otherwise
 * APP_TIMEZONE (used by the Claude connector, which has no browser).
 */
export function resolveTimeZone(requested?: string | null): string {
	if (requested && isValidTimeZone(requested)) return requested;
	return isValidTimeZone(APP_TIMEZONE) ? APP_TIMEZONE : 'UTC';
}
