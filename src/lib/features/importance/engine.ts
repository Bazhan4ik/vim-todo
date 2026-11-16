// The importance engine. Pure: (tasks, busy calendar blocks, current time) -> a level
// and a one-line note per task. No database, no network — see importance.server.ts
// for where the inputs come from, and config.ts for the tunable numbers.
//
// The idea: usable time = waking hours minus calendar events. For each deadline we
// work out the latest moment you could start and still finish everything due by then.
// If that moment is (almost) now, the task is flagged "now".
import {
	DAY,
	HOUR,
	MINUTE,
	dayDiff,
	formatClock,
	formatDuration,
	formatWhen,
	zonedParts,
	zonedToUtc
} from '#lib/core/time.ts';
import { IMPORTANCE_CONFIG, type ImportanceConfig } from './config';
import type { Importance } from './types';

export interface Interval {
	start: number;
	end: number;
}

export interface EngineTask {
	id: string;
	dueAt: string | null;
	dueAllDay: boolean;
	estimateMinutes: number | null;
	done: boolean;
}

export interface EngineInput {
	now: number;
	/** IANA timezone the user lives in; decides waking hours and how times are worded. */
	tz: string;
	tasks: EngineTask[];
	busy: Interval[];
	calendarConnected: boolean;
	config?: ImportanceConfig;
}

/** If the latest possible start is within this many minutes, the task is flagged "now". */
const START_NOW_MARGIN_MINUTES = 45;

export function mergeIntervals(intervals: Interval[]): Interval[] {
	const sorted = intervals.filter((i) => i.end > i.start).sort((a, b) => a.start - b.start);
	const merged: Interval[] = [];
	for (const interval of sorted) {
		const last = merged.at(-1);
		if (last && interval.start <= last.end) last.end = Math.max(last.end, interval.end);
		else merged.push({ ...interval });
	}
	return merged;
}

/** Parts of `base` not covered by any interval in `cuts`. */
export function subtractIntervals(base: Interval[], cuts: Interval[]): Interval[] {
	const blocked = mergeIntervals(cuts);
	const result: Interval[] = [];
	for (const interval of mergeIntervals(base)) {
		let cursor = interval.start;
		for (const cut of blocked) {
			if (cut.end <= cursor) continue;
			if (cut.start >= interval.end) break;
			if (cut.start > cursor) result.push({ start: cursor, end: cut.start });
			cursor = Math.max(cursor, cut.end);
		}
		if (cursor < interval.end) result.push({ start: cursor, end: interval.end });
	}
	return result;
}

/** Waking hours between two instants, one interval per local day. */
export function awakeIntervals(from: number, to: number, tz: string, config: ImportanceConfig): Interval[] {
	const first = zonedParts(from, tz);
	const result: Interval[] = [];
	for (let offset = 0; offset < 400; offset++) {
		const date = new Date(Date.UTC(first.year, first.month - 1, first.day + offset));
		const [y, m, d] = [date.getUTCFullYear(), date.getUTCMonth() + 1, date.getUTCDate()];
		const start = zonedToUtc(y, m, d, config.awakeFrom.hour, config.awakeFrom.minute, tz);
		const end = zonedToUtc(y, m, d, config.awakeUntil.hour, config.awakeUntil.minute, tz);
		if (start >= to) break;
		const clipped = { start: Math.max(start, from), end: Math.min(end, to) };
		if (clipped.end > clipped.start) result.push(clipped);
	}
	return result;
}

/** Usable gaps between two instants: awake, not in a calendar event, and long enough to matter. */
export function freeWindows(
	from: number,
	to: number,
	busy: Interval[],
	tz: string,
	config: ImportanceConfig = IMPORTANCE_CONFIG
): Interval[] {
	return subtractIntervals(awakeIntervals(from, to, tz, config), busy).filter(
		(w) => w.end - w.start >= config.minWindowMinutes * MINUTE
	);
}

/** Free minutes available before a deadline. */
export function minutesBefore(windows: Interval[], deadline: number): number {
	let total = 0;
	for (const w of windows) total += Math.max(0, Math.min(w.end, deadline) - w.start);
	return Math.floor(total / MINUTE);
}

