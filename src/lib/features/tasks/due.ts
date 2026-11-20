// Due dates. Stored as a calendar date, "2026-11-20" (ISO, so they sort and range-query
// as text: a calendar month is date >= "2026-11-01" and < "2026-12-01"), and an optional
// time of day, "18:00" (24-hour). Both are wall-clock values in the user's timezone, like
// an all-day vs. timed event in Google Calendar: "due Friday" stays Friday wherever you
// are. The exact instant (for importance and "overdue") is worked out from them with a
// timezone when needed. Typed as dd-mm-yyyy and hh-mm. Pure.
import { zonedParts, zonedToUtc } from '#lib/core/time.ts';

const pad = (n: number) => String(n).padStart(2, '0');
const DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
const TIME = /^([01]\d|2[0-3]):([0-5]\d)$/;

/** A real calendar date in "YYYY-MM-DD" form (no 31 February). */
export function isValidDate(date: string): boolean {
	const m = DATE.exec(date);
	if (!m) return false;
	const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
	return d.getUTCFullYear() === +m[1] && d.getUTCMonth() === +m[2] - 1 && d.getUTCDate() === +m[3];
}

export function isValidTime(time: string): boolean {
	return TIME.test(time);
}

/**
 * Reads a typed date: day-month-year, "20-11-2026" (also with / . or spaces, one-digit
 * day/month, or a two-digit year). Leave out the year ("20-11") for this year, or the
 * month too ("20") for this month; `today` is "YYYY-MM-DD". Returns "YYYY-MM-DD", "" for
 * nothing typed, or null if it isn't a date.
 */
export function parseDateInput(input: string, today: string): string | null {
	const text = input.trim();
	if (!text) return '';
	const m = /^(\d{1,2})(?:[-/. ](\d{1,2})(?:[-/. ](\d{2}|\d{4}))?)?$/.exec(text);
	if (!m) return null;
	const [thisYear, thisMonth] = today.split('-').map(Number);
	const month = m[2] === undefined ? thisMonth : +m[2];
	const year = m[3] === undefined ? thisYear : m[3].length === 2 ? 2000 + +m[3] : +m[3];
	const date = `${year}-${pad(month)}-${pad(+m[1])}`;
	return isValidDate(date) ? date : null;
}

/** "2026-11-20" → "20-11-2026", for editing. */
export function formatDateInput(date: string): string {
	const m = DATE.exec(date);
	return m ? `${m[3]}-${m[2]}-${m[1]}` : '';
}

/**
 * Reads a typed time, 24-hour: "10" (10:00), "18" (18:00), "9-30", "09:30", "0930".
 * Returns "HH:mm", "" for nothing typed, or null if it isn't a time.
 */
export function parseTimeInput(input: string): string | null {
	const text = input.trim();
	if (!text) return '';
	const m = /^(\d{1,2})(?:[-:. ]?(\d{2}))?$/.exec(text);
	if (!m) return null;
	const time = `${pad(+m[1])}:${m[2] ?? '00'}`;
	return isValidTime(time) ? time : null;
}

/** "09:30" → "09-30", for editing. */
export function formatTimeInput(time: string): string {
	return isValidTime(time) ? time.replace(':', '-') : '';
}

/** "2026-11-20" → "Fri 20 Nov 2026". */
export function formatDateLong(date: string): string {
	const m = DATE.exec(date);
	if (!m) return date;
	return new Intl.DateTimeFormat('en-GB', {
		timeZone: 'UTC',
		weekday: 'short',
		day: 'numeric',
		month: 'short',
		year: 'numeric'
	})
		.format(Date.UTC(+m[1], +m[2] - 1, +m[3]))
		.replace(',', '');
}

/** The instant a task is due: at `time`, or the end of the day (23:59) without one. */
export function dueInstant(date: string, time: string | null, tz: string): number {
	const [y, mo, d] = date.split('-').map(Number);
	const [h, mi] = (time ?? '23:59').split(':').map(Number);
	return zonedToUtc(y, mo, d, h, mi, tz);
}

/** The date and time an instant falls on in the timezone (`allDay` drops the time). */
export function dueFromInstant(ms: number, allDay: boolean, tz: string): { date: string; time: string | null } {
	const p = zonedParts(ms, tz);
	return {
		date: `${p.year}-${pad(p.month)}-${pad(p.day)}`,
		time: allDay ? null : `${pad(p.hour)}:${pad(p.minute)}`
	};
}

/** Today's date in the timezone, "YYYY-MM-DD". */
export function todayIn(tz: string, now = Date.now()): string {
	return dueFromInstant(now, true, tz).date;
}

export const ESTIMATE_OPTIONS = [
	{ minutes: 15, label: '15 min' },
	{ minutes: 30, label: '30 min' },
	{ minutes: 60, label: '1 hour' },
	{ minutes: 120, label: '2 hours' },
	{ minutes: 180, label: '3 hours' },
	{ minutes: 300, label: '5 hours' },
	{ minutes: 480, label: '8 hours' },
	{ minutes: 960, label: '16 hours' }
];
