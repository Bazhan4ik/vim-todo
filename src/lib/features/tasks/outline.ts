// The list seen as an outline: each task is a line, followed by a line per subtask while
// its subtasks are shown. Also the rules for turning a task into a subtask. Pure.
import { MAX_SUBTASKS, type Subtask, type Task } from './types';

export interface Line {
	/** The task id for a task line, the subtask id for a subtask line. */
	id: string;
	taskId: string;
	subtaskId: string | null;
}

/** Subtasks are listed under open tasks only; finished tasks collapse to a count. */
export function showsSubtasks(task: Task): boolean {
	return !task.done;
}

export function taskLines(tasks: readonly Task[]): Line[] {
	return tasks.flatMap((task) => [
		{ id: task.id, taskId: task.id, subtaskId: null },
		...(showsSubtasks(task)
			? task.subtasks.map((sub) => ({ id: sub.id, taskId: task.id, subtaskId: sub.id }))
			: [])
	]);
}

/** The id of the task a line belongs to (itself for a task line), or null if unknown. */
export function taskOf(tasks: readonly Task[], lineId: string): string | null {
	const task = tasks.find((t) => t.id === lineId || t.subtasks.some((s) => s.id === lineId));
	return task?.id ?? null;
}

/** The task shown directly above `taskId`, i.e. the one it would be nested into. */
export function taskAbove(tasks: readonly Task[], taskId: string): Task | null {
	const index = tasks.findIndex((t) => t.id === taskId);
	return index > 0 ? tasks[index - 1] : null;
}

/**
 * `parent`'s subtasks after `children` are moved in at the end, in order, as subtasks
 * with the ids `newIds`. Subtasks don't nest, so each child's own subtasks follow it at
 * the same level. Null if that would be too many.
 */
export function nestedSubtasks(parent: Task, children: readonly Task[], newIds: readonly string[]): Subtask[] | null {
	const subtasks = [
		...parent.subtasks,
		...children.flatMap((child, i) => [
			{ id: newIds[i], title: child.title, done: child.done },
			...child.subtasks
		])
	];
	return subtasks.length > MAX_SUBTASKS ? null : subtasks;
}

/**
 * What `>>` does to these lines: their tasks go into the task above the topmost one.
 * Subtask lines are skipped (subtasks can't nest further). Null if there is nothing to
 * do, e.g. the topmost task is the first in the list.
 */
export function indentPlan(tasks: readonly Task[], lineIds: readonly string[]): { parentId: string; ids: string[] } | null {
	const selected = new Set(lineIds);
	const ids = tasks.filter((t) => selected.has(t.id)).map((t) => t.id);
	const parent = ids.length ? taskAbove(tasks, ids[0]) : null;
	return parent ? { parentId: parent.id, ids } : null;
}

/**
 * What `<<` does to these lines: each subtask line becomes a task again, grouped by
 * parent (in list order). Task lines are skipped.
 */
export function outdentPlan(lines: readonly Line[], lineIds: readonly string[]): { parentId: string; subtaskIds: string[] }[] {
	const selected = new Set(lineIds);
	const groups = new Map<string, string[]>();
	for (const line of lines) {
		if (!line.subtaskId || !selected.has(line.id)) continue;
		groups.set(line.taskId, [...(groups.get(line.taskId) ?? []), line.subtaskId]);
	}
	return [...groups].map(([parentId, subtaskIds]) => ({ parentId, subtaskIds }));
}

/** What tasks lose by becoming subtasks, for the toast: e.g. "due date and category". */
export function droppedFields(tasks: readonly Task[]): string | null {
	const lost = [
		tasks.some((t) => t.description.trim() !== '') && 'first steps',
		tasks.some((t) => t.dueAt !== null) && 'due date',
		tasks.some((t) => t.categoryId !== null) && 'category',
		tasks.some((t) => t.estimateMinutes !== null) && 'time estimate'
	].filter((x) => x !== false);
	if (lost.length === 0) return null;
	return lost.length === 1 ? lost[0] : `${lost.slice(0, -1).join(', ')} and ${lost.at(-1)}`;
}
