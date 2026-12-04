// What the vim keys do on the Calendar tab (the week, features/week/): `j` / `k` move the
// cursor a row down / up, `h` / `l` a day left / right (past either end of the week, into
// the one before or after), each with a count (`5j`). `H` / `M` / `L` go to the highest /
// middle / lowest row in view, `zz` centres the cursor. `v` selects rows of the cursor's
// day (only `j` / `k` move then; Esc stops). `i` types a new event's title over them or the
// cursor's row (Enter saves it: `saveDraft`), `dd` sends the events taking some of that
// time to the trash, `u` undoes. `k` on the top row and `gg` go up to the tab bar. Other
// keys do nothing there yet.
import { eventsBetween } from '#lib/features/day/blocks.ts';
import type { EventsStore } from '#lib/features/events/events.store.svelte.ts';
import type { Command } from '#lib/features/vim/keymap.ts';
import { rangeInstants } from '#lib/features/week/week.ts';
import type { WeekStore } from '#lib/features/week/week.store.svelte.ts';

export interface CalendarContext {
	week: WeekStore;
	/** The events of the week shown. */
	events: EventsStore;
	tz: () => string;
	undo: () => unknown;
}

/** The calendar VimStore's `keys`. */
export function calendarKeys({ week, events, tz, undo }: CalendarContext) {
	return (command: Command, count?: number): 'tabs' | void => {
		const n = count ?? 1;
		switch (command) {
			case 'down':
				return week.move({ rows: n });
			case 'up':
				// Not in select mode, which stays in the day.
				if (week.cursor?.row === 0 && !week.selecting) return 'tabs';
				return week.move({ rows: -n });
			case 'left':
				return week.move({ days: -n });
			case 'right':
				return week.move({ days: n });
			case 'screen-top':
				return week.toScreenEdge('top');
			case 'screen-middle':
				return week.toScreenEdge('middle');
			case 'screen-bottom':
				return week.toScreenEdge('bottom');
			case 'center':
				return week.center();
			case 'select':
				return week.toggleSelect();
			case 'cancel':
				return week.stopSelecting();
			case 'edit':
				return week.startDraft();
			case 'delete': {
				// Undoable, with a toast saying what went.
				const range = week.range;
				week.stopSelecting();
				if (!range) return;
				const { start, end } = rangeInstants(range, tz());
				const hit = eventsBetween(events.events, start, end);
				if (hit.length) void events.removeMany(hit.map((e) => e.id));
				return;
			}
			case 'undo':
				week.stopSelecting();
				undo();
				return;
			case 'to-tabs':
				// `12gg` would go to a row; not yet.
				if (count !== undefined) return;
				week.reset();
				return 'tabs';
		}
	};
}

/** `i`, then Enter: an event over the rows its title was typed on. Resolves to its id, or null. */
export function saveDraft({ week, events, tz }: CalendarContext) {
	return async (title: string): Promise<string | null> => {
		if (!week.draft) return null;
		const { start, end } = rangeInstants(week.draft, tz());
		const event = await events.create({ title, start: new Date(start).toISOString(), end: new Date(end).toISOString() });
		return event?.id ?? null;
	};
}
