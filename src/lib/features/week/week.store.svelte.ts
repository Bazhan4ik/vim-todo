// Browser state for the Calendar tab: where the week's cursor is, the rows selected (`v`)
// and where a new event's title is being typed (`i`). The week shown is the one the
// cursor's day is in, so moving the cursor past either end of it shows the previous or
// next week; in select mode it only goes up and down its day. Keeps the cursor in view
// through `screen` (screen.ts). Knows nothing about keys (see src/routes/calendar-commands.ts).
import type { WeekScreen } from './screen';
import { cursorAt, moveCursor, weekStart, type RowRange, type WeekCursor } from './week';

export class WeekStore {
	#screen: WeekScreen | undefined;
	/** Null until `start`: the time is only known in the browser. */
	cursor = $state<WeekCursor | null>(null);
	/** The first day of the week shown ("YYYY-MM-DD"); a string, so it only changes with the week. */
	first = $derived(this.cursor ? weekStart(this.cursor.date) : null);
	/** The row `v` was pressed on, of the cursor's day; null outside select mode. */
	#anchor = $state<number | null>(null);
	selecting = $derived(this.#anchor !== null);
	/** The rows selected, from the anchor to the cursor; null outside select mode. */
	selection = $derived.by((): RowRange | null => {
		const cursor = this.cursor;
		if (this.#anchor === null || !cursor) return null;
		return { date: cursor.date, first: Math.min(this.#anchor, cursor.row), last: Math.max(this.#anchor, cursor.row) };
	});
	/** The rows a new event's title is being typed over; null when none is. */
	draft = $state<RowRange | null>(null);

	constructor(options: { screen?: WeekScreen } = {}) {
		this.#screen = options.screen;
	}

	/** Puts the cursor on the row it is now, unless it has a place already. */
	start(now: number, tz: string) {
		this.cursor ??= cursorAt(now, tz);
	}

	/** Moves the cursor (in select mode, not to another day) and keeps it in view. */
	move({ days = 0, rows = 0 }: { days?: number; rows?: number }) {
		if (!this.cursor || (this.selecting && days !== 0)) return;
		this.cursor = moveCursor(this.cursor, { days, rows });
		this.#screen?.reveal(this.cursor.row);
	}

	/** `H` / `L`: to the highest / lowest row wholly in view. It is in view, so nothing scrolls. */
	toScreenEdge(edge: 'top' | 'bottom') {
		const view = this.#screen?.inView();
		if (!this.cursor || !view || view.first > view.last) return;
		this.cursor = { ...this.cursor, row: edge === 'top' ? view.first : view.last };
	}

	/** `zz`: scrolls so the cursor is in the middle. */
	center() {
		if (this.cursor) this.#screen?.center(this.cursor.row);
	}

	/** `v`: starts selecting rows from the cursor's, or stops. */
	toggleSelect() {
		this.#anchor = this.#anchor === null && this.cursor ? this.cursor.row : null;
	}

	stopSelecting() {
		this.#anchor = null;
	}

	/** `i`: a new event over the selected rows, or the cursor's; select mode ends. */
	startDraft() {
		const cursor = this.cursor;
		if (!cursor) return;
		this.draft = this.selection ?? { date: cursor.date, first: cursor.row, last: cursor.row };
		this.#anchor = null;
	}

	/** Ends the new event (saved or cancelled). */
	stopDraft() {
		this.draft = null;
	}

	/** Ends select mode and the new event, e.g. when switching tabs. */
	reset() {
		this.#anchor = null;
		this.draft = null;
	}

	/** Moves the cursor to a row the user clicked; on another day, select mode ends. */
	pick(cursor: WeekCursor) {
		if (cursor.date !== this.cursor?.date) this.#anchor = null;
		this.cursor = cursor;
	}
}
