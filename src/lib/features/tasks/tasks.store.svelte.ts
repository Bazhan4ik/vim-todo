// Browser-side task state. Updates are optimistic: the list changes immediately,
// then the server is called; on failure the list is reloaded and the error shown.
import { api } from '#lib/core/api.ts';
import { notify, notifyError } from '#lib/core/notify.svelte.ts';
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
