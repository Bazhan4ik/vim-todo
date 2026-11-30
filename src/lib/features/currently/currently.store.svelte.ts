// Browser state for the task being worked on. Updates are optimistic, like the tasks'.
// `start` and `stop` are user commands and record their undo; `replace` records nothing.
import { api } from '#lib/core/api.ts';
import { notifyError } from '#lib/core/notify.svelte.ts';
import { remember } from '#lib/core/undo.svelte.ts';
import type { Current, Currently } from './types';

export class CurrentlyStore {
	/** The task being worked on (it may since have been deleted or done; the page checks). */
	current = $state<Current | null>(null);

	constructor(initial: Current | null) {
		this.current = initial;
	}

	get taskId(): string | null {
		return this.current?.taskId ?? null;
	}

	async reload() {
		this.current = (await api.get<Currently>('/api/currently')).current;
	}

	/** Starts working on `taskId`, from now. Undoable; `label` says what it did. */
	async start(taskId: string, label: string) {
		const before = this.current;
		if (await this.replace({ taskId, startedAt: new Date().toISOString() })) {
			remember(label, () => this.replace(before));
		}
	}

	/** Stops working on the task (it stays in the list). Undoable. */
	async stop(label: string) {
		const before = this.current;
		if (before && (await this.replace(null))) remember(label, () => this.replace(before));
	}

	/** Sets what is being worked on; records nothing. False if it couldn't be saved. */
	async replace(current: Current | null): Promise<boolean> {
		const before = this.current;
		this.current = current;
		try {
			await api.post('/api/currently', { current });
			return true;
		} catch (err) {
			this.current = before;
			notifyError(err);
			return false;
		}
	}
}
