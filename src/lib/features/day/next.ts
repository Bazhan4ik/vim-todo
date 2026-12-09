// The events coming up, listed beside the list while the day pane is closed. Pure.
import { DAY, HOUR, MINUTE } from '#lib/core/time.ts';
import type { DayEvent } from './blocks';

/**
 * How far ahead the page loads events, so the next ones are found even if they aren't
 * today (and the ones to display, however far off).
 */
export const UPCOMING_DAYS = 7;

/** How many coming-up events are listed, besides the ones to display. */
export const UPCOMING_SHOWN = 3;

/**
 * The events to start after `now` (ms), soonest first: the first `limit`, and every one
 * to display (`display`, ticked in its details) however far down. Of two starting
 * together, the one first in `events`. One that has started isn't coming up any more.
 */
export function upcomingEvents<E extends DayEvent & { display?: boolean }>(
	events: readonly E[],
	now: number,
	limit = UPCOMING_SHOWN
): E[] {
	return events
		.map((event) => ({ event, start: Date.parse(event.start) }))
		.filter(({ start }) => start > now)
		.sort((a, b) => a.start - b.start)
		.filter(({ event }, i) => i < limit || event.display)
		.map(({ event }) => event);
}

/**
 * How long until `ms` from `now`: "in 25 min", "in 1 h 5 min", "in 2 days 3 h". Rounded
 * up to the minute, so it says "in 1 min" until it starts.
 */
export function formatUntil(ms: number, now: number): string {
	const minutes = Math.max(1, Math.ceil((ms - now) / MINUTE));
	const days = Math.floor((minutes * MINUTE) / DAY);
	const hours = Math.floor(((minutes * MINUTE) % DAY) / HOUR);
	const mins = minutes % 60;
	if (days > 0) return `in ${days} ${days === 1 ? 'day' : 'days'}${hours ? ` ${hours} h` : ''}`;
	if (hours > 0) return `in ${hours} h${mins ? ` ${mins} min` : ''}`;
	return `in ${mins} min`;
}
