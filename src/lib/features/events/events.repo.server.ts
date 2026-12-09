// All MongoDB access for events (collection `events`). Nothing else touches the collection.
import type { Filter } from 'mongodb';
import { collection } from '#lib/core/db.server.ts';
import { DAY } from '#lib/core/time.ts';
import { MAX_EVENT_DAYS, type CalendarEvent, type EventCreate, type EventUpdate } from './types';

/** Deleted events stay restorable (Undo) for this long, then MongoDB purges them. */
export const EVENT_TRASH_DAYS = 30;

interface EventDoc {
	_id: string;
	title: string;
	start: Date;
	end: Date;
	/** See CalendarEvent; missing (false) on events from before it. */
	display?: boolean;
	createdAt: Date;
	updatedAt: Date;
	/** Set when deleted (`dd`); null (or missing) otherwise. */
	deletedAt?: Date | null;
}

const events = () =>
	collection<EventDoc>('events', (col) =>
		Promise.all([
			col.createIndex({ start: 1 }),
			col.createIndex({ display: 1, end: 1 }),
			col.createIndex({ deletedAt: 1 }, { expireAfterSeconds: (EVENT_TRASH_DAYS * DAY) / 1000 })
		])
	);

function toEvent(doc: EventDoc): CalendarEvent {
	return {
		id: doc._id,
		title: doc.title,
		start: doc.start.toISOString(),
		end: doc.end.toISOString(),
		display: doc.display ?? false,
		createdAt: doc.createdAt.toISOString(),
		updatedAt: doc.updatedAt.toISOString()
	};
}

/**
 * The events overlapping [from, to), by start time; with `displayed`, also every event
 * to display (`display`) that ends after `from`, however far off.
 */
export async function listEvents(from: Date, to: Date, { displayed = false } = {}): Promise<CalendarEvent[]> {
	// No event is longer than MAX_EVENT_DAYS, so the index on `start` narrows it down.
	const inSpan: Filter<EventDoc> = { start: { $lt: to, $gt: new Date(from.getTime() - MAX_EVENT_DAYS * DAY) }, end: { $gt: from } };
	const filter: Filter<EventDoc> = displayed ? { $or: [inSpan, { display: true, end: { $gt: from } }] } : inSpan;
	const docs = await (await events())
		.find({ ...filter, deletedAt: null })
		.sort({ start: 1 })
		.toArray();
	return docs.map(toEvent);
}

export async function createEvent(input: EventCreate): Promise<CalendarEvent> {
	const now = new Date();
	const doc: EventDoc = {
		_id: crypto.randomUUID(),
		title: input.title,
		start: new Date(input.start),
		end: new Date(input.end),
		display: false,
		createdAt: now,
		updatedAt: now,
		deletedAt: null
	};
	await (await events()).insertOne(doc);
	return toEvent(doc);
}

/** Changes an event's title or whether it is displayed; null if there is none (or it is in the trash). */
export async function updateEvent(id: string, { title, display }: EventUpdate): Promise<CalendarEvent | null> {
	const doc = await (await events()).findOneAndUpdate(
		{ _id: id, deletedAt: null },
		{ $set: { ...(title !== undefined && { title }), ...(display !== undefined && { display }), updatedAt: new Date() } },
		{ returnDocument: 'after' }
	);
	return doc ? toEvent(doc) : null;
}

/** Removes an event for good (e.g. undoing its creation). False if there was none. */
export async function deleteEvent(id: string): Promise<boolean> {
	const { deletedCount } = await (await events()).deleteOne({ _id: id });
	return deletedCount === 1;
}

/** Moves events to the trash (restorable for EVENT_TRASH_DAYS). */
export async function trashEvents(ids: string[]): Promise<void> {
	await (await events()).updateMany({ _id: { $in: ids }, deletedAt: null }, { $set: { deletedAt: new Date() } });
}

/** Takes events out of the trash (Undo of `trashEvents`); returns them. */
export async function restoreEvents(ids: string[]): Promise<CalendarEvent[]> {
	const col = await events();
	await col.updateMany({ _id: { $in: ids } }, { $set: { deletedAt: null } });
	const docs = await col.find({ _id: { $in: ids } }).toArray();
	return docs.map(toEvent);
}
