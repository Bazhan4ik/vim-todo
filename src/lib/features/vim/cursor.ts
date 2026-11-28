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

/**
 * `}` (1) / `{` (-1): to the first line of the next or previous run of lines in the
 * same group (`group` gives each line's, e.g. its section), skipping the rest of the
 * cursor's own run. Past the last run it goes to the last line, and before the first to
 * the first line, like vim at the ends of a file.
 */
export function jump(ids: readonly string[], cursor: Cursor, group: (id: string) => string, delta: 1 | -1): Cursor {
	const current = resolve(ids, cursor);
	if (current === null) return cursor;
	const at = ids.indexOf(current);
	// Where each run starts.
	const starts = ids.flatMap((id, i) => (i === 0 || group(id) !== group(ids[i - 1]) ? [i] : []));
	const own = starts.filter((i) => i <= at).at(-1)!;
	const index = delta === 1 ? (starts.find((i) => i > at) ?? ids.length - 1) : (starts.filter((i) => i < own).at(-1) ?? 0);
	return { id: ids[index], index };
}

/**
 * Ctrl+D (1) / Ctrl+U (-1): to the line closest to `distance` px below or above the
 * cursor's line (at least one line on, stopping at the ends). `top` says where a line
 * starts on screen, null if it isn't drawn.
 */
export function pageMove(
	ids: readonly string[],
	cursor: Cursor,
	delta: 1 | -1,
	distance: number,
	top: (id: string) => number | null
): Cursor {
	const current = resolve(ids, cursor);
	const from = current === null ? null : top(current);
	if (current === null || from === null) return cursor;
	const at = ids.indexOf(current);
	const target = from + delta * distance;
	const ahead = delta === 1 ? ids.slice(at + 1) : ids.slice(0, at).reverse();
	let best: string | null = null;
	let bestGap = Infinity;
	for (const id of ahead) {
		const y = top(id);
		if (y === null || Math.abs(y - target) >= bestGap) continue;
		best = id;
		bestGap = Math.abs(y - target);
	}
	return best === null ? cursor : place(ids, best);
}

/**
 * `H` (top) / `M` (middle) / `L` (bottom): the highest / middle / lowest line wholly on a
 * screen `height` tall, or if none is (lines taller than the screen), the one partly on it
 * nearest that edge (for `M`, the middle of the screen).
 * `box` says where a line is, null if it isn't drawn. Null when no line is on screen.
 */
export function screenEdge(
	ids: readonly string[],
	box: (id: string) => Box | null,
	height: number,
	edge: 'top' | 'middle' | 'bottom'
): string | null {
	const shown = ids.flatMap((id) => {
		const at = box(id);
		return at && at.bottom > 0 && at.top < height ? [{ id, at }] : [];
	});
	const whole = shown.filter((line) => wholly(line.at, height));
	const lines = whole.length ? whole : shown;
	if (edge === 'middle') {
		// The line whose middle is closest to the screen's (the higher of two as close).
		const gap = (box: Box) => Math.abs((box.top + box.bottom) / 2 - height / 2);
		let best = lines[0] ?? null;
		for (const line of lines) if (gap(line.at) < gap(best.at)) best = line;
		return best?.id ?? null;
	}
	return (edge === 'top' ? lines[0] : lines.at(-1))?.id ?? null;
}

/**
 * The number shown next to each line, as vim's 'number' + 'relativenumber': how many
 * lines away it is from the cursor's line, which shows its own position (from 1), the
 * one `G` with a count goes to. With no cursor in `ids` (e.g. it is on the tab bar, a
 * line 0 above them), each line shows its position.
 */
export function lineNumbers(ids: readonly string[], cursorId: string | null): Map<string, number> {
	const at = cursorId === null ? -1 : ids.indexOf(cursorId);
	return new Map(ids.map((id, i) => [id, at === -1 || i === at ? i + 1 : Math.abs(i - at)]));
}

/** Whether a line at `box` is all on a screen `height` tall. */
export function wholly(box: Box, height: number): boolean {
	return box.top >= 0 && box.bottom <= height;
}

/** Where a line is on screen: px from the top of the visible area. */
export interface Box {
	top: number;
	bottom: number;
}

/**
 * How far to scroll (down when positive) so that a line at `box` is on a screen `height`
 * tall, `margin` px from its edges where there's room (vim's 'scrolloff'); 0 if it
 * already is. A line taller than the screen shows its top.
 */
export function revealBy(box: Box, height: number, margin: number): number {
	const room = Math.max(0, Math.min(margin, (height - (box.bottom - box.top)) / 2));
	if (box.top < room) return box.top - room;
	if (box.bottom > height - room) return Math.min(box.bottom - (height - room), box.top - room);
	return 0;
}

/** `zz`: how far to scroll so a line at `box` sits in the middle of a screen `height` tall. */
export function centerBy(box: Box, height: number): number {
	return Math.round((box.top + box.bottom) / 2 - height / 2);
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
