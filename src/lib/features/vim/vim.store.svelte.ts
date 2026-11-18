// Browser state for vim-style navigation: which task the cursor is on and whether its
// title is being edited. Knows nothing about tasks beyond the ids on screen; the page
// passes `cursorId` / `renamingId` into the task list.
import { move, place, resolve, START, type Cursor } from './cursor';
import type { Command } from './keymap';

export class VimStore {
	#ids: () => string[];
	#cursor = $state<Cursor>(START);

	/** The task the cursor is on (null when the list is empty). */
	cursorId = $derived.by(() => resolve(this.#ids(), this.#cursor));
	/** The task whose title is being edited inline, if any. */
	renamingId = $state<string | null>(null);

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
				this.renamingId = this.cursorId;
				return;
		}
	}

	/** Moves the cursor to a task the user clicked. */
	pick(id: string) {
		this.#cursor = place(this.#ids(), id);
	}

	stopRenaming() {
		this.renamingId = null;
	}

	#move(delta: number) {
		this.#cursor = move(this.#ids(), this.#cursor, delta);
	}
}
