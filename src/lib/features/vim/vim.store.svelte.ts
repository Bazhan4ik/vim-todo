// Browser state for vim-style navigation: which line the cursor is on, which lines are
// selected (select mode, `v`), whether a title is being edited, and where a new task is
// being opened. Knows nothing about tasks: the page gives it the line ids on screen and
// the actions to run on lines, and passes `cursorId` / `selectedIds` / `renamingId` /
// `draft` into the task list.
import { move, place, resolve, span, START, type Cursor } from './cursor';
import type { ActionCommand, Command } from './keymap';

/**
 * Runs a command on `ids`, the lines it applies to in list order: the selected lines in
 * select mode, otherwise just the cursor's line. May resolve to the id of the line the
 * cursor should move to afterwards.
 */
export type LinesAction = (ids: string[]) => Promise<string | null> | void;

export interface VimOptions {
	/** The ids of the lines on screen (tasks and their subtasks), in display order. */
	lines: () => string[];
	/** What each action command does. A command without an action does nothing. */
	actions?: Partial<Record<ActionCommand, LinesAction>>;
}

export class VimStore {
	#options: VimOptions;
	#cursor = $state<Cursor>(START);
	/** Where select mode started; null outside select mode. */
	#anchor = $state<Cursor | null>(null);

	/** The line the cursor is on (null when the list is empty). */
	cursorId = $derived.by(() => resolve(this.#options.lines(), this.#cursor));
	selecting = $derived(this.#anchor !== null);
	/** The selected lines in list order, from the anchor to the cursor; empty outside select mode. */
	selectedIds = $derived.by(() => {
		if (!this.#anchor) return [];
		const lines = this.#options.lines();
		return span(lines, resolve(lines, this.#anchor), this.cursorId);
	});
	/** The line whose title is being edited inline, if any. */
	renamingId = $state<string | null>(null);
	/** Where a new task is being typed (`o` / `O`), relative to the line it was opened from. */
	draft = $state<{ anchorId: string | null; side: 'above' | 'below' } | null>(null);

	constructor(options: VimOptions) {
		this.#options = options;
	}

	run(command: Command) {
		switch (command) {
			case 'down':
				return this.#move(1);
			case 'up':
				return this.#move(-1);
			case 'select':
				return this.selecting ? this.stopSelecting() : this.#startSelecting();
			case 'cancel':
				return this.stopSelecting();
			case 'edit':
				this.stopSelecting();
				this.draft = null;
				this.renamingId = this.cursorId;
				return;
			case 'open-below':
				return this.#open('below');
			case 'open-above':
				return this.#open('above');
			default:
				return this.#act(command);
		}
	}

	/** Moves the cursor to a line the user clicked. */
	pick(id: string) {
		this.#cursor = place(this.#options.lines(), id);
	}

	stopSelecting() {
		this.#anchor = null;
	}

	stopRenaming() {
		this.renamingId = null;
	}

	/** Ends the draft; moves the cursor onto the new task if one was created. */
	stopDraft(createdId: string | null) {
		this.draft = null;
		if (createdId) this.pick(createdId);
	}

	#startSelecting() {
		if (this.cursorId) this.#anchor = place(this.#options.lines(), this.cursorId);
	}

	#open(side: 'above' | 'below') {
		this.stopSelecting();
		this.renamingId = null;
		this.draft = { anchorId: this.cursorId, side };
	}

	#move(delta: number) {
		this.#cursor = move(this.#options.lines(), this.#cursor, delta);
	}

	/** Runs an action on the selection (leaving select mode, like vim) or the cursor's line. */
	async #act(command: ActionCommand) {
		const action = this.#options.actions?.[command];
		const ids = this.selecting ? this.selectedIds : this.cursorId ? [this.cursorId] : [];
		this.stopSelecting();
		if (!action || ids.length === 0) return;
		const next = await action(ids);
		if (next) this.pick(next);
	}
}
