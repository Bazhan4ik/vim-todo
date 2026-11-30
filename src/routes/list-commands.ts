// What the vim commands do on the task list: the glue between the vim feature (which only
// knows line ids), the tasks feature (the outline rules in outline.ts) and categories.
// Used by +page.svelte. If the vim feature is removed, this file goes with it.
//
// Commands that change more than one store record their undo here (`remember`, see
// core/undo); commands of a single store record it in that store.
import { notify } from '#lib/core/notify.svelte.ts';
import { notifyUndoable, remember } from '#lib/core/undo.svelte.ts';
import type { CategoriesStore } from '#lib/features/categories/categories.store.svelte.ts';
import type { CurrentlyStore } from '#lib/features/currently/currently.store.svelte.ts';
import {
	countLabel,
	deletePlan,
	indentPlan,
	outdentPlan,
	pastedSectionOrder,
	pastedSubtasks,
	pastedTaskOrder,
	registerFrom,
	splitPlan,
	togglePlan,
	type Layout,
	type Slot,
	type View
} from '#lib/features/tasks/outline.ts';
import { formatDateLong } from '#lib/features/tasks/due.ts';
import type { TasksStore } from '#lib/features/tasks/tasks.store.svelte.ts';
import type { ActionCommand, Command } from '#lib/features/vim/keymap.ts';
import type { LinesAction, VimOptions } from '#lib/features/vim/vim.store.svelte.ts';

interface Context {
	tasks: TasksStore;
	categories: CategoriesStore;
	/** The task being worked on (the Currently line). */
	currently: CurrentlyStore;
	/** What is on screen (yanked lines hidden). */
	view: () => View;
	/** Everything, including yanked lines, laid out as the list. */
	fullView: () => View;
	/** How the current tab lays the tasks out (the list, or sorted by date). */
	layout: () => Layout;
}

export function listActions({ tasks, categories, currently, view }: Context): Record<ActionCommand, LinesAction> {
	return {
		// >>: the tasks go into the task above the topmost one (same section).
		indent: (ids) => {
			const plan = indentPlan(view(), ids);
			return plan ? tasks.nest(plan.ids, plan.parentId) : undefined;
		},
		// <<: the subtasks become tasks again, below their parents.
		outdent: async (ids) => {
			let first: string | null = null;
			for (const { parentId, subtaskIds } of outdentPlan(view().lines, ids)) {
				const created = await tasks.unnest(parentId, subtaskIds);
				first ??= created;
			}
			return first;
		},
		// dd: a title deletes the category and its tasks, a task the task, a subtask the subtask.
		// No question asked: `u` brings them back.
		delete: async (ids) => {
			const plan = deletePlan(view().lines, ids);
			for (const id of plan.sectionIds) await removeSection(id, { tasks, categories });
			await tasks.removeMany(plan);
		},
		// Enter: tick or untick each task and subtask on its own (titles are skipped).
		toggle: (ids) => tasks.setDone(togglePlan(view(), ids)),
		// f: the task becomes the one being worked on (a subtask's task: the Currently line
		// shows tasks only); f on it again, it stops being.
		focus: (ids) => {
			const taskIds = new Set(ids.flatMap((id) => view().lines.find((l) => l.id === id)?.taskId ?? []));
			if (taskIds.size !== 1) {
				if (taskIds.size > 1) notify('Pick one task to work on.');
				return;
			}
			const task = tasks.get([...taskIds][0]);
			if (!task) return;
			if (task.done) return notify('That task is done already.');
			if (currently.taskId === task.id) return currently.stop(`stopped working on “${short(task.title)}”`);
			return currently.start(task.id, `started working on “${short(task.title)}”`);
		}
	};
}

/**
 * Keys on the Currently line (the moves, `l` / `h` and `u` work as on any line): Enter
 * ticks the task and takes it off the line, `dd` (or `f`) only takes it off the line,
 * the task stays in the list. Each is one undo step.
 */
export function currentlyKeys({ tasks, currently }: Pick<Context, 'tasks' | 'currently'>, readOnly?: () => void) {
	return async (_id: string, command: Command) => {
		const before = currently.current;
		const task = before ? tasks.get(before.taskId) : undefined;
		if (!task || (command !== 'toggle' && command !== 'delete' && command !== 'focus')) return;
		if (readOnly) return readOnly();
		const title = `“${short(task.title)}”`;
		if (command !== 'toggle') return currently.stop(`stopped working on ${title}`);
		await tasks.update(task.id, { done: true });
		await currently.replace(null);
		notifyUndoable(`Done: ${title}.`, `finished ${title}`, async () => {
			await tasks.update(task.id, { done: false });
			await currently.replace(before);
		});
	};
}

