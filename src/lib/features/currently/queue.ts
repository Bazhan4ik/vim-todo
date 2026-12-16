// The Currently list as a queue. Pure. Entries are added at the end and the first one
// shown is the one being worked on; when it goes, the next one starts (`startedAt`).
// An entry is shown while its task (or subtask) is there and not done (`Live`); the
// others are kept until the list itself next changes, so a task ticked by mistake and
// unticked comes back in its place.
import type { Entry } from './types';

/** What an entry points at: a task, or one of its subtasks. */
export type EntryKey = Pick<Entry, 'taskId' | 'subtaskId'>;

/** Whether an entry's task (or subtask) is there and not done. */
export type Live = (key: EntryKey) => boolean;

export function sameEntry(a: EntryKey, b: EntryKey): boolean {
	return a.taskId === b.taskId && a.subtaskId === b.subtaskId;
}

/** `keys` added at the end (those not on it yet); if nothing was being worked on, the first starts `now`. */
export function withAdded(entries: readonly Entry[], keys: readonly EntryKey[], live: Live, now: string): Entry[] {
	const shown = entries.filter(live);
	const added = keys
		.filter((key, i) => !shown.some((e) => sameEntry(e, key)) && keys.findIndex((k) => sameEntry(k, key)) === i)
		.map(({ taskId, subtaskId }) => ({ taskId, subtaskId, startedAt: null }));
	return startingFirst([...shown, ...added], shown[0] ?? null, now);
}

/** Without `keys`; if the first one goes, the next one starts `now`. */
export function without(entries: readonly Entry[], keys: readonly EntryKey[], live: Live, now: string): Entry[] {
	const shown = entries.filter(live);
	const kept = shown.filter((e) => !keys.some((key) => sameEntry(e, key)));
	return startingFirst(kept, shown[0] ?? null, now);
}

/** The first one shown starts over, from `now`. The others stay as they are. */
export function restarted(entries: readonly Entry[], live: Live, now: string): Entry[] {
	const first = entries.find(live);
	return entries.map((e) => (e === first ? { ...e, startedAt: now } : e));
}

/** `first` was being worked on: if `entries` now starts with another, that one starts `now`. */
function startingFirst(entries: Entry[], first: EntryKey | null, now: string): Entry[] {
	if (entries.length === 0 || (first && sameEntry(entries[0], first))) return entries;
	return [{ ...entries[0], startedAt: now }, ...entries.slice(1)];
}
