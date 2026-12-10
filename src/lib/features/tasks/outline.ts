// The list seen as an outline. Tasks are grouped into sections: first the tasks without
// a category (no title), then one section per category, in category order, each starting
// with a title line. Every title, task and subtask is a line the cursor can be on, except
// what is folded away: a folded title hides its tasks, a folded task its subtasks.
// Also the rules for what nesting, deleting, adding and moving lines does. Pure.
import { carryProperties, filledProperties, keysFor, propertyDef } from './properties';
import { MAX_SUBTASKS, type Subtask, type Task, type TaskCreate, type TaskPosition } from './types';

/** A category, as far as the list is concerned. */
export interface SectionInfo {
	id: string;
	name: string;
}

export interface Section {
	/** The category id; null for the tasks without one (shown first, without a title). */
	id: string | null;
	name: string | null;
	tasks: Task[];
}

export interface Line {
	/** The category id for a title line, the task id for a task line, the subtask id for a subtask line. */
	id: string;
	kind: 'section' | 'task' | 'subtask';
	/** The section the line is in (category id; null = no category). */
	sectionId: string | null;
	/** The task of a task or subtask line; null on a title line. */
	taskId: string | null;
	subtaskId: string | null;
}

export interface View {
	/** Every section with all its tasks, folded or not. */
	sections: Section[];
	/** The lines on screen: what is folded away is left out. */
	lines: Line[];
	/** The lines that can fold: titles with tasks, tasks with subtasks. */
	foldable: ReadonlySet<string>;
	/** The folded ones among them. */
	folded: ReadonlySet<string>;
}

/**
 * Groups `tasks` (in their order) under `categories` (in theirs). Tasks whose category
 * is unknown count as having none. Anything whose id is in `hidden` is left out; a
 * hidden category hides its title only, so hide its tasks too (see `registerLines`).
 * The titles and tasks in `folded` keep their line, but what is under them has none
 * (a fold with nothing under it does nothing).
 */
export function buildView(
	tasks: readonly Task[],
	categories: readonly SectionInfo[],
	hidden: ReadonlySet<string> = new Set(),
	folded: ReadonlySet<string> = new Set()
): View {
	const known = new Set(categories.map((c) => c.id));
	const sectionOf = (task: Task) => (task.categoryId && known.has(task.categoryId) ? task.categoryId : null);
	const shown = tasks.filter((t) => !hidden.has(t.id));
	const sections: Section[] = [
		{ id: null, name: null, tasks: shown.filter((t) => sectionOf(t) === null) },
		...categories
			.filter((c) => !hidden.has(c.id))
			.map((c) => ({ id: c.id, name: c.name, tasks: shown.filter((t) => sectionOf(t) === c.id) }))
	];
	return viewOf(sections, hidden, folded);
}

/**
 * The lines of `sections`: a title line for each section with an id, then its tasks,
 * each followed by its subtasks except hidden ones. What is under a fold in `folded`
 * is left out.
 */
export function viewOf(sections: Section[], hidden: ReadonlySet<string>, folded: ReadonlySet<string>): View {
	const subtasksOf = (task: Task) => task.subtasks.filter((sub) => !hidden.has(sub.id));
	const foldable = new Set([
		...sections.flatMap((s) => (s.id && s.tasks.length ? [s.id] : [])),
		...sections.flatMap((s) => s.tasks.filter((t) => subtasksOf(t).length).map((t) => t.id))
	]);
	const shut = new Set([...folded].filter((id) => foldable.has(id)));
	const lines = sections.flatMap((section): Line[] => [
		...(section.id
			? [{ id: section.id, kind: 'section' as const, sectionId: section.id, taskId: null, subtaskId: null }]
			: []),
		...(section.id && shut.has(section.id) ? [] : section.tasks).flatMap((task): Line[] => [
			{ id: task.id, kind: 'task', sectionId: section.id, taskId: task.id, subtaskId: null },
			...(shut.has(task.id) ? [] : subtasksOf(task)).map((sub) => ({
				id: sub.id,
				kind: 'subtask' as const,
				sectionId: section.id,
				taskId: task.id,
				subtaskId: sub.id
			}))
		])
	]);
	return { sections, lines, foldable, folded: shut };
}

