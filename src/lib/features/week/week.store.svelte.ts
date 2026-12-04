// Browser state for the Calendar tab: where the week's cursor is. The week shown is the
// one the cursor's day is in, so moving the cursor past either end of it shows the
// previous or next week. Knows nothing about keys (see src/routes/calendar-commands.ts).
import { cursorAt, moveCursor, weekStart, type WeekCursor } from './week';

export class WeekStore {
	/** Null until `start`: the time is only known in the browser. */
	cursor = $state<WeekCursor | null>(null);
	/** The first day of the week shown ("YYYY-MM-DD"); a string, so it only changes with the week. */
	first = $derived(this.cursor ? weekStart(this.cursor.date) : null);

	/** Puts the cursor on the row it is now, unless it has a place already. */
	start(now: number, tz: string) {
		this.cursor ??= cursorAt(now, tz);
	}

	move(by: { days?: number; rows?: number }) {
		if (this.cursor) this.cursor = moveCursor(this.cursor, by);
	}

	/** Moves the cursor to a row the user clicked. */
	pick(cursor: WeekCursor) {
		this.cursor = cursor;
	}
}
