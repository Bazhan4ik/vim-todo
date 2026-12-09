// Browser state for an event's details pane (Enter on the Calendar tab): which event is
// open, the line the cursor is on (EVENT_LINES) and the one being edited (the title).
// Knows nothing about keys (see src/routes/calendar-commands.ts) or the week.
import type { CalendarEvent } from '#lib/features/events/types.ts';
import { EVENT_LINES, type EventLine } from './format';

export class EventDetailsStore {
	#events: () => readonly CalendarEvent[];
	#openedId = $state<string | null>(null);
	/** An index into EVENT_LINES. */
	#line = $state(0);
	/** The event whose details are open; null when closed. Closes by itself if it goes away (e.g. undone). */
	event = $derived.by(() => {
		const id = this.#openedId;
		return id === null ? null : (this.#events().find((e) => e.id === id) ?? null);
	});
	/** The line the cursor is on, while they are open. */
	cursor = $derived<EventLine | null>(this.event ? EVENT_LINES[this.#line] : null);
	/** The line being typed over (`i` on the title); null when none is. */
	editing = $state<EventLine | null>(null);

	/** `events`: the events that can be opened (those loaded). */
	constructor(events: () => readonly CalendarEvent[]) {
		this.#events = events;
	}

	/** Shows event `id`'s details, the cursor on its title (where it was, if they are its already). */
	open(id: string) {
		if (id !== this.#openedId) {
			this.#line = 0;
			this.editing = null;
		}
		this.#openedId = id;
	}

	close() {
		this.#openedId = null;
		this.editing = null;
	}

	/** Starts typing over `line` (the cursor goes there). */
	edit(line: EventLine) {
		this.pick(line);
		this.editing = line;
	}

	/** Editing ended (saved or cancelled). */
	stopEditing() {
		this.editing = null;
	}

	/** `j` / `k`: `by` lines down (up when negative), stopping at the first and the last. */
	move(by: number) {
		this.#line = clamp(this.#line + by);
	}

	/** `gg` / `G`, `2G`: to line `n` (from 1; past the last, the last). */
	toLine(n: number) {
		this.#line = clamp(n - 1);
	}

	/** To a line the user clicked. */
	pick(line: EventLine) {
		this.#line = EVENT_LINES.indexOf(line);
	}
}

function clamp(index: number) {
	return Math.max(0, Math.min(EVENT_LINES.length - 1, index));
}