/**
 * What a search (`/`) looks at on each line of `view`: a title's category name, a task's
 * title and tags (after `prefix`, e.g. its category on a list without titles, as the line
 * shows it), a subtask's title and tags. Never a note or the other properties.
 */
export function lineTexts(view: View, prefix?: (task: Task) => string | null): Map<string, string[]> {
	const tasks = new Map(view.sections.flatMap((s) => s.tasks).map((t) => [t.id, t]));
	const names = new Map(view.sections.map((s) => [s.id, s.name ?? '']));
	return new Map(
		view.lines.map((line): [string, string[]] => {
			if (line.kind === 'section') return [line.id, [names.get(line.id) ?? '']];
			const task = tasks.get(line.taskId!)!;
			if (line.kind === 'task') {
				const before = prefix?.(task);
				return [line.id, [...(before ? [before] : []), task.title, ...task.properties.tags]];
			}
			const sub = task.subtasks.find((s) => s.id === line.subtaskId)!;
			return [line.id, [sub.title, ...sub.properties.tags]];
		})
	);
}

/**
 * The line whose fold `line` is under: a subtask's task, a task's title (none for tasks
 * without a category).
 */
export function foldParent(line: Line): string | null {
	return line.kind === 'subtask' ? line.taskId : line.kind === 'task' ? line.sectionId : null;
}

/** Where a new task goes: which section, and next to which task (null = it's the only one). */
export interface Slot {
	sectionId: string | null;
	position: TaskPosition | null;
	/** What it starts with besides its title, if not just the section's category (see by-date.ts). */
	fields?: Pick<TaskCreate, 'categoryId' | 'properties'>;
}

/**
 * Where a new task opened from line `anchorId` goes (`o` = below, `O` = above). On a
 * task or subtask: next to that task. Below a title: first in that section. Above a
 * title: last in the section before it. No anchor: top of the list.
 */
export function draftSlot(view: View, anchorId: string | null, side: 'above' | 'below'): Slot {
	const line = view.lines.find((l) => l.id === anchorId);
	if (!line) {
		const first = view.sections[0].tasks[0];
		return { sectionId: null, position: first ? { anchorId: first.id, side: 'above' } : null };
	}
	if (line.kind !== 'section') return { sectionId: line.sectionId, position: { anchorId: line.taskId!, side } };

	const index = view.sections.findIndex((s) => s.id === line.id);
	const section = side === 'below' ? view.sections[index] : view.sections[index - 1];
	const neighbour = side === 'below' ? section.tasks[0] : section.tasks.at(-1);
	return {
		sectionId: section.id,
		position: neighbour ? { anchorId: neighbour.id, side: side === 'below' ? 'above' : 'below' } : null
	};
}

/**
 * Adding a category (a new title) at `slot` splits its section: the new category goes
 * right after the slot's section in category order, and the tasks of that section below
 * the slot move into it.
 */
export function splitPlan(view: View, slot: Slot): { afterSectionId: string | null; taskIds: string[] } {
	const tasks = view.sections.find((s) => s.id === slot.sectionId)?.tasks ?? [];
	const index = slot.position ? tasks.findIndex((t) => t.id === slot.position!.anchorId) : -1;
	const from = index === -1 ? tasks.length : slot.position!.side === 'below' ? index + 1 : index;
	return { afterSectionId: slot.sectionId, taskIds: tasks.slice(from).map((t) => t.id) };
}

/** The selection-group of a line: lines can only be selected together within a section. */
export function sectionKey(line: Line): string {
	return line.sectionId ?? '';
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
			// What a subtask can have (the note) moves along; the rest is dropped.
			{ id: newIds[i], title: child.title, done: child.done, properties: carryProperties(child.properties, 'subtask') },
			...child.subtasks
		])
	];
	return subtasks.length > MAX_SUBTASKS ? null : subtasks;
}

/**
 * What `>>` does to these lines: their tasks go into the task above the topmost one, in
 * the same section. Other lines are skipped (subtasks can't nest further). Null if there
 * is nothing to do, e.g. the topmost task is the first in its section.
 */
