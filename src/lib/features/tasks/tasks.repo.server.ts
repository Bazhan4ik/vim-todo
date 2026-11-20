// All MongoDB access for tasks (collection `tasks`). Nothing else touches the collection.
import type { Collection } from 'mongodb';
import type { z } from 'zod';
import { collection } from '#lib/core/db.server.ts';
import { DAY } from '#lib/core/time.ts';
import { resolveTimeZone } from '#lib/core/timezone.server.ts';
import { dueFromInstant } from './due';
import { nestedSubtasks } from './outline';
import { carryProperties, readProperties } from './properties';
import { newId, taskCreateSchema, type Subtask, type Task, type TaskCreate, type TaskPatch } from './types';

/** Deleted tasks stay restorable for this long, then MongoDB purges them. */
export const TRASH_RETENTION_DAYS = 30;

interface TaskDoc {
	_id: string;
	title: string;
	/** Before the note and the time estimate were properties (see migrateNoteAndEstimate). */
	description?: string;
	estimateMinutes?: number | null;
	categoryId: string | null;
	done: boolean;
	doneAt: Date | null;
	/** Before due dates were properties (see migrateDueDates). */
	dueAt?: Date | null;
	dueAllDay?: boolean;
	subtasks: Subtask[];
	/** Older tasks have none; read with `readProperties`. */
	properties?: Record<string, unknown>;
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
			),
			// For a calendar: tasks due in a range of dates.
			col.createIndex({ 'properties.dueDate': 1 }),
			migrateDueDates(col),
			migrateNoteAndEstimate(col)
		])
	);

/**
 * Once: due dates used to be an instant (`dueAt`, with `dueAllDay` for "that day, no
 * time"). They become `properties.dueDate` / `dueTime` in the app's timezone
 * (APP_TIMEZONE). The old values are kept in `legacyDue`, so a wrong timezone can be
 * fixed later. Running it again finds nothing to do.
 */
async function migrateDueDates(col: Collection<TaskDoc>) {
	const old = await col.find({ dueAt: { $exists: true } }).toArray();
	if (old.length === 0) return;
	const tz = resolveTimeZone();
	await col.bulkWrite(
		old.map((doc) => {
			const due = doc.dueAt ? dueFromInstant(doc.dueAt.getTime(), doc.dueAllDay ?? true, tz) : null;
			return {
				updateOne: {
					filter: { _id: doc._id },
					update: {
						$set: {
							'properties.dueDate': due?.date ?? null,
							'properties.dueTime': due?.time ?? null,
							legacyDue: { dueAt: doc.dueAt ?? null, dueAllDay: doc.dueAllDay ?? true }
						},
						$unset: { dueAt: '', dueAllDay: '' }
					}
				}
			};
		})
	);
	console.info(`Moved ${old.length} task due date(s) into properties, read in timezone ${tz}.`);
}

/**
 * Once: the "first steps" note (`description`) and the time estimate (`estimateMinutes`)
 * used to be fields of their own. They become the note and estimate properties; a task
 * with both a note and first steps keeps both, in one note. Running it again finds
 * nothing to do.
 */
async function migrateNoteAndEstimate(col: Collection<TaskDoc>) {
	const old = await col.find({ $or: [{ description: { $exists: true } }, { estimateMinutes: { $exists: true } }] }).toArray();
	if (old.length === 0) return;
	await col.bulkWrite(
		old.map((doc) => {
			const note = typeof doc.properties?.note === 'string' ? doc.properties.note : '';
			const firstSteps = doc.description?.trim() ? doc.description : '';
			return {
				updateOne: {
					filter: { _id: doc._id },
					update: {
						$set: {
							'properties.note': [note, firstSteps].filter((text) => text.trim()).join('\n\n'),
							'properties.estimate': doc.properties?.estimate ?? doc.estimateMinutes ?? null
						},
						$unset: { description: '', estimateMinutes: '' }
					}
				}
			};
		})
	);
	console.info(`Moved the first steps and time estimate of ${old.length} task(s) into properties.`);
}

const iso = (date: Date | null) => (date ? date.toISOString() : null);

