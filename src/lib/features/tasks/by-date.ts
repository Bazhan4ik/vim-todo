// The tasks not done yet, sorted by due date (the Upcoming tab): one list without
// category titles, each task showing its category before its title instead. Soonest
// first, overdue at the top; a date without a time counts as the end of that day; tasks
// without a due date come last. Equal ones keep the list's order (`order`). A task
// ticked here leaves the list (Undo brings it back); its subtasks show ticked or not.
//
// Where a task is in this list is its due date, so things stay where they were put: a
// new task opened next to one gets that one's category and due date, and pasted tasks
// take the due date of the task they go under (keeping their own categories). Pure.
import {
	draftSlot,
	pastePlan,
	viewOf,
	type Layout,
	type Line,
	type PastePlan,
	type Register,
	type SectionInfo,
	type Slot,
	type View
} from './outline';
import type { Task } from './types';

/** The open `tasks` (in list order) sorted by due date, as one untitled section. Folds and hiding work as in `buildView`. */
export function buildDateView(
	tasks: readonly Task[],
	_categories: readonly SectionInfo[],
	hidden: ReadonlySet<string> = new Set(),
	folded: ReadonlySet<string> = new Set()
): View {
	// A hidden category's tasks are in `hidden` too (see `registerLines`).
	const sorted = tasks.filter((t) => !t.done && !hidden.has(t.id)).sort(byDue);
	return viewOf([{ id: null, name: null, tasks: sorted }], hidden, folded);
}

/** Earlier due first, then no due date. Array#sort is stable, so equal ones keep list order. */
function byDue(a: Task, b: Task): number {
	const x = dueKey(a);
	const y = dueKey(b);
	if (x === y) return 0;
	if (x === null) return 1;
	if (y === null) return -1;
	return x < y ? -1 : 1;
}

/** "2026-11-20 18:00"; without a time, the end of the day. Sorts as text. */
function dueKey(task: Task): string | null {
	const { dueDate, dueTime } = task.properties;
	return dueDate ? `${dueDate} ${dueTime ?? '23:59'}` : null;
}

function due(task: Task) {
	return { dueDate: task.properties.dueDate, dueTime: task.properties.dueTime };
}

/** A new task opened next to a task (or one of its subtasks) gets its category and due date, so it shows up right there. */
export function dateDraftSlot(view: View, anchorId: string | null, side: 'above' | 'below'): Slot {
	const anchor = taskOfLine(view, anchorId);
	if (!anchor) return draftSlot(view, null, side);
	return {
		sectionId: null,
		position: { anchorId: anchor.id, side },
		fields: { categoryId: anchor.categoryId, properties: due(anchor) }
	};
}

/**
 * `p`: tasks go below the cursor's task and take its due date (none on an empty list);
 * subtasks go as on the list. A category can't be pasted here.
 */
export function datePastePlan(view: View, register: Register, cursorId: string | null): PastePlan | null {
	if (register.kind === 'section') return null;
	if (register.kind === 'subtasks') return pastePlan(view, register, cursorId);
	const target = taskOfLine(view, cursorId);
	if (!target) return { kind: 'tasks', sectionId: null, at: null, markerId: null, due: { dueDate: null, dueTime: null } };
	return { kind: 'tasks', sectionId: null, at: { after: target.id }, markerId: target.id, due: due(target) };
}

/** Without titles, only a task's subtasks fold under it. */
function dateFoldParent(line: Line): string | null {
	return line.kind === 'subtask' ? line.taskId : null;
}

function taskOfLine(view: View, lineId: string | null): Task | null {
	const line = view.lines.find((l) => l.id === lineId);
	return (line && view.sections[0].tasks.find((t) => t.id === line.taskId)) ?? null;
}

export const DATE_LAYOUT: Layout = {
	build: buildDateView,
	draftSlot: dateDraftSlot,
	pastePlan: datePastePlan,
	foldParent: dateFoldParent,
	titles: false
};