export function indentPlan(view: View, lineIds: readonly string[]): { parentId: string; ids: string[] } | null {
	const selected = new Set(lineIds);
	for (const { tasks } of view.sections) {
		const ids = tasks.filter((t) => selected.has(t.id)).map((t) => t.id);
		if (ids.length === 0) continue;
		const index = tasks.findIndex((t) => t.id === ids[0]);
		return index > 0 ? { parentId: tasks[index - 1].id, ids } : null;
	}
	return null;
}

/**
 * What `<<` does to these lines: each subtask line becomes a task again, grouped by
 * parent (in list order). Other lines are skipped.
 */
export function outdentPlan(lines: readonly Line[], lineIds: readonly string[]): { parentId: string; subtaskIds: string[] }[] {
	const selected = new Set(lineIds);
	const groups = new Map<string, string[]>();
	for (const line of lines) {
		if (line.kind !== 'subtask' || !selected.has(line.id)) continue;
		groups.set(line.taskId!, [...(groups.get(line.taskId!) ?? []), line.subtaskId!]);
	}
	return [...groups].map(([parentId, subtaskIds]) => ({ parentId, subtaskIds }));
}

export interface DeletePlan {
	/** Categories to delete, with every task in them. */
	sectionIds: string[];
	/** Whole tasks to delete (their subtasks go with them). */
	taskIds: string[];
	/** Subtasks to delete on their own, grouped by parent. */
	subtasks: { parentId: string; subtaskIds: string[] }[];
}

/**
 * What deleting these lines removes: a title deletes the category and everything in it;
 * a task line the whole task; a subtask line just that subtask. Nothing is listed twice.
 */
export function deletePlan(lines: readonly Line[], lineIds: readonly string[]): DeletePlan {
	const selected = new Set(lineIds);
	const sectionIds = lines.filter((l) => l.kind === 'section' && selected.has(l.id)).map((l) => l.id);
	const inDeletedSection = (l: Line) => l.sectionId !== null && sectionIds.includes(l.sectionId);
	const taskIds = lines
		.filter((l) => l.kind === 'task' && selected.has(l.id) && !inDeletedSection(l))
		.map((l) => l.id);
	const gone = new Set(taskIds);
	const subtasks = outdentPlan(
		lines.filter((l) => !inDeletedSection(l)),
		lineIds
	).filter((g) => !gone.has(g.parentId));
	return { sectionIds, taskIds, subtasks };
}

/** "2 tasks and 1 subtask", "1 task", ... */
export function countLabel(tasks: number, subtasks: number): string {
	const part = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
	if (tasks && subtasks) return `${part(tasks, 'task')} and ${part(subtasks, 'subtask')}`;
	return tasks ? part(tasks, 'task') : part(subtasks, 'subtask');
}

/**
 * Puts deleted subtasks back (Undo): `before` was the list when they were deleted,
 * `current` is the list now. Keeps the original order, plus anything added since.
 */
export function restoreSubtasks(
	before: readonly Subtask[],
	current: readonly Subtask[],
	restoredIds: ReadonlySet<string>
): Subtask[] {
	const now = new Map(current.map((s) => [s.id, s]));
	const kept = before.flatMap((s) => (restoredIds.has(s.id) ? [s] : (now.get(s.id) ?? [])));
	const known = new Set(before.map((s) => s.id));
	return [...kept, ...current.filter((s) => !known.has(s.id))];
}

/** What tasks lose by becoming subtasks, for the toast: e.g. "due date and category". */
export function droppedFields(tasks: readonly Task[]): string | null {
	const lost = [
		tasks.some((t) => t.categoryId !== null) && 'category',
		// Task properties with a value that subtasks don't have, e.g. "tags".
		...[...new Set(tasks.flatMap((t) => filledProperties(t.properties, 'task')))]
			.filter((key) => !keysFor('subtask').includes(key))
			.map((key) => propertyDef(key).label.toLowerCase())
	].filter((x) => x !== false);
	if (lost.length === 0) return null;
	return lost.length === 1 ? lost[0] : `${lost.slice(0, -1).join(', ')} and ${lost.at(-1)}`;
}

/**
 * What a yank (`y`) holds, cut out of the list until it is pasted: a whole category if
 * its title was yanked; else the yanked tasks (with their subtasks; lone subtask lines
 * are left alone) if any; else the yanked subtasks.
 */