function short(text: string, max = 40) {
	return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

/** `i` on a title: rename the category (undoable). */
export function renameSection({ categories }: Pick<Context, 'categories'>) {
	return async (id: string, name: string) => {
		const before = categories.name(id);
		if (before === null || before === name) return;
		await categories.rename(id, name);
		remember(`renamed “${before}”`, () => categories.rename(id, before));
	};
}

async function removeSection(id: string, { tasks, categories }: Pick<Context, 'tasks' | 'categories'>) {
	const removed = await categories.removeWithTasks(id);
	if (!removed) return;
	tasks.forget(removed.taskIds);
	const what = `“${removed.category.name}”${removed.taskIds.length ? ` and ${countLabel(removed.taskIds.length, 0)}` : ''}`;
	notifyUndoable(`Deleted ${what}.`, `deleted ${what}`, async () => {
		if (await categories.restore(removed.category)) await tasks.restoreMany(removed.taskIds);
	});
}

/**
 * `p`: tasks go below the cursor's task (or first under a title), subtasks below the
 * cursor's line, a category after the cursor's section. Sorted by date, tasks take the
 * due date of the task they go under instead of its category.
 */
export function listPaste({ tasks, categories, view, fullView, layout }: Context): NonNullable<VimOptions['paste']> {
	return async (registerIds, cursorId) => {
		const held = registerFrom(fullView().lines, registerIds);
		const plan = held && layout().pastePlan(view(), held, cursorId);
		if (!held || !plan) return false;
		if (held.kind === 'section' && plan.kind === 'section') {
			const before = categories.categories.map((c) => c.id);
			await categories.reorder(pastedSectionOrder(before, held.sectionId, plan.afterSectionId));
			remember(`moved “${categories.name(held.sectionId)}”`, () => categories.reorder(before));
			return held.sectionId;
		}
		if (held.kind === 'tasks' && plan.kind === 'tasks' && plan.due) {
			const due = plan.due;
			const before = tasks.tasks.map((t) => t.id);
			const dues = held.taskIds.flatMap((id) => {
				const task = tasks.get(id);
				return task ? [{ id, dueDate: task.properties.dueDate, dueTime: task.properties.dueTime }] : [];
			});
			// The order too, so that among tasks due at the same time they come right after the target.
			await tasks.reorder(pastedTaskOrder(before, held.taskIds, plan.at));
			await Promise.all(dues.map(({ id }) => tasks.update(id, { properties: due })));
			const when = due.dueDate ? `to ${formatDateLong(due.dueDate)}` : 'to no due date';
			remember(`moved ${countLabel(dues.length, 0)} ${when}`, async () => {
				await tasks.reorder(before);
				await Promise.all(dues.map(({ id, dueDate, dueTime }) => tasks.update(id, { properties: { dueDate, dueTime } })));
			});
			return held.taskIds[0];
		}
		if (held.kind === 'tasks' && plan.kind === 'tasks') {
			const before = tasks.tasks.map((t) => t.id);
			// Where each moved task came from, grouped by category, to send them back.
			const from = new Map<string | null, string[]>();
			for (const id of held.taskIds) {
				const categoryId = tasks.get(id)?.categoryId ?? null;
				from.set(categoryId, [...(from.get(categoryId) ?? []), id]);
			}
			await tasks.reorder(pastedTaskOrder(before, held.taskIds, plan.at), {
				taskIds: held.taskIds,
				categoryId: plan.sectionId
			});
			remember(`moved ${countLabel(held.taskIds.length, 0)}`, async () => {
				for (const [categoryId, taskIds] of from) await tasks.reorder(before, { taskIds, categoryId });
			});
			return held.taskIds[0];
		}
		if (held.kind === 'subtasks' && plan.kind === 'subtasks') {
			const changes = pastedSubtasks(tasks.tasks, held.items, plan.targetId);
			if (!changes) return false;
			const before = new Map([...changes.keys()].map((id) => [id, tasks.get(id)!.subtasks]));
			await tasks.replaceSubtasks(changes);
			remember(`moved ${countLabel(0, held.items.length)}`, () => tasks.replaceSubtasks(before));
			return held.items[0].subtaskId;
		}
		return false;
	};
}

/** "#Name" in the new-task row: a new category there, taking the tasks below it in that section. */
export function addSection({ tasks, categories, view }: Pick<Context, 'tasks' | 'categories' | 'view'>) {
	return async (name: string, slot: Slot): Promise<string | null> => {
		const { afterSectionId, taskIds } = splitPlan(view(), slot);
		const created = await categories.insert(name, afterSectionId, taskIds);
		if (!created) return null;
		tasks.setCategoryLocally(taskIds, created.id);
		remember(`added “${name}”`, async () => {
			// Its tasks go back to the section they were split from, then it goes.
			if (taskIds.length) {
				await tasks.reorder(tasks.tasks.map((t) => t.id), { taskIds, categoryId: slot.sectionId });
			}
			await categories.remove(created.id);
		});
		return created.id;
	};
}
