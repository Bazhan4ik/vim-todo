// Where the keyboard cursor is in a list of ids. Pure, so it can be unit-tested.
//
// The cursor remembers both an id and the index it was last seen at. While the id is on
// screen it wins (so reordering or filtering keeps the same task focused); when it
// disappears (deleted, filtered out) the cursor falls back to the same position, which
// is where the next task has slid into.

export interface Cursor {
	id: string | null;
	index: number;
}

export const START: Cursor = { id: null, index: 0 };

/** The id the cursor is on, or null when the list is empty. */
export function resolve(ids: readonly string[], cursor: Cursor): string | null {
	if (ids.length === 0) return null;
	if (cursor.id !== null && ids.includes(cursor.id)) return cursor.id;
	return ids[clamp(cursor.index, ids.length)];
}

/** Moves the cursor by `delta` rows, stopping at the ends (no wrap-around, like vim). */
export function move(ids: readonly string[], cursor: Cursor, delta: number): Cursor {
	const current = resolve(ids, cursor);
	if (current === null) return cursor;
	const index = clamp(ids.indexOf(current) + delta, ids.length);
	return { id: ids[index], index };
}

/** Puts the cursor on a specific id (e.g. after a click). */
export function place(ids: readonly string[], id: string): Cursor {
	const index = ids.indexOf(id);
	return index === -1 ? START : { id, index };
}

function clamp(index: number, length: number) {
	return Math.max(0, Math.min(index, length - 1));
}

/** The ids from `a` to `b` inclusive, in list order whichever comes first. */
export function span(ids: readonly string[], a: string | null, b: string | null): string[] {
	const from = a === null ? -1 : ids.indexOf(a);
	const to = b === null ? -1 : ids.indexOf(b);
	if (from === -1 || to === -1) return [];
	return ids.slice(Math.min(from, to), Math.max(from, to) + 1);
}
