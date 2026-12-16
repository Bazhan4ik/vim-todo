// What the Currently lines say: a title with its category's (and a subtask's with its
// task's), and, for the one
// being worked on, how long ago work started and, with a time estimate, how long is left. Pure.
import { MINUTE } from '#lib/core/time.ts';

export interface CurrentlyTimes {
	/** "started 32 min ago" */
	started: string;
	/** "finish in 18 min", or "over by 5 min" (`over`) once the estimate has passed; null without one. */
	finish: string | null;
	over: boolean;
}

/** `startedAt` is ISO, `estimate` in minutes (or null), `now` in ms. */
export function currentlyTimes(startedAt: string, estimate: number | null, now: number): CurrentlyTimes {
	const elapsed = Math.max(0, Math.floor((now - Date.parse(startedAt)) / MINUTE));
	const started = elapsed === 0 ? 'started just now' : `started ${minutes(elapsed)} ago`;
	if (estimate === null) return { started, finish: null, over: false };
	const left = estimate - elapsed;
	if (left > 0) return { started, finish: `finish in ${minutes(left)}`, over: false };
	return { started, finish: left === 0 ? 'finish now' : `over by ${minutes(-left)}`, over: left < 0 };
}

/** "Category: Task", or "Category: Task: Subtask" for a subtask; without a category, "Task". */
export function entryTitle(category: string | null, task: string, subtask: string | null): string {
	return [category, task, subtask].filter((part) => part !== null).join(': ');
}

/** 32 -> "32 min", 60 -> "1 h", 95 -> "1 h 35 min" */
export function minutes(total: number): string {
	const h = Math.floor(total / 60);
	const m = total % 60;
	if (h === 0) return `${m} min`;
	return m === 0 ? `${h} h` : `${h} h ${m} min`;
}
