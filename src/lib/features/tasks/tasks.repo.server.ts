// All MongoDB access for tasks (collection `tasks`). Nothing else touches the collection.
import { collection } from '#lib/core/db.server.ts';
import { DAY } from '#lib/core/time.ts';
import { newId, taskCreateSchema, type Subtask, type Task, type TaskCreate, type TaskPatch } from './types';

/** Deleted tasks stay restorable for this long, then MongoDB purges them. */
export const TRASH_RETENTION_DAYS = 30;

interface TaskDoc {
	_id: string;
	title: string;
	description: string;
	categoryId: string | null;
	done: boolean;
	doneAt: Date | null;
	dueAt: Date | null;
	dueAllDay: boolean;
	estimateMinutes: number | null;
	subtasks: Subtask[];
	order: number;
	createdAt: Date;
	updatedAt: Date;
	deletedAt: Date | null;
}

const tasks = () =>
	collection<TaskDoc>('tasks', (col) =>
		Promise.all([
			col.createIndex({ order: 1 }),
			col.createIndex(
				{ deletedAt: 1 },
				{ expireAfterSeconds: (TRASH_RETENTION_DAYS * DAY) / 1000 }
			)
		])
	);

const iso = (date: Date | null) => (date ? date.toISOString() : null);

function toTask(doc: TaskDoc): Task {
	return {
		id: doc._id,
		title: doc.title,
		description: doc.description,
		categoryId: doc.categoryId,
		done: doc.done,
		doneAt: iso(doc.doneAt),
		dueAt: iso(doc.dueAt),
		dueAllDay: doc.dueAllDay,
		estimateMinutes: doc.estimateMinutes,
		subtasks: doc.subtasks,
		order: doc.order,
		createdAt: doc.createdAt.toISOString(),
		updatedAt: doc.updatedAt.toISOString(),
		deletedAt: iso(doc.deletedAt)
	};
}

/** Every non-deleted task, in manual order. */
export async function listTasks(): Promise<Task[]> {
	const docs = await (await tasks()).find({ deletedAt: null }).sort({ order: 1 }).toArray();
	return docs.map(toTask);
}

export async function listDeletedTasks(): Promise<Task[]> {
	const docs = await (await tasks())
		.find({ deletedAt: { $ne: null } })
		.sort({ deletedAt: -1 })
		.toArray();
	return docs.map(toTask);
}

export async function getTask(id: string): Promise<Task | null> {
	const doc = await (await tasks()).findOne({ _id: id, deletedAt: null });
	return doc ? toTask(doc) : null;
}

/** New tasks go next to `input.position.anchorId`, or at the top of the list. */
export async function createTask(input: TaskCreate): Promise<Task> {
	const data = taskCreateSchema.parse(input);
	const col = await tasks();
	const order = await insertionOrder(data.position);
	const now = new Date();
	const doc: TaskDoc = {
		_id: newId(),
		title: data.title,
		description: data.description,
		categoryId: data.categoryId,
		done: false,
		doneAt: null,
		dueAt: data.dueAt ? new Date(data.dueAt) : null,
		dueAllDay: data.dueAllDay,
		estimateMinutes: data.estimateMinutes,
		subtasks: data.subtasks,
		order,
		createdAt: now,
		updatedAt: now,
		deletedAt: null
	};
	await col.insertOne(doc);
	return toTask(doc);
}

/**
 * The `order` for a new task. Inserting next to an anchor shifts everything from that
 * slot down by one; an unknown anchor falls back to the top.
 */
async function insertionOrder(position: TaskCreate['position']): Promise<number> {
	const col = await tasks();
	const anchor = position && (await col.findOne({ _id: position.anchorId, deletedAt: null }));
	if (position && anchor) {
		const order = position.side === 'below' ? anchor.order + 1 : anchor.order;
		await col.updateMany({ order: { $gte: order } }, { $inc: { order: 1 } });
		return order;
	}
	const [first] = await col.find({ deletedAt: null }).sort({ order: 1 }).limit(1).toArray();
	return first ? first.order - 1 : 0;
}

export async function updateTask(id: string, patch: TaskPatch): Promise<Task | null> {
	const { dueAt, done, ...rest } = patch;
	const set: Partial<TaskDoc> = { ...rest, updatedAt: new Date() };
	if (dueAt !== undefined) set.dueAt = dueAt ? new Date(dueAt) : null;
	if (done !== undefined) {
		set.done = done;
		set.doneAt = done ? new Date() : null;
	}
	const doc = await (
		await tasks()
	).findOneAndUpdate({ _id: id, deletedAt: null }, { $set: set }, { returnDocument: 'after' });
	return doc ? toTask(doc) : null;
}

/** Soft delete: the task moves to the trash and can be restored. */
export async function deleteTask(id: string): Promise<boolean> {
	const result = await (
		await tasks()
	).updateOne({ _id: id, deletedAt: null }, { $set: { deletedAt: new Date() } });
	return result.modifiedCount === 1;
}

export async function restoreTask(id: string): Promise<Task | null> {
	const doc = await (
		await tasks()
	).findOneAndUpdate(
		{ _id: id, deletedAt: { $ne: null } },
		{ $set: { deletedAt: null, updatedAt: new Date() } },
		{ returnDocument: 'after' }
	);
	return doc ? toTask(doc) : null;
}

/**
 * Applies a new manual order to the given tasks. `ids` may be a subset of the list
 * (e.g. a filtered view): those tasks swap positions among themselves and everything
 * else stays where it was.
 */
export async function reorderTasks(ids: string[]): Promise<void> {
	const col = await tasks();
	const docs = await col
		.find({ _id: { $in: ids }, deletedAt: null })
		.project<{ _id: string; order: number }>({ order: 1 })
		.toArray();
	const known = new Set(docs.map((d) => d._id));
	const slots = docs.map((d) => d.order).sort((a, b) => a - b);
	const sequence = [...new Set(ids)].filter((id) => known.has(id));
	if (sequence.length === 0) return;
	await col.bulkWrite(
		sequence.map((id, index) => ({
			updateOne: { filter: { _id: id }, update: { $set: { order: slots[index] } } }
		}))
	);
}

/** Detaches every task from a category that is being removed. */
export async function clearCategory(categoryId: string): Promise<void> {
	await (await tasks()).updateMany({ categoryId }, { $set: { categoryId: null } });
}
