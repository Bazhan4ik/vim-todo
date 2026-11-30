// Browser-side event state: the events of the span loaded (`load`). Updates are
// optimistic where they can be. `create` and `removeMany` are user commands and record
// their undo; `discard` and `restoreMany` record nothing.
import { api } from '#lib/core/api.ts';
import { notifyError } from '#lib/core/notify.svelte.ts';
import { notifyUndoable, remember } from '#lib/core/undo.svelte.ts';
import type { CalendarEvent, EventCreate } from './types';

export class EventsStore {
	events = $state<CalendarEvent[]>([]);
	/** The span loaded (ms), to reload it. */
	#range: { from: number; to: number } | null = null;

	/** Loads the events overlapping [from, to) (ms), replacing what was loaded. */
	async load(from: number, to: number) {
		this.#range = { from, to };
		const query = new URLSearchParams({ from: new Date(from).toISOString(), to: new Date(to).toISOString() });
		const events = await api.get<CalendarEvent[]>(`/api/events?${query}`);
		// A later load may have started meanwhile; keep only the newest.
		if (this.#range?.from === from && this.#range.to === to) this.events = events;
	}

	/** Loads the same span again (e.g. after it changed elsewhere). */
	async reload() {
		if (this.#range) await this.load(this.#range.from, this.#range.to);
	}

	/** Adds an event. Undoable. Resolves to it, or null if that failed. */
	async create(input: EventCreate): Promise<CalendarEvent | null> {
		try {
			const event = await api.post<CalendarEvent>('/api/events', input);
			this.events = [...this.events, event].sort((a, b) => a.start.localeCompare(b.start));
			remember(`added “${truncate(event.title)}”`, () => this.discard(event.id));
			return event;
		} catch (err) {
			notifyError(err);
			return null;
		}
	}

	/** Moves events to the trash. Undoable, with a toast saying what went. */
	async removeMany(ids: string[]) {
		const removed = this.events.filter((e) => ids.includes(e.id));
		if (!removed.length) return;
		const gone = new Set(removed.map((e) => e.id));
		this.events = this.events.filter((e) => !gone.has(e.id));
		try {
			await api.post('/api/events/delete', { ids: [...gone] });
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
			return;
		}
		const what = removed.length === 1 ? `“${truncate(removed[0].title)}”` : `${removed.length} events`;
		notifyUndoable(`Deleted ${what}.`, `deleted ${what}`, () => this.restoreMany([...gone]));
	}

	/** Takes events out of the trash; records nothing. */
	async restoreMany(ids: string[]) {
		try {
			const restored = await api.post<CalendarEvent[]>('/api/events/restore', { ids });
			const others = this.events.filter((e) => !ids.includes(e.id));
			this.events = [...others, ...restored].sort((a, b) => a.start.localeCompare(b.start));
		} catch (err) {
			notifyError(err);
		}
	}

	/** Removes an event for good; records nothing. */
	async discard(id: string) {
		const before = this.events;
		this.events = this.events.filter((e) => e.id !== id);
		try {
			await api.delete(`/api/events/${id}`);
		} catch (err) {
			this.events = before;
			notifyError(err);
		}
	}
}

function truncate(text: string, max = 40) {
	return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
