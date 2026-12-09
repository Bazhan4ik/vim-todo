// What the vim keys do on the Calendar tab (the week, features/week/): `j` / `k` move the
// cursor a row down / up, `h` / `l` a day left / right (past either end of the week, into
// the one before or after), each with a count (`5j`). `H` / `M` / `L` go to the highest /
// middle / lowest row in view, `zz` centres the cursor. `v` selects rows of the cursor's
// day (only `j` / `k` move then; Esc stops). `i` types a new event's title over them or the
// cursor's row (Enter saves it: `saveDraft`), `dd` sends the events taking some of that
// time to the trash, `u` undoes. `k` on the top row and `gg` go up to the tab bar. Enter
// opens the details of the event on the cursor's row (features/event-details/; the week
// shrinks to that day), where the keys move over its lines and `i` or Enter edits one
// (`editEventLine`) until `h` or Esc closes them. Other keys do nothing there yet.
import { eventsBetween } from '#lib/features/day/blocks.ts';
import type { EventDetailsStore } from '#lib/features/event-details/event-details.store.svelte.ts';
import { EVENT_LINES, type EventLine } from '#lib/features/event-details/format.ts';
import type { EventsStore } from '#lib/features/events/events.store.svelte.ts';
import type { Command } from '#lib/features/vim/keymap.ts';
import { rangeInstants, type WeekCursor } from '#lib/features/week/week.ts';
import type { WeekStore } from '#lib/features/week/week.store.svelte.ts';

export interface CalendarContext {
	week: WeekStore;
	/** The events of the week shown. */
	events: EventsStore;
	/** The event whose details are open (Enter). */
	details: EventDetailsStore;
	tz: () => string;
	undo: () => unknown;
	/** Set on a device that can only view: called instead of a change (see VimOptions). */
	readOnly?: () => void;
}

/**
 * The keys that change something here, refused on a device that can only view (the
 * calendar VimStore's `changing`). Not Enter, which opens an event's details; in them it
 * can change the event, which `editEventLine` refuses itself.
 */
export const CALENDAR_CHANGING: ReadonlySet<Command> = new Set<Command>(['edit', 'delete']);

/** The calendar VimStore's `keys`. */
export function calendarKeys(context: CalendarContext) {
	const { week, events, details, tz, undo } = context;
	return (command: Command, count?: number): 'tabs' | void => {
		if (details.event) return detailsKeys(context, command, count);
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
			case 'toggle': {
				week.stopSelecting();
				const event = eventOnCursor(context);
				if (event) details.open(event.id);
				return;
			}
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

/**
 * Keys while an event's details are open: `j` / `k` move over its lines (with a count,
 * that many), `gg` / `G` to the first / last (`2G` to the second), `i` or Enter edit the
 * cursor's (`editEventLine`), `h` or Esc close them, `u` undoes. The week's cursor stays
 * where it was.
 */
function detailsKeys(context: CalendarContext, command: Command, count?: number) {
	const { details, undo } = context;
	switch (command) {
		case 'down':
			return details.move(count ?? 1);
		case 'up':
			return details.move(-(count ?? 1));
		case 'to-tabs':
			return details.toLine(count ?? 1);
		case 'bottom':
			return details.toLine(count ?? EVENT_LINES.length);
		case 'edit':
		case 'toggle':
			if (details.cursor) editEventLine(context)(details.cursor);
			return;
		case 'left':
		case 'cancel':
			return details.close();
		case 'undo':
			undo();
			return;
	}
}

/**
 * `i` or Enter on a line of an event's details, or a click on it: the title is typed over
 * (Enter saves it), the Display box is ticked or unticked (each undoable); the other lines
 * change nothing yet.
 */
export function editEventLine({ details, events, readOnly }: CalendarContext) {
	return (line: EventLine) => {
		const event = details.event;
		if (!event) return;
		details.pick(line);
		if (line !== 'title' && line !== 'display') return;
		if (readOnly) return readOnly();
		if (line === 'title') details.edit('title');
		else void events.setDisplay(event.id, !event.display);
	};
}

/**
 * A click on a row: the cursor goes there. With an event's details open, they show the
 * event there instead, or close if there is none (as a click in the list does).
 */
export function pickRow(context: CalendarContext) {
	const { week, details } = context;
	return (cursor: WeekCursor) => {
		week.pick(cursor);
		if (!details.event) return;
		const event = eventOnCursor(context);
		if (event) details.open(event.id);
		else details.close();
	};
}

/** The event taking some of the cursor's row (the one starting first, if several do), or null. */
function eventOnCursor({ week, events, tz }: CalendarContext) {
	const cursor = week.cursor;
	if (!cursor) return null;
	const { start, end } = rangeInstants({ date: cursor.date, first: cursor.row, last: cursor.row }, tz());
	// The events are kept in order of their start.
	return eventsBetween(events.events, start, end)[0] ?? null;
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
