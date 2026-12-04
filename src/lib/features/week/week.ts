// The Calendar tab's week: seven days side by side, each cut into rows of ROW_MINUTES
// like the day pane's slots, with the cursor on one row of one day. Pure, so it can be
// unit-tested.
//
// Unlike the day pane, the rows are wall-clock times shared by all seven days (one set
// of times down the left), as calendars' week views draw it: on a daylight-saving day
// the hour that never happens stays an empty row and the hour that happens twice shares
// its rows. So events go where they start and end on the wall clock; which ones overlap
// still goes by real time (eventBlocks in day/blocks.ts).
import { formatClock, MINUTE, zonedParts, zonedToUtc } from '#lib/core/time.ts';
import { eventBlocks, type Block, type DayEvent } from '#lib/features/day/blocks.ts';
import { dateIn, dayGrid, type Day } from '#lib/features/day/grid.ts';

/** How long a row is (`j` / `k` move one row). */
export const ROW_MINUTES = 30;
const DAY_MINUTES = 24 * 60;

/** The first day of a week: 0 = Sunday, 1 = Monday. */
export const WEEK_STARTS_ON = 0;

export interface Row {
	/** Wall-clock minutes from midnight. */
	minutes: number;
	/** Starts on the hour: a stronger line and a time label. */
	hour: boolean;
	/** "9 AM" on the hour, else null. */
	label: string | null;
}

/** The rows of every day, from midnight. */
export const ROWS: readonly Row[] = Array.from({ length: DAY_MINUTES / ROW_MINUTES }, (_, i) => {
	const minutes = i * ROW_MINUTES;
	const hour = minutes % 60 === 0;
	return { minutes, hour, label: hour ? formatClock(Date.UTC(2000, 0, 1, 0, minutes), 'UTC') : null };
});

/** Where the cursor is: a day ("YYYY-MM-DD") and its row (an index into ROWS). */
export interface WeekCursor {
	date: string;
	row: number;
}

/** Some consecutive rows of a day, from the first to the last (e.g. selected with `v`). */
export interface RowRange {
	date: string;
	first: number;
	last: number;
}

/** The date `days` days after `date` (before, when negative). */
export function addDays(date: string, days: number): string {
	const [y, m, d] = date.split('-').map(Number);
	return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** The first date of the week `date` is in. */
export function weekStart(date: string): string {
	const [y, m, d] = date.split('-').map(Number);
	const weekday = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
	return addDays(date, -((weekday - WEEK_STARTS_ON + 7) % 7));
}

/** The seven days from `first` in `tz`, each from its first instant to the next day's. */
export function weekDays(first: string, tz: string): Day[] {
	return Array.from({ length: 7 }, (_, i) => dayGrid(addDays(first, i), tz));
}

/** The cursor moved `days` days and `rows` rows; it stays between the first row and the last. */
export function moveCursor(cursor: WeekCursor, { days = 0, rows = 0 }: { days?: number; rows?: number }): WeekCursor {
	return {
		date: addDays(cursor.date, days),
		row: Math.max(0, Math.min(ROWS.length - 1, cursor.row + rows))
	};
}

/** The cursor on the row instant `ms` is in. */
export function cursorAt(ms: number, tz: string): WeekCursor {
	return { date: dateIn(ms, tz), row: Math.floor(wallMinutes(ms, tz) / ROW_MINUTES) };
}

/** The time `range` covers (ms): from its first row's wall-clock start in `tz` to its last row's end. */
export function rangeInstants(range: RowRange, tz: string): { start: number; end: number } {
	const [y, m, d] = range.date.split('-').map(Number);
	const at = (row: number) => zonedToUtc(y, m, d, 0, row * ROW_MINUTES, tz);
	return { start: at(range.first), end: at(range.last + 1) };
}

/** Where instant `ms` is on `day`'s column, in wall-clock minutes from the top; null if it isn't that day. */
export function minutesOn(day: Day, ms: number, tz: string): number | null {
	return ms >= day.start && ms < day.end ? wallMinutes(ms, tz) : null;
}

/**
 * `day`'s events as blocks on its column: `top` and `height` in wall-clock minutes. One
 * the clocks went back during (it would end above its start) keeps its real length.
 */
export function weekBlocks(day: Day, events: readonly DayEvent[], tz: string): Block[] {
	const wall = (ms: number) => (ms >= day.end ? DAY_MINUTES : wallMinutes(ms, tz));
	return eventBlocks(day, events).map((block) => {
		const start = day.start + block.top * MINUTE;
		const top = wall(start);
		const bottom = wall(start + block.height * MINUTE);
		return { ...block, top, height: bottom > top ? bottom - top : block.height };
	});
}

/** "Mon 30", a day's name over its column. */
export function formatDayName(date: string): string {
	const [y, m, d] = date.split('-').map(Number);
	return `${WEEKDAY.format(Date.UTC(y, m - 1, d))} ${d}`;
}

/** "Nov 30 – Dec 6, 2026" */
export function formatWeekRange(first: string, last: string): string {
	const at = (date: string) => {
		const [y, m, d] = date.split('-').map(Number);
		return Date.UTC(y, m - 1, d);
	};
	return RANGE.formatRange(at(first), at(last));
}

const WEEKDAY = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', weekday: 'short' });
const RANGE = new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });

function wallMinutes(ms: number, tz: string): number {
	const p = zonedParts(ms, tz);
	return p.hour * 60 + p.minute;
}