export type Register =
	| { kind: 'section'; sectionId: string }
	| { kind: 'tasks'; taskIds: string[] }
	| { kind: 'subtasks'; items: { parentId: string; subtaskId: string }[] };

export function registerFrom(lines: readonly Line[], lineIds: readonly string[]): Register | null {
	const selected = new Set(lineIds);
	const picked = lines.filter((l) => selected.has(l.id));
	const section = picked.find((l) => l.kind === 'section');
	if (section) return { kind: 'section', sectionId: section.id };
	const taskIds = picked.filter((l) => l.kind === 'task').map((l) => l.id);
	if (taskIds.length) return { kind: 'tasks', taskIds };
	const items = picked
		.filter((l) => l.kind === 'subtask')
		.map((l) => ({ parentId: l.taskId!, subtaskId: l.subtaskId! }));
	return items.length ? { kind: 'subtasks', items } : null;
}

/** The lines a register takes out of view: the whole section, the tasks with their subtasks, or the subtasks. */
export function registerLines(lines: readonly Line[], register: Register): Set<string> {
	const hide = (keep: (l: Line) => boolean) => new Set(lines.filter(keep).map((l) => l.id));
	switch (register.kind) {
		case 'section':
			return hide((l) => l.sectionId === register.sectionId);
		case 'tasks': {
			const tasks = new Set(register.taskIds);
			return hide((l) => l.taskId !== null && tasks.has(l.taskId));
		}
		case 'subtasks':
			return new Set(register.items.map((i) => i.subtaskId));
	}
}

/**
 * Where a paste goes from the cursor's line, and `markerId`: the line to draw the blue
 * line under (a task id means under the whole task, a title id under the title).
 * - tasks: below the cursor's task, in its section; on a title, first in that section.
 * - subtasks: below the cursor's subtask, or last under the cursor's task. Not on a title.
 * - a category: right after the cursor's section.
 * Null if it can't go there.
 */
export type PastePlan =
	| {
			kind: 'tasks';
			sectionId: string | null;
			at: { after: string } | { before: string } | null;
			markerId: string | null;
			/** On a list sorted by date: they take this due date and keep their categories (`sectionId` is unused). */
			due?: { dueDate: string | null; dueTime: string | null };
	  }
	| { kind: 'subtasks'; targetId: string; markerId: string }
	| { kind: 'section'; afterSectionId: string | null; markerId: string | null };

export function pastePlan(view: View, register: Register, cursorId: string | null): PastePlan | null {
	const line = view.lines.find((l) => l.id === cursorId);
	if (register.kind === 'subtasks') {
		return line && line.kind !== 'section' ? { kind: 'subtasks', targetId: line.id, markerId: line.id } : null;
	}
	if (register.kind === 'section') {
		const section = view.sections.find((s) => s.id === (line?.sectionId ?? null))!;
		// Under the last task, or under the title when folded.
		const last = section.id && view.folded.has(section.id) ? undefined : section.tasks.at(-1);
		const markerId = last?.id ?? section.id;
		return { kind: 'section', afterSectionId: section.id, markerId };
	}
	if (!line) return { kind: 'tasks', sectionId: null, at: null, markerId: null };
	if (line.kind === 'section') {
		const first = view.sections.find((s) => s.id === line.id)?.tasks[0];
		return { kind: 'tasks', sectionId: line.id, at: first ? { before: first.id } : null, markerId: line.id };
	}
	return { kind: 'tasks', sectionId: line.sectionId, at: { after: line.taskId! }, markerId: line.taskId };
}

/** The full task order after moving `taskIds` (in that order) next to a task (null = to the end). */
export function pastedTaskOrder(
	allIds: readonly string[],
	taskIds: readonly string[],
	at: { after: string } | { before: string } | null
): string[] {
	const moving = new Set(taskIds);
	const rest = allIds.filter((id) => !moving.has(id));
	const index =
		at === null ? rest.length : 'after' in at ? rest.indexOf(at.after) + 1 : Math.max(0, rest.indexOf(at.before));
	return [...rest.slice(0, index), ...taskIds.filter((id) => allIds.includes(id)), ...rest.slice(index)];
}