/** Latest instant at which `minutes` of work can begin and still fit before the deadline. */
export function latestStart(windows: Interval[], deadline: number, minutes: number): number | null {
	let remaining = minutes * MINUTE;
	for (let i = windows.length - 1; i >= 0; i--) {
		const end = Math.min(windows[i].end, deadline);
		const length = end - windows[i].start;
		if (length <= 0) continue;
		if (remaining <= length) return end - remaining;
		remaining -= length;
	}
	return null;
}

export function computeImportance(input: EngineInput): Record<string, Importance> {
	const { now, tz, calendarConnected } = input;
	const config = input.config ?? IMPORTANCE_CONFIG;
	const horizon = now + config.horizonDays * DAY;
	const windows = freeWindows(now, horizon, input.busy, tz, config);
	const current = windows.find((w) => w.start <= now + MINUTE) ?? null;
	const next = windows.find((w) => w.start > now + MINUTE) ?? null;
	const dur = formatDuration;
	// Long stretches of free time are approximate anyway; "10h 30m" reads better than "10h 59m".
	const roughly = (minutes: number) => dur(minutes >= 180 ? Math.floor(minutes / 30) * 30 : minutes);

	const open = input.tasks
		.filter((t) => !t.done && t.dueAt)
		.map((t) => ({
			...t,
			due: Date.parse(t.dueAt!),
			need: t.estimateMinutes ?? config.defaultEstimateMinutes
		}))
		.sort((a, b) => a.due - b.due);

	const result: Record<string, Importance> = {};
	// Running total of work due at or before the deadline being looked at.
	let load = 0;

	for (const task of open) {
		load += task.need;
		const when = formatWhen(task.due, now, tz, task.dueAllDay);
		const base = { taskId: task.id, neededMinutes: task.need };

		if (task.due <= now) {
			result[task.id] = { ...base, level: 'overdue', note: `Overdue: it was due ${when}.`, freeMinutes: 0 };
			continue;
		}
		if (task.due > horizon) {
			result[task.id] = { ...base, level: 'later', note: null, freeMinutes: null };
			continue;
		}

		const free = minutesBefore(windows, task.due);
		const freeNow = current ? minutesBefore([current], task.due) : 0;
		const freeLater = free - freeNow;
		const startBy = latestStart(windows, task.due, load);
		const ownStartBy = latestStart(windows, task.due, task.need);
		const margin = START_NOW_MARGIN_MINUTES * MINUTE;
		const item = (level: Importance['level'], note: string | null): Importance => ({
			...base,
			level,
			note,
			freeMinutes: free
		});

		if (ownStartBy === null) {
			// Not enough time left even for this task alone.
			result[task.id] = item(
				'now',
				free < config.minWindowMinutes
					? `Due ${when}, and ${calendarConnected ? 'your calendar is full' : 'there is no usable time'} until then. Start right away.`
					: `Due ${when}. You only have ${dur(free)} free before then and this needs about ${dur(task.need)}. Start now.`
			);
		} else if (startBy === null) {
			result[task.id] = item(
				'now',
				`Due ${when}. You have ${dur(free)} free before then, but ${dur(load)} of work is due by then. Start now.`
			);
		} else if (startBy - now <= margin) {
			let note: string;
			if (ownStartBy - now > margin) {
				note = `Due ${when}. With ${dur(load)} of work due by then, there is no slack left. Start now.`;
			} else if (current) {
				const until = formatClock(Math.min(current.end, task.due), tz);
				const after =
					freeLater < config.minWindowMinutes
						? `then ${calendarConnected ? 'booked' : 'out of time'} until it's due`
						: `then only ${dur(freeLater)} more before it's due`;
				note = `Due ${when}. You're free until ${until}, ${after}. Start now.`;
			} else {
				note = `Due ${when}. Start at ${formatClock(next?.start ?? now, tz)}: you need every free minute before it's due.`;
			}
			result[task.id] = item('now', note);
		} else if (
			free < load * config.tightFactor ||
			task.due - now < config.soonWithinHours * HOUR ||
			dayDiff(now, startBy, tz) === 0
		) {
			const time = calendarConnected ? `${roughly(free)} free` : `about ${roughly(free)} of waking time`;
			result[task.id] = item(
				'soon',
				`Due ${when}. You have ${time} before then. Start by ${formatWhen(startBy, now, tz, false)} at the latest.`
			);
		} else {
			result[task.id] = item('later', null);
		}
	}
	return result;
}