function toTask(doc: TaskDoc): Task {
	return {
		id: doc._id,
		title: doc.title,
		categoryId: doc.categoryId,
		done: doc.done,
		doneAt: iso(doc.doneAt),
		subtasks: doc.subtasks.map((s) => ({ ...s, properties: readProperties(s.properties, 'subtask') })),
		properties: readProperties(doc.properties, 'task'),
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
	const doc = newDoc(data, await insertionOrder(data.position), new Date());
	await (await tasks()).insertOne(doc);
	return toTask(doc);
}

function newDoc(valid: z.output<typeof taskCreateSchema>, order: number, now: Date): TaskDoc {
	return {
		_id: newId(),
		title: valid.title,
		categoryId: valid.categoryId,
		done: valid.done,
		doneAt: valid.done ? now : null,
		subtasks: valid.subtasks,
		properties: valid.properties,
		order,
		createdAt: now,
		updatedAt: now,
		deletedAt: null
	};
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
	const { done, properties, ...rest } = patch;
	const set: Partial<TaskDoc> & Record<string, unknown> = { ...rest, updatedAt: new Date() };
	// One key each, so setting one property leaves the others alone.
	for (const [key, value] of Object.entries(properties ?? {})) set[`properties.${key}`] = value;
	if (done !== undefined) {
		set.done = done;
		set.doneAt = done ? new Date() : null;
	}
	const doc = await (
		await tasks()
	).findOneAndUpdate({ _id: id, deletedAt: null }, { $set: set }, { returnDocument: 'after' });
	return doc ? toTask(doc) : null;
}

/** The non-deleted tasks among `ids`. */
export async function getTasks(ids: string[]): Promise<Task[]> {
	const docs = await (await tasks()).find({ _id: { $in: [...new Set(ids)] }, deletedAt: null }).toArray();
	return docs.map(toTask);
}

/** Removes tasks for good (not the trash), e.g. the undo of creating them. */
export async function removeTasks(ids: string[]): Promise<void> {
	if (ids.length) await (await tasks()).deleteMany({ _id: { $in: ids } });
}

/** Soft delete: the task moves to the trash and can be restored. */
export async function deleteTask(id: string): Promise<boolean> {
	const result = await (
		await tasks()
	).updateOne({ _id: id, deletedAt: null }, { $set: { deletedAt: new Date() } });
	return result.modifiedCount === 1;
}

/** Soft-deletes several tasks at once; returns how many were deleted. */
export async function deleteTasks(ids: string[]): Promise<number> {
	const result = await (
		await tasks()
	).updateMany({ _id: { $in: ids }, deletedAt: null }, { $set: { deletedAt: new Date() } });
	return result.modifiedCount;
}

/** Takes several tasks out of the trash at once. */
export async function restoreTasks(ids: string[]): Promise<Task[]> {
	const col = await tasks();
	await col.updateMany(
		{ _id: { $in: ids }, deletedAt: { $ne: null } },
		{ $set: { deletedAt: null, updatedAt: new Date() } }
	);
	return (await col.find({ _id: { $in: ids }, deletedAt: null }).toArray()).map(toTask);
}

/** Moves every task of a category to the trash (the category is being deleted); returns their ids. */
export async function deleteTasksInCategory(categoryId: string): Promise<string[]> {
	const col = await tasks();
	const ids = (await col.find({ categoryId, deletedAt: null }).project<{ _id: string }>({ _id: 1 }).toArray()).map(
		(d) => d._id
	);
	if (ids.length) await col.updateMany({ _id: { $in: ids } }, { $set: { deletedAt: new Date() } });
	return ids;
}

/** Puts tasks into a category (or none). */
export async function assignCategory(ids: string[], categoryId: string | null): Promise<void> {
	if (ids.length === 0) return;
	await (await tasks()).updateMany(
		{ _id: { $in: ids }, deletedAt: null },
		{ $set: { categoryId, updatedAt: new Date() } }
	);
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

export type NestResult =
	| { parent: Task; subtaskIds: string[] }
	| 'not_found'
	| 'too_many';

/**
 * Turns tasks `ids` into subtasks of `parentId`, in the given order. Subtasks only have
 * a title and a done state, and the task documents are removed (not trashed: nothing
 * was deleted, it moved). `subtaskIds` are the new subtasks' ids, one per moved task.
 */
export async function nestTasks(ids: string[], parentId: string): Promise<NestResult> {
	const col = await tasks();
	const parent = await col.findOne({ _id: parentId, deletedAt: null });
	const docs = await col
		.find({ _id: { $in: ids.filter((id) => id !== parentId) }, deletedAt: null })
		.toArray();
	const children = [...new Set(ids)].flatMap((id) => docs.filter((d) => d._id === id)).map(toTask);
	if (!parent || children.length === 0) return 'not_found';

	const subtaskIds = children.map(() => newId());
	const subtasks = nestedSubtasks(toTask(parent), children, subtaskIds);
	if (!subtasks) return 'too_many';
	const now = new Date();
	const updated = await col.findOneAndUpdate(
		{ _id: parentId },
		{ $set: { subtasks, updatedAt: now } },
		{ returnDocument: 'after' }
	);
	await col.deleteMany({ _id: { $in: children.map((c) => c.id) } });
	return { parent: toTask(updated!), subtaskIds };
}

/**
 * Removes subtasks `subtaskIds` from `parentId` and inserts tasks right below it, in
 * order. The tasks are `replacements` if given (Undo of a nest restores the original
 * tasks this way); otherwise one per removed subtask, keeping its title and done state,
 * in the parent's category.
 */
export async function unnestSubtasks(
	parentId: string,
	subtaskIds: string[],
	replacements?: TaskCreate[]
): Promise<{ parent: Task; created: Task[] } | null> {
	const col = await tasks();
	const parent = await col.findOne({ _id: parentId, deletedAt: null });
	if (!parent) return null;
	const wanted = new Set(subtaskIds);
	const inputs =
		replacements ??
		parent.subtasks
			.filter((s) => wanted.has(s.id))
			.map((s) => ({
				title: s.title,
				done: s.done,
				categoryId: parent.categoryId,
				// What both have (the note) moves along.
				properties: carryProperties(s.properties ?? {}, 'task')
			}));
	if (inputs.length === 0) return null;

	const now = new Date();
	await col.updateMany({ order: { $gt: parent.order } }, { $inc: { order: inputs.length } });
	const docs = inputs.map((input, i) =>
		newDoc(taskCreateSchema.parse(input), parent.order + 1 + i, now)
	);
	await col.insertMany(docs);
	const updated = await col.findOneAndUpdate(
		{ _id: parentId },
		{ $set: { subtasks: parent.subtasks.filter((s) => !wanted.has(s.id)), updatedAt: now } },
		{ returnDocument: 'after' }
	);
	return { parent: toTask(updated!), created: docs.map(toTask) };
}

/** Detaches every task from a category that is being removed. */
export async function clearCategory(categoryId: string): Promise<void> {
	await (await tasks()).updateMany({ categoryId }, { $set: { categoryId: null } });
}
