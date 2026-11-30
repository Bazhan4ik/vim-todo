// The day pane's grid: one calendar day in the user's timezone, cut into slots of
// SLOT_MINUTES, like a calendar's day view. Pure, so it can be unit-tested.
//
// Built from instants, not wall-clock times, so it is right on daylight-saving days: the
// day runs from its first instant to the next day's (23 or 25 hours then), every slot is
// SLOT_MINUTES of real time, and a slot's label is the wall-clock time it starts at (an
// hour that happens twice has two sets of slots; one that never happens has none). Later,
// an event's block will be as tall as the real time it takes.
import { formatClock, MINUTE, zonedParts } from '#lib/core/time.ts';

/** How long one slot is (`j` / `k` in the day pane move one slot). */
export const SLOT_MINUTES = 30;

export interface Slot {
	/** Stable while the day is shown: its start instant. */
	id: string;
	start: number;
	end: number;
	/** Starts on the hour (wall clock): a stronger line and a time label. */
	hour: boolean;
	/** "9 AM" on the hour, else null. */
	label: string | null;
}

export interface Day {
	/** "2026-11-30" */
	date: string;
	/** Its first instant, and the next day's (ms). */
	start: number;
	end: number;
	slots: Slot[];
}

/** The calendar date ("YYYY-MM-DD") instant `ms` falls on in `tz`. */
export function dateIn(ms: number, tz: string): string {
	const p = zonedParts(ms, tz);
	return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Day `date` ("YYYY-MM-DD") in `tz`, as slots of `slotMinutes`. */
export function dayGrid(date: string, tz: string, slotMinutes = SLOT_MINUTES): Day {
	const start = startOfDay(date, tz);
	const end = startOfDay(nextDate(date), tz);
	const step = slotMinutes * MINUTE;
	const slots: Slot[] = [];
	for (let at = start; at < end; at += step) {
		const hour = zonedParts(at, tz).minute === 0;
		slots.push({ id: String(at), start: at, end: Math.min(at + step, end), hour, label: hour ? formatClock(at, tz) : null });
	}
	return { date, start, end, slots };
}

/** The slot instant `ms` is in, or null if it isn't that day. */
export function slotAt(day: Day, ms: number): Slot | null {
	return day.slots.find((s) => s.start <= ms && ms < s.end) ?? null;
}

/** Where instant `ms` is on the grid, in minutes from the top (real time since the day began). */
export function minutesIn(day: Day, ms: number): number {
	return (ms - day.start) / MINUTE;
}

/** "Monday, November 30" */
export function formatLongDate(date: string): string {
	const [y, m, d] = date.split('-').map(Number);
	return LONG_DATE.format(Date.UTC(y, m - 1, d));
}

const LONG_DATE = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'long', month: 'long', day: 'numeric' });

/**
 * The first instant of `date` in `tz`. Usually its midnight, but where the clocks jump
 * over midnight the day starts later, so look for it: every UTC offset is a whole number
 * of quarter hours.
 */
function startOfDay(date: string, tz: string): number {
	const [y, m, d] = date.split('-').map(Number);
	// Midnight there is within 14 hours either side of midnight UTC.
	let at = Date.UTC(y, m - 1, d) - 15 * 60 * MINUTE;
	while (dateIn(at, tz) < date) at += 15 * MINUTE;
	// Back to the exact first minute (an offset can have seconds, e.g. historic zones).
	while (dateIn(at - MINUTE, tz) === date) at -= MINUTE;
	return at;
}

function nextDate(date: string): string {
	const [y, m, d] = date.split('-').map(Number);
	const next = new Date(Date.UTC(y, m - 1, d + 1));
	return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

function pad(n: number) {
	return String(n).padStart(2, '0');
}
