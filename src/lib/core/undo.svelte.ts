// Undo: a short list of the latest reversible steps, newest last. A command that changes
// data calls `remember(label, reverse)` (or `notifyUndoable`, which also shows a toast
// with an Undo button); `undo()` runs the newest reverse. The list lives in this page
// only and is lost on reload.
//
// A reverse must not remember anything itself: build it from plain store methods, not
// from other undoable commands.
import { notify, notifyError } from './notify.svelte';

/** How many steps can be undone. */
export const UNDO_LIMIT = 10;

interface Step {
	id: number;
	/** What the step did, e.g. "moved 2 tasks"; shown as "Undid: moved 2 tasks". */
	label: string;
	reverse: () => Promise<unknown> | unknown;
}

let nextId = 1;
const steps = $state<Step[]>([]);
let running = false;

/** Records a reversible step; returns its id (for undoing that step specifically). */
export function remember(label: string, reverse: Step['reverse']): number {
	const id = nextId++;
	steps.push({ id, label, reverse });
	if (steps.length > UNDO_LIMIT) steps.splice(0, steps.length - UNDO_LIMIT);
	return id;
}

/** Shows `message` with an Undo button that undoes this step (also reachable with `u`). */
export function notifyUndoable(message: string, label: string, reverse: Step['reverse']) {
	const id = remember(label, reverse);
	notify(message, { action: { label: 'Undo', run: () => undo(id) } });
}

/**
 * Undoes the newest step, or step `id` (a toast's Undo button). Returns false if there
 * was nothing to undo.
 */
export async function undo(id?: number): Promise<boolean> {
	if (running) return false;
	const index = id === undefined ? steps.length - 1 : steps.findIndex((s) => s.id === id);
	if (index === -1) {
		if (id === undefined) notify('Nothing to undo.');
		return false;
	}
	const [step] = steps.splice(index, 1);
	running = true;
	try {
		await step.reverse();
		notify(`Undid: ${step.label}.`);
		return true;
	} catch (err) {
		notifyError(err);
		return false;
	} finally {
		running = false;
	}
}

/** Forgets every step (e.g. when the page whose data they refer to goes away). */
export function clearUndo() {
	steps.length = 0;
}

export function canUndo(): boolean {
	return steps.length > 0;
}
