// Browser-side task state. Updates are optimistic: the list changes immediately,
// then the server is called; on failure the list is reloaded and the error shown.
import { api } from '#lib/core/api.ts';
import { notify, notifyError } from '#lib/core/notify.svelte.ts';
import { droppedFields } from './outline';
import type { Task, TaskCreate, TaskPatch } from './types';

export class TasksStore {
	tasks = $state<Task[]>([]);

	constructor(initial: Task[]) {
		this.tasks = initial;
	}

	get(id: string): Task | undefined {
		return this.tasks.find((t) => t.id === id);
	}

	async reload() {
		this.tasks = await api.get<Task[]>('/api/tasks');
	}

	async create(input: TaskCreate): Promise<Task | null> {
		try {
			const task = await api.post<Task>('/api/tasks', input);
			// Mirror the server: an insert next to an anchor shifts the tasks after it down.
			const others = input.position
				? this.tasks.map((t) => (t.order >= task.order ? { ...t, order: t.order + 1 } : t))
				: this.tasks;
			this.tasks = [task, ...others].sort((a, b) => a.order - b.order);
			return task;
		} catch (err) {
			notifyError(err);
			return null;
		}
	}

	async update(id: string, patch: TaskPatch) {
		const index = this.tasks.findIndex((t) => t.id === id);
		if (index === -1) return;
		this.tasks[index] = { ...this.tasks[index], ...patch };
		try {
			const saved = await api.patch<Task>(`/api/tasks/${id}`, patch);
			const current = this.tasks.findIndex((t) => t.id === id);
			// Only take server-owned fields so that edits made while saving are not overwritten.
			if (current !== -1) {
				this.tasks[current] = {
					...this.tasks[current],
					doneAt: saved.doneAt,
					updatedAt: saved.updatedAt
				};
			}
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
		}
	}

	/**
	 * Turns tasks `ids` (in this order) into subtasks of `parentId`. The tasks are
	 * removed on the server; Undo re-creates them from the copies held here. Returns the
	 * first new subtask's id.
	 */
	async nest(ids: string[], parentId: string): Promise<string | null> {
		const parent = this.get(parentId);
		const children = ids.flatMap((id) => this.get(id) ?? []);
		if (!parent || children.length === 0) return null;
		try {
			const result = await api.post<{ parent: Task; subtaskIds: string[] }>('/api/tasks/nest', {
				ids: children.map((t) => t.id),
				parentId
			});
			const moved = new Set(children.map((t) => t.id));
			this.tasks = this.tasks
				.filter((t) => !moved.has(t.id))
				.map((t) => (t.id === parentId ? result.parent : t));
			this.#notifyNested(children, parent, result.subtaskIds);
			return result.subtaskIds[0] ?? null;
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
			return null;
		}
	}

	#notifyNested(children: Task[], parent: Task, subtaskIds: string[]) {
		const what = children.length === 1 ? `“${truncate(children[0].title)}”` : `${children.length} tasks`;
		const lost = droppedFields(children);
		const whose = children.length === 1 ? 'its' : 'their';
		// Undo: take the subtasks they became (and their own subtasks, which followed
		// them) out of the parent, and put the original tasks back below it, with every
		// field. They come back with new ids.
		const added = [...subtaskIds, ...children.flatMap((t) => t.subtasks.map((s) => s.id))];
		const originals: TaskCreate[] = children.map((t) => ({
			title: t.title,
			description: t.description,
			categoryId: t.categoryId,
			dueAt: t.dueAt,
			dueAllDay: t.dueAllDay,
			estimateMinutes: t.estimateMinutes,
			subtasks: t.subtasks,
			done: t.done
		}));
		const undo = () => this.unnest(parent.id, added, originals);
		notify(
			`Moved ${what} into “${truncate(parent.title)}”.` + (lost ? ` Dropped ${whose} ${lost}.` : ''),
			{ action: { label: 'Undo', run: undo } }
		);
	}

	/**
	 * Turns subtasks of `parentId` back into tasks, right below it, in its category
	 * (or replaces them with `tasks`, see `unnestSchema`). Returns the first new task's id.
	 */
	async unnest(parentId: string, subtaskIds: string[], tasks?: TaskCreate[]): Promise<string | null> {
		try {
			const { parent, created } = await api.post<{ parent: Task; created: Task[] }>(
				'/api/tasks/unnest',
				{ parentId, subtaskIds, tasks }
			);
			// Mirror the server: everything below the parent moves down to make room.
			const shifted = this.tasks.map((t) =>
				t.id === parentId ? parent : t.order > parent.order ? { ...t, order: t.order + created.length } : t
			);
			this.tasks = [...shifted, ...created].sort((a, b) => a.order - b.order);
			return created[0]?.id ?? null;
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
			return null;
		}
	}

	async remove(id: string) {
		const task = this.get(id);
		if (!task) return;
		this.tasks = this.tasks.filter((t) => t.id !== id);
		try {
			await api.delete(`/api/tasks/${id}`);
			notify(`Deleted “${truncate(task.title)}”.`, {
				action: { label: 'Undo', run: () => this.restore(id) }
			});
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
		}
	}

	async restore(id: string) {
		try {
			const task = await api.post<Task>(`/api/tasks/${id}/restore`);
			this.tasks = [...this.tasks.filter((t) => t.id !== id), task].sort((a, b) => a.order - b.order);
		} catch (err) {
			notifyError(err);
		}
	}

	/**
	 * `ids` is the new sequence of the tasks currently on screen (possibly a filtered
	 * subset). Mirrors `reorderTasks` on the server.
	 */
	async reorder(ids: string[]) {
		const byId = new Map(this.tasks.map((t) => [t.id, t]));
		const sequence = ids.filter((id) => byId.has(id));
		const slots = sequence.map((id) => byId.get(id)!.order).sort((a, b) => a - b);
		const newOrder = new Map(sequence.map((id, i) => [id, slots[i]]));
		this.tasks = this.tasks
			.map((t) => (newOrder.has(t.id) ? { ...t, order: newOrder.get(t.id)! } : t))
			.sort((a, b) => a.order - b.order);
		try {
			await api.post('/api/tasks/reorder', { ids: sequence });
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
		}
	}
}

function truncate(text: string, max = 40) {
	return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