/** The category order after moving `id` to right after `afterId` (null = first). */
export function pastedSectionOrder(allIds: readonly string[], id: string, afterId: string | null): string[] {
	const rest = allIds.filter((x) => x !== id);
	const index = afterId === null ? 0 : rest.indexOf(afterId) + 1;
	return [...rest.slice(0, index), id, ...rest.slice(index)];
}

/**
 * The new subtask lists after moving `items` below line `targetId`: after that subtask,
 * or at the end of that task's subtasks when it is a task line. Only changed tasks are
 * returned. Null if the target is unknown or would get too many subtasks.
 */
export function pastedSubtasks(
	tasks: readonly Task[],
	items: Extract<Register, { kind: 'subtasks' }>['items'],
	targetId: string
): Map<string, Subtask[]> | null {
	const moving = items.flatMap(({ parentId, subtaskId }) => {
		const sub = tasks.find((t) => t.id === parentId)?.subtasks.find((s) => s.id === subtaskId);
		return sub ? [sub] : [];
	});
	const ids = new Set(moving.map((s) => s.id));
	const target = tasks.find((t) => t.id === targetId || t.subtasks.some((s) => s.id === targetId));
	if (!target || moving.length === 0) return null;

	const changes = new Map<string, Subtask[]>();
	for (const task of tasks) {
		if (task.subtasks.some((s) => ids.has(s.id))) {
			changes.set(task.id, task.subtasks.filter((s) => !ids.has(s.id)));
		}
	}
	const remaining = changes.get(target.id) ?? target.subtasks;
	const at = target.id === targetId ? remaining.length : remaining.findIndex((s) => s.id === targetId) + 1;
	const subtasks = [...remaining.slice(0, at), ...moving, ...remaining.slice(at)];
	if (subtasks.length > MAX_SUBTASKS) return null;
	changes.set(target.id, subtasks);
	return changes;
}

/** Tasks and subtasks picked out of some lines; titles are skipped. */
export interface Picked {
	taskIds: string[];
	/** Grouped by parent, in list order. */
	subtasks: { parentId: string; subtaskIds: string[] }[];
}

/**
 * What Enter does to these lines: every task and subtask among them gets the same done
 * state, each on its own (a task's subtasks are not touched, nor the other way round).
 * They all become done, unless they all already are; then they all become not done.
 */
export function togglePlan(view: View, lineIds: readonly string[]): Picked & { done: boolean } {
	const selected = new Set(lineIds);
	const taskIds = view.lines.filter((l) => l.kind === 'task' && selected.has(l.id)).map((l) => l.id);
	const subtasks = outdentPlan(view.lines, lineIds);
	const tasks = view.sections.flatMap((s) => s.tasks);
	const states = [
		...taskIds.map((id) => tasks.find((t) => t.id === id)!.done),
		...subtasks.flatMap(({ parentId, subtaskIds }) => {
			const parent = tasks.find((t) => t.id === parentId)!;
			return subtaskIds.map((id) => parent.subtasks.find((s) => s.id === id)!.done);
		})
	];
	return { taskIds, subtasks, done: !states.every(Boolean) };
}

/**
 * How a tab lays the tasks out, and where new and pasted tasks go there. This file is
 * the list (`LIST_LAYOUT`): sections with category titles. by-date.ts has the other.
 */
export interface Layout {
	build: (
		tasks: readonly Task[],
		categories: readonly SectionInfo[],
		hidden?: ReadonlySet<string>,
		folded?: ReadonlySet<string>
	) => View;
	draftSlot: (view: View, anchorId: string | null, side: 'above' | 'below') => Slot;
	pastePlan: (view: View, register: Register, cursorId: string | null) => PastePlan | null;
	/** The line whose fold `line` is under. */
	foldParent: (line: Line) => string | null;
	/** Whether categories are titles (else each task shows its category before its title). */
	titles: boolean;
}

export const LIST_LAYOUT: Layout = { build: buildView, draftSlot, pastePlan, foldParent, titles: true };

/** "#Exams" → "Exams": a new-task title starting with # makes a category instead. */
export function sectionName(title: string): string | null {
	return title.startsWith('#') ? title.slice(1).trim() : null;
}
