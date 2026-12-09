// Browser-side event state: the events of the span loaded (`load`). Updates are
// optimistic where they can be. `create`, `rename`, `setDisplay` and `removeMany` are
// user commands and record their undo; `update`, `discard` and `restoreMany` record nothing.
// After any change is saved, `onchange` is told (e.g. to reload another store showing
// some of the same events).
import { api } from '#lib/core/api.ts';
import { notifyError } from '#lib/core/notify.svelte.ts';
import { notifyUndoable, remember } from '#lib/core/undo.svelte.ts';
import type { CalendarEvent, EventCreate, EventUpdate } from './types';

export class EventsStore {
	events = $state<CalendarEvent[]>([]);
	/** What was loaded (ms), to reload it. */
	#range: { from: number; to: number; displayed: boolean } | null = null;
	#onchange: (() => void) | undefined;

	constructor(options: { onchange?: () => void } = {}) {
		this.#onchange = options.onchange;
	}

	/**
	 * Loads the events overlapping [from, to) (ms), replacing what was loaded; with
	 * `displayed`, also every event to display (`display`) after `from`, however far off.
	 */
	async load(from: number, to: number, { displayed = false } = {}) {
		const range = { from, to, displayed };
		this.#range = range;
		const query = new URLSearchParams({ from: new Date(from).toISOString(), to: new Date(to).toISOString() });
		if (displayed) query.set('displayed', '1');
		const events = await api.get<CalendarEvent[]>(`/api/events?${query}`);
		// A later load may have started meanwhile; keep only the newest.
		if (this.#range === range) this.events = events;
	}

	/** Loads the same again (e.g. after it changed elsewhere). */
	async reload() {
		if (this.#range) await this.load(this.#range.from, this.#range.to, this.#range);
	}

	/** Adds an event. Undoable. Resolves to it, or null if that failed. */
	async create(input: EventCreate): Promise<CalendarEvent | null> {
		try {
			const event = await api.post<CalendarEvent>('/api/events', input);
			this.events = [...this.events, event].sort((a, b) => a.start.localeCompare(b.start));
			this.#onchange?.();
			remember(`added “${truncate(event.title)}”`, () => this.discard(event.id));
			return event;
		} catch (err) {
			notifyError(err);
			return null;
		}
	}

	/** Gives an event a new title. Undoable. */
	async rename(id: string, title: string) {
		const event = this.events.find((e) => e.id === id);
		if (!event || event.title === title) return;
		if (await this.#change(id, { title })) remember(`renamed “${truncate(event.title)}”`, () => this.update(id, { title: event.title }));
	}

	/** Lists an event with the ones coming up however far off it is, or stops. Undoable. */
	async setDisplay(id: string, display: boolean) {
		const event = this.events.find((e) => e.id === id);
		if (!event || event.display === display) return;
		const what = `${display ? 'displayed' : 'stopped displaying'} “${truncate(event.title)}”`;
		if (await this.#change(id, { display })) remember(what, () => this.update(id, { display: !display }));
	}

	/** Changes an event (optimistically); records nothing. Throws if that failed (Undo says so). */
	async update(id: string, update: EventUpdate) {
		this.events = this.events.map((e) => (e.id === id ? { ...e, ...update } : e));
		try {
			const saved = await api.patch<CalendarEvent>(`/api/events/${id}`, update);
			this.events = this.events.map((e) => (e.id === id ? saved : e));
			this.#onchange?.();
		} catch (err) {
			await this.reload().catch(() => {});
			throw err;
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
		this.#onchange?.();
		const what = removed.length === 1 ? `“${truncate(removed[0].title)}”` : `${removed.length} events`;
		notifyUndoable(`Deleted ${what}.`, `deleted ${what}`, () => this.restoreMany([...gone]));
	}

	/** Takes events out of the trash; records nothing. Throws if that failed (Undo says so). */
	async restoreMany(ids: string[]) {
		const restored = await api.post<CalendarEvent[]>('/api/events/restore', { ids });
		const others = this.events.filter((e) => !ids.includes(e.id));
		this.events = [...others, ...restored].sort((a, b) => a.start.localeCompare(b.start));
		this.#onchange?.();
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
			return;
		}
		this.#onchange?.();
	}

	/** `update` for a command: says what went wrong instead of throwing. True if it saved. */
	async #change(id: string, update: EventUpdate): Promise<boolean> {
		try {
			await this.update(id, update);
			return true;
		} catch (err) {
			notifyError(err);
			return false;
		}
	}
}

function truncate(text: string, max = 40) {
	return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
