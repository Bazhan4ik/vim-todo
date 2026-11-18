// Browser state for vim-style navigation: which task the cursor is on, whether its
// title is being edited, and where a new task is being opened. Knows nothing about
// tasks beyond the ids on screen; the page passes `cursorId` / `renamingId` / `draft`
// into the task list.
import { move, place, resolve, START, type Cursor } from './cursor';
import type { Command } from './keymap';

export class VimStore {
	#ids: () => string[];
	#cursor = $state<Cursor>(START);

	/** The task the cursor is on (null when the list is empty). */
	cursorId = $derived.by(() => resolve(this.#ids(), this.#cursor));
	/** The task whose title is being edited inline, if any. */
	renamingId = $state<string | null>(null);
	/** Where a new task is being typed (`o` / `O`), relative to the task it was opened from. */
	draft = $state<{ anchorId: string | null; side: 'above' | 'below' } | null>(null);

	/** `ids` returns the ids of the tasks on screen, in display order. */
	constructor(ids: () => string[]) {
		this.#ids = ids;
	}

	run(command: Command) {
		switch (command) {
			case 'down':
				return this.#move(1);
			case 'up':
				return this.#move(-1);
			case 'edit':
				this.draft = null;
				this.renamingId = this.cursorId;
				return;
			case 'open-below':
				return this.#open('below');
			case 'open-above':
				return this.#open('above');
		}
	}

	/** Moves the cursor to a task the user clicked. */
	pick(id: string) {
		this.#cursor = place(this.#ids(), id);
	}

	stopRenaming() {
		this.renamingId = null;
	}

	/** Ends the draft; moves the cursor onto the new task if one was created. */
	stopDraft(createdId: string | null) {
		this.draft = null;
		if (createdId) this.pick(createdId);
	}

	#open(side: 'above' | 'below') {
		this.renamingId = null;
		this.draft = { anchorId: this.cursorId, side };
	}

	#move(delta: number) {
		this.#cursor = move(this.#ids(), this.#cursor, delta);
	}
}
