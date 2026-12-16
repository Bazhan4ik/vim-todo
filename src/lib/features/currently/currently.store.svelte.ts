// Browser state for the Currently list. Updates are optimistic, like the tasks'.
// `add`, `remove` and `restart` are user commands and record their undo; `replace` and
// `startFirst` record nothing.
import { api } from '#lib/core/api.ts';
import { notifyError } from '#lib/core/notify.svelte.ts';
import { remember } from '#lib/core/undo.svelte.ts';
import { restarted, sameEntry, withAdded, without, type EntryKey, type Live } from './queue';
import type { Currently, Entry } from './types';

export class CurrentlyStore {
	/** The list as kept (some of its tasks may since have been deleted or done: see `shown`). */
	entries = $state.raw<Entry[]>([]);
	/** Whether an entry's task (or subtask) is there and not done; the page knows the tasks. */
	readonly live: Live;

	constructor(initial: Entry[], live: Live) {
		this.entries = initial;
		this.live = live;
	}

	/** The entries to show, in order: the first is the one being worked on. */
	get shown(): Entry[] {
		return this.entries.filter(this.live);
	}

	/** The one being worked on, or null. */
	get first(): Entry | null {
		return this.shown[0] ?? null;
	}

	has(key: EntryKey): boolean {
		return this.shown.some((e) => sameEntry(e, key));
	}

	async reload() {
		this.entries = (await api.get<Currently>('/api/currently')).entries;
	}

	/** Adds `keys` at the end; the first starts now if the list was empty. Undoable; `label` says what it did. */
	add(keys: EntryKey[], label: string) {
		return this.#change(withAdded(this.entries, keys, this.live, now()), label);
	}

	/** Takes `keys` off (the tasks stay in the list); the next starts now if the first goes. Undoable. */
	remove(keys: EntryKey[], label: string) {
		return this.#change(this.without(keys), label);
	}

	/** The first one starts over, from now. Undoable. */
	restart(label: string) {
		return this.#change(restarted(this.entries, this.live, now()), label);
	}

	/** The list without `keys`, as `remove` would make it, for `replace`. */
	without(keys: EntryKey[]): Entry[] {
		return without(this.entries, keys, this.live, now());
	}

	/** The first one starts now, e.g. once the one before it was ticked in the list. Records nothing. */
	startFirst(): Promise<boolean> {
		return this.replace(restarted(this.entries, this.live, now()));
	}

	/** Sets the list; records nothing. False if it couldn't be saved. */
	async replace(entries: Entry[]): Promise<boolean> {
		const before = this.entries;
		this.entries = entries;
		try {
			await api.post('/api/currently', { entries } satisfies Currently);
			return true;
		} catch (err) {
			this.entries = before;
			notifyError(err);
			return false;
		}
	}

	async #change(entries: Entry[], label: string) {
		const before = this.entries;
		if (await this.replace(entries)) remember(label, () => this.replace(before));
	}
}

function now(): string {
	return new Date().toISOString();
}
