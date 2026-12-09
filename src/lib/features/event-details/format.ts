// What an event's details pane shows (Enter on the Calendar tab): its title, whether it is
// displayed with the events coming up on the List tab (a box), then one line per fact
// about it, each a label and a value. Pure, so it can be unit-tested. To show something
// more, add a line to EVENT_LINES, its label and its value in `eventFacts`.
import { formatClock, formatDuration, MINUTE } from '#lib/core/time.ts';
import type { DayEvent } from '#lib/features/day/blocks.ts';
import { dateIn, formatLongDate } from '#lib/features/day/grid.ts';

/** The pane's lines, top to bottom (the cursor moves over them). */
export const EVENT_LINES = ['title', 'display', 'date', 'time', 'length'] as const;
export type EventLine = (typeof EVENT_LINES)[number];
/** The lines with a label and a value: all but the title and the box. */
export type FactLine = Exclude<EventLine, 'title' | 'display'>;

export const FACT_LABELS: Record<FactLine, string> = {
	date: 'Date',
	time: 'Time',
	length: 'Length'
};

/** What each line but the title says about `event`, its times in `tz`. */
export function eventFacts(event: DayEvent, tz: string): Record<FactLine, string> {
	const start = Date.parse(event.start);
	const end = Date.parse(event.end);
	return {
		date: formatDates(start, end, tz),
		time: `${formatClock(start, tz)} – ${formatClock(end, tz)}`,
		length: formatLength((end - start) / MINUTE)
	};
}

/** "Wednesday, December 9", or both days for one that ends on another ("… – Thursday, December 10"). */
function formatDates(start: number, end: number, tz: string): string {
	const first = dateIn(start, tz);
	// One ending at midnight ends on the day it started.
	const last = dateIn(Math.max(start, end - 1), tz);
	return first === last ? formatLongDate(first) : `${formatLongDate(first)} – ${formatLongDate(last)}`;
}

/** 90 -> "1h 30m"; a day or more as days too: "1d 2h". */
export function formatLength(minutes: number): string {
	const days = Math.floor(minutes / (24 * 60));
	if (days === 0) return formatDuration(minutes);
	const rest = minutes - days * 24 * 60;
	return rest >= 1 ? `${days}d ${formatDuration(rest)}` : `${days}d`;
}
