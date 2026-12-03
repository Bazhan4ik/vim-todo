// All MongoDB access for notes (collection `notes`). Nothing else touches the collection.
import { collection } from '#lib/core/db.server.ts';
import { DAY } from '#lib/core/time.ts';
import { noteBodySchema, sortNotes, type Note, type NoteBody } from './types';

/** Deleted notes stay restorable (Undo) for this long, then MongoDB purges them. */
export const NOTE_TRASH_DAYS = 30;

interface NoteDoc {
	_id: string;
	/** Markdown. */
	body: string;
	createdAt: Date;
	updatedAt: Date;
	/** Set when deleted (`dd`); null (or missing) otherwise. */
	deletedAt?: Date | null;
}

const notes = () =>
	collection<NoteDoc>('notes', (col) =>
		col.createIndex({ deletedAt: 1 }, { expireAfterSeconds: (NOTE_TRASH_DAYS * DAY) / 1000 })
	);

function toNote(doc: NoteDoc): Note {
	return {
		id: doc._id,
		body: doc.body,
		createdAt: doc.createdAt.toISOString(),
		updatedAt: doc.updatedAt.toISOString()
	};
}

/** Every note not deleted, newest first. */
export async function listNotes(): Promise<Note[]> {
	const docs = await (await notes()).find({ deletedAt: null }).toArray();
	return sortNotes(docs.map(toNote));
}

export async function createNote(input: NoteBody): Promise<Note> {
	const { body } = noteBodySchema.parse(input);
	const now = new Date();
	const doc: NoteDoc = { _id: crypto.randomUUID(), body, createdAt: now, updatedAt: now, deletedAt: null };
	await (await notes()).insertOne(doc);
	return toNote(doc);
}

/** Replaces a note's text; null if there is no such note (or it is in the trash). */
export async function updateNote(id: string, input: NoteBody): Promise<Note | null> {
	const { body } = noteBodySchema.parse(input);
	const doc = await (await notes()).findOneAndUpdate(
		{ _id: id, deletedAt: null },
		{ $set: { body, updatedAt: new Date() } },
		{ returnDocument: 'after' }
	);
	return doc ? toNote(doc) : null;
}

/** Removes a note for good (e.g. undoing its creation). False if there was none. */
export async function deleteNote(id: string): Promise<boolean> {
	const { deletedCount } = await (await notes()).deleteOne({ _id: id });
	return deletedCount === 1;
}

/** Moves notes to the trash (restorable for NOTE_TRASH_DAYS). */
export async function trashNotes(ids: string[]): Promise<void> {
	await (await notes()).updateMany({ _id: { $in: ids }, deletedAt: null }, { $set: { deletedAt: new Date() } });
}

/** Takes notes out of the trash (Undo of `trashNotes`); returns them. */
export async function restoreNotes(ids: string[]): Promise<Note[]> {
	const col = await notes();
	await col.updateMany({ _id: { $in: ids } }, { $set: { deletedAt: null } });
	const docs = await col.find({ _id: { $in: ids }, deletedAt: null }).toArray();
	return docs.map(toNote);
}
