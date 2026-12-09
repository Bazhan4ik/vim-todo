// Browser-side task state. Updates are optimistic: the list changes immediately,
// then the server is called; on failure the list is reloaded and the error shown.
//
// Methods that are user commands (create, rename, setDone, nest, unnest, removeMany)
// record how to reverse themselves with `remember` (see core/undo). Their reverses only
// use the plain methods (update, discard, restoreMany, ...), which record nothing.
import { api } from '#lib/core/api.ts';
import { notify, notifyError } from '#lib/core/notify.svelte.ts';
import { browserTimeZone } from '#lib/core/time.ts';
import { notifyUndoable, remember } from '#lib/core/undo.svelte.ts';
import { countLabel, droppedFields, restoreSubtasks, type DeletePlan, type Picked } from './outline';
import { todayIn } from './due';
import { propertyDef, type PropertyKey, type SubtaskProperties, type TaskProperties } from './properties';
import type { Subtask, Task, TaskCreate, TaskPatch } from './types';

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
			remember(`added “${truncate(task.title)}”`, () => this.discard([task.id]));
			return task;
		} catch (err) {
			notifyError(err);
			return null;
		}
	}

	async update(id: string, patch: TaskPatch) {
		const index = this.tasks.findIndex((t) => t.id === id);
		if (index === -1) return;
		const current = this.tasks[index];
		// `properties` in a patch only sets the properties given (as on the server).
		this.tasks[index] = { ...current, ...patch, properties: { ...current.properties, ...patch.properties } };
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

	async rename(id: string, title: string) {
		const before = this.get(id)?.title;
		if (before === undefined || before === title) return;
		await this.update(id, { title });
		remember(`renamed “${truncate(before)}”`, () => this.update(id, { title: before }));
	}

	/** Sets one property of a task (see properties.ts). Undoable. */
	async setProperty<K extends keyof TaskProperties>(id: string, key: K, value: TaskProperties[K]) {
		const task = this.get(id);
		if (!task) return;
		// With the properties that change along (e.g. clearing the date clears the time).
		const current = task.properties as Record<string, unknown>;
		const changes: Record<string, unknown> = {
			[key]: value,
			...propertyDef(key).alsoSet?.(value, current, todayIn(browserTimeZone()))
		};
		const before = Object.fromEntries(Object.keys(changes).map((k) => [k, current[k]]));
		if (Object.keys(changes).every((k) => JSON.stringify(changes[k]) === JSON.stringify(before[k]))) return;
		await this.update(id, { properties: changes as Partial<TaskProperties> });
		remember(`changed the ${propertyDef(key).label.toLowerCase()} of “${truncate(task.title)}”`, () =>
			this.update(id, { properties: before as Partial<TaskProperties> })
		);
	}

	/** Empties a property of a task, or of one of its subtasks (`dd` in the details). Undoable. */
	clearProperty(taskId: string, subtaskId: string | null, key: PropertyKey) {
		const empty = structuredClone(propertyDef(key).empty) as never;
		if (subtaskId) return this.setSubtaskProperty(taskId, subtaskId, key as keyof SubtaskProperties, empty);
		return this.setProperty(taskId, key as keyof TaskProperties, empty);
	}

	/** Sets one property of a subtask (subtasks have fewer, see properties.ts). Undoable. */
	async setSubtaskProperty<K extends keyof SubtaskProperties>(
		taskId: string,
		subtaskId: string,
		key: K,
		value: SubtaskProperties[K]
	) {
		const sub = this.get(taskId)?.subtasks.find((s) => s.id === subtaskId);
		// By value: tags are a new array every time.
		if (!sub || JSON.stringify(sub.properties[key]) === JSON.stringify(value)) return;
		const set = (v: SubtaskProperties[K]) =>
			this.#setSubtaskFields(taskId, new Map([[subtaskId, { properties: { ...this.#subtask(taskId, subtaskId)!.properties, [key]: v } }]]));
		const before = sub.properties[key];
		await set(value);
		remember(`changed the ${propertyDef(key).label.toLowerCase()} of “${truncate(sub.title)}”`, () => set(before));
	}

	#subtask(taskId: string, subtaskId: string): Subtask | undefined {
		return this.get(taskId)?.subtasks.find((s) => s.id === subtaskId);
	}

	async renameSubtask(taskId: string, subtaskId: string, title: string) {
		const before = this.get(taskId)?.subtasks.find((s) => s.id === subtaskId)?.title;
		if (before === undefined || before === title) return;
		await this.#setSubtaskFields(taskId, new Map([[subtaskId, { title }]]));
		remember(`renamed “${truncate(before)}”`, () =>
			this.#setSubtaskFields(taskId, new Map([[subtaskId, { title: before }]]))
		);
	}

	/** Changes some fields of some subtasks of a task, leaving the rest of its list as it is now. */
	#setSubtaskFields(taskId: string, changes: Map<string, Partial<Subtask>>) {
		const task = this.get(taskId);
		if (!task) return;
		return this.update(taskId, {
			subtasks: task.subtasks.map((s) => (changes.has(s.id) ? { ...s, ...changes.get(s.id) } : s))
		});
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
			categoryId: t.categoryId,
			subtasks: t.subtasks,
			properties: t.properties,
			done: t.done
		}));
		notifyUndoable(
			`Moved ${what} into “${truncate(parent.title)}”.` + (lost ? ` Dropped ${whose} ${lost}.` : ''),
			`moved ${what} into “${truncate(parent.title)}”`,
			() => this.#unnest(parent.id, added, originals)
		);
	}

	/**
	 * Turns subtasks of `parentId` back into tasks, right below it, in its category.
	 * Returns the first new task's id.
	 */
	async unnest(parentId: string, subtaskIds: string[]): Promise<string | null> {
		const before = this.get(parentId)?.subtasks ?? [];
		const created = await this.#unnest(parentId, subtaskIds);
		if (created.length === 0) return null;
		const ids = new Set(subtaskIds);
		remember(`made ${countLabel(0, created.length)} into tasks`, async () => {
			await this.discard(created.map((t) => t.id));
			const current = this.get(parentId);
			if (current) await this.update(parentId, { subtasks: restoreSubtasks(before, current.subtasks, ids) });
		});
		return created[0].id;
	}

	/** Replaces subtasks of `parentId` with tasks below it (see `unnestSchema`); records nothing. */
	async #unnest(parentId: string, subtaskIds: string[], tasks?: TaskCreate[]): Promise<Task[]> {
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
			return created;
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
			return [];
		}
	}

	/** Marks tasks and subtasks done (or not), each on its own; nothing cascades. Undoable. */
	async setDone({ taskIds, subtasks, done }: Picked & { done: boolean }) {
		const tasksBefore = new Map(taskIds.flatMap((id) => (this.get(id) ? [[id, this.get(id)!.done] as const] : [])));
		const subtasksBefore = subtasks.map(({ parentId, subtaskIds }) => ({
			parentId,
			states: new Map(
				(this.get(parentId)?.subtasks ?? []).filter((s) => subtaskIds.includes(s.id)).map((s) => [s.id, { done: s.done }])
			)
		}));
		await this.#setDone(new Map(taskIds.map((id) => [id, done])), subtasks.map(({ parentId, subtaskIds }) => ({
			parentId,
			states: new Map(subtaskIds.map((id) => [id, { done }]))
		})));
		const count = tasksBefore.size + subtasksBefore.reduce((n, g) => n + g.states.size, 0);
		remember(`${done ? 'ticked' : 'unticked'} ${count === 1 ? '1 line' : `${count} lines`}`, () =>
			this.#setDone(tasksBefore, subtasksBefore)
		);
	}

	#setDone(tasks: Map<string, boolean>, subtasks: { parentId: string; states: Map<string, Partial<Subtask>> }[]) {
		return Promise.all([
			...[...tasks].map(([id, done]) => this.update(id, { done })),
			...subtasks.map(({ parentId, states }) => this.#setSubtaskFields(parentId, states))
		]);
	}

	/** Sets the subtask lists of several tasks at once (e.g. subtasks moved between them). */
	async replaceSubtasks(changes: Map<string, Subtask[]>) {
		await Promise.all([...changes].map(([id, subtasks]) => this.update(id, { subtasks })));
	}

	/**
	 * Deletes whole tasks (to the trash) and single subtasks in one go, with one toast
	 * and one Undo for all of it.
	 */
	async removeMany({ taskIds, subtasks }: DeletePlan) {
		const removed = taskIds.flatMap((id) => this.get(id) ?? []);
		const edits = subtasks.flatMap(({ parentId, subtaskIds }) => {
			const parent = this.get(parentId);
			return parent ? [{ parentId, before: parent.subtasks, ids: new Set(subtaskIds) }] : [];
		});
		if (removed.length === 0 && edits.length === 0) return;

		const gone = new Set(removed.map((t) => t.id));
		this.tasks = this.tasks
			.filter((t) => !gone.has(t.id))
			.map((t) => {
				const edit = edits.find((e) => e.parentId === t.id);
				return edit ? { ...t, subtasks: t.subtasks.filter((s) => !edit.ids.has(s.id)) } : t;
			});
		try {
			if (removed.length) await api.post('/api/tasks/delete', { ids: [...gone] });
			for (const { parentId, before, ids } of edits) {
				await api.patch(`/api/tasks/${parentId}`, { subtasks: before.filter((s) => !ids.has(s.id)) });
			}
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
			return;
		}

		const subtaskCount = edits.reduce((n, e) => n + e.ids.size, 0);
		const what =
			removed.length === 1 && subtaskCount === 0
				? `“${truncate(removed[0].title)}”`
				: countLabel(removed.length, subtaskCount);
		notifyUndoable(`Deleted ${what}.`, `deleted ${what}`, async () => {
			await this.restoreMany(removed.map((t) => t.id));
			for (const { parentId, before, ids } of edits) {
				const current = this.get(parentId);
				if (current) await this.update(parentId, { subtasks: restoreSubtasks(before, current.subtasks, ids) });
			}
		});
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

	/** Takes several tasks out of the trash in one request. */
	async restoreMany(ids: string[]) {
		if (ids.length === 0) return;
		try {
			const restored = await api.post<Task[]>('/api/tasks/restore', { ids });
			const back = new Set(restored.map((t) => t.id));
			this.tasks = [...this.tasks.filter((t) => !back.has(t.id)), ...restored].sort((a, b) => a.order - b.order);
		} catch (err) {
			notifyError(err);
		}
	}

	/** Removes tasks for good (not to the trash): the reverse of creating them. */
	async discard(ids: string[]) {
		if (ids.length === 0) return;
		this.forget(ids);
		try {
			await api.post('/api/tasks/discard', { ids });
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
		}
	}

	/** Drops tasks from the list without a request (the server already removed them). */
	forget(ids: string[]) {
		const gone = new Set(ids);
		this.tasks = this.tasks.filter((t) => !gone.has(t.id));
	}

	/** Sets the category of tasks locally (the server already did, e.g. a new category took them). */
	setCategoryLocally(ids: string[], categoryId: string | null) {
		const moved = new Set(ids);
		this.tasks = this.tasks.map((t) => (moved.has(t.id) ? { ...t, categoryId } : t));
	}

	/**
	 * `ids` is the new sequence of the tasks currently on screen (possibly a filtered
	 * subset). Mirrors `reorderTasks` on the server. With `assign`, those tasks also move
	 * into that category, in the same request.
	 */
	async reorder(ids: string[], assign?: { taskIds: string[]; categoryId: string | null }) {
		if (assign) this.setCategoryLocally(assign.taskIds, assign.categoryId);
		const byId = new Map(this.tasks.map((t) => [t.id, t]));
		const sequence = ids.filter((id) => byId.has(id));
		const slots = sequence.map((id) => byId.get(id)!.order).sort((a, b) => a - b);
		const newOrder = new Map(sequence.map((id, i) => [id, slots[i]]));
		this.tasks = this.tasks
			.map((t) => (newOrder.has(t.id) ? { ...t, order: newOrder.get(t.id)! } : t))
			.sort((a, b) => a.order - b.order);
		try {
			await api.post('/api/tasks/reorder', { ids: sequence, assign });
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
		}
	}
}

function truncate(text: string, max = 40) {
	return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
