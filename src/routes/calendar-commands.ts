// What the vim keys do on the Calendar tab (the week, features/week/): `j` / `k` move the
// cursor a row down / up, `h` / `l` a day left / right (past either end of the week, into
// the one before or after), each with a count (`5j`). `k` on the top row and `gg` go up
// to the tab bar. Other keys do nothing there yet.
import type { Command } from '#lib/features/vim/keymap.ts';
import type { WeekStore } from '#lib/features/week/week.store.svelte.ts';

/** The calendar VimStore's `keys`. */
export function calendarKeys(week: WeekStore) {
	return (command: Command, count?: number): 'tabs' | void => {
		const n = count ?? 1;
		switch (command) {
			case 'down':
				return week.move({ rows: n });
			case 'up':
				if (week.cursor?.row === 0) return 'tabs';
				return week.move({ rows: -n });
			case 'left':
				return week.move({ days: -n });
			case 'right':
				return week.move({ days: n });
			case 'to-tabs':
				// `12gg` would go to a row; not yet.
				if (count === undefined) return 'tabs';
				return;
		}
	};
}
