// Timezone-aware date helpers. Pure functions: usable on the server (with the
// configured timezone) and in the browser (with the local one). All instants are epoch ms.

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

export interface ZonedParts {
	year: number;
	month: number; // 1-12
	day: number;
	hour: number;
	minute: number;
	second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatter(key: string, tz: string, options: Intl.DateTimeFormatOptions) {
	const id = `${key}|${tz}`;
	let fmt = formatters.get(id);
	if (!fmt) {
		fmt = new Intl.DateTimeFormat('en-US', { timeZone: tz, ...options });
		formatters.set(id, fmt);
	}
	return fmt;
}

export function isValidTimeZone(tz: string): boolean {
	try {
		new Intl.DateTimeFormat('en-US', { timeZone: tz });
		return true;
	} catch {
		return false;
	}
}

export function browserTimeZone(): string {
	return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

/** Wall-clock fields of an instant in the given timezone. */
export function zonedParts(ms: number, tz: string): ZonedParts {
	const parts = formatter('parts', tz, {
		hourCycle: 'h23',
		year: 'numeric',
		month: '2-digit',
		day: '2-digit',
		hour: '2-digit',
		minute: '2-digit',
		second: '2-digit'
	}).formatToParts(ms);
	const get = (type: string) => Number(parts.find((p) => p.type === type)?.value);
	return {
		year: get('year'),
		month: get('month'),
		day: get('day'),
		hour: get('hour'),
		minute: get('minute'),
		second: get('second')
	};
}

function offsetMs(ms: number, tz: string): number {
	const p = zonedParts(ms, tz);
	const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
	return asUtc - Math.floor(ms / 1000) * 1000;
}

/** The instant at which the given wall-clock time occurs in the timezone. */
export function zonedToUtc(
	year: number,
	month: number,
	day: number,
	hour: number,
	minute: number,
	tz: string
): number {
	const wall = Date.UTC(year, month - 1, day, hour, minute);
	const guess = wall - offsetMs(wall, tz);
	return wall - offsetMs(guess, tz);
}

/** Whole calendar days from `from` to `to` in the timezone (tomorrow = 1, yesterday = -1). */
export function dayDiff(from: number, to: number, tz: string): number {
	const a = zonedParts(from, tz);
	const b = zonedParts(to, tz);
	return Math.round(
		(Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / DAY
	);
}

/**
 * Parses "YYYY-MM-DD" (all-day: resolves to 23:59 that day) or "YYYY-MM-DDTHH:mm"
 * as wall-clock time in the timezone.
 */
export function parseLocalDateTime(
	input: string,
	tz: string
): { ms: number; allDay: boolean } | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/.exec(input.trim());
	if (!match) return null;
	const [, y, m, d, hh, mm] = match;
	const allDay = hh === undefined;
	const ms = zonedToUtc(+y, +m, +d, allDay ? 23 : +hh, allDay ? 59 : +mm, tz);
	return Number.isFinite(ms) ? { ms, allDay } : null;
}

/** "9 AM", "12:30 PM" */
export function formatClock(ms: number, tz: string): string {
	const withMinutes = zonedParts(ms, tz).minute !== 0;
	return formatter(withMinutes ? 'clock-m' : 'clock', tz, {
		hour: 'numeric',
		...(withMinutes ? { minute: '2-digit' } : {})
	}).format(ms);
}

/** "today", "tomorrow", "yesterday", "Wed" (within a week ahead), otherwise "Nov 24". */
export function formatDay(ms: number, now: number, tz: string): string {
	const diff = dayDiff(now, ms, tz);
	if (diff === 0) return 'today';
	if (diff === 1) return 'tomorrow';
	if (diff === -1) return 'yesterday';
	if (diff > 1 && diff < 7) return formatter('weekday', tz, { weekday: 'short' }).format(ms);
	const sameYear = zonedParts(ms, tz).year === zonedParts(now, tz).year;
	return formatter(sameYear ? 'date' : 'date-y', tz, {
		month: 'short',
		day: 'numeric',
		...(sameYear ? {} : { year: 'numeric' })
	}).format(ms);
}

/** "tomorrow" for all-day deadlines, "tomorrow 5 PM" otherwise. */
export function formatWhen(ms: number, now: number, tz: string, allDay: boolean): string {
	const day = formatDay(ms, now, tz);
	return allDay ? day : `${day} ${formatClock(ms, tz)}`;
}

/** 45 -> "45m", 120 -> "2h", 150 -> "2h 30m" */
export function formatDuration(minutes: number): string {
	const total = Math.max(0, Math.round(minutes));
	const h = Math.floor(total / 60);
	const m = total % 60;
	if (h === 0) return `${m}m`;
	return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

/** Typed durations in minutes: "1h 30m", "1h30", "1.5h", "90m", "90" (minutes), "1:30". null = doesn't read. */
export function parseDuration(input: string): number | null {
	const text = input.trim().toLowerCase().replace(',', '.');
	const clock = /^(\d+):([0-5]\d)$/.exec(text);
	if (clock) return +clock[1] * 60 + +clock[2];
	if (/^\d+$/.test(text)) return +text;
	const m = /^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*(?:m(?:in(?:ute)?s?)?)?)?$/.exec(text);
	if (!m || (m[1] === undefined && m[2] === undefined)) return null;
	// "30" after hours is minutes; on its own (no "h") it needs the "m".
	if (m[1] === undefined && !/m/.test(text)) return null;
	return Math.round(Number(m[1] ?? 0) * 60 + Number(m[2] ?? 0));
}
