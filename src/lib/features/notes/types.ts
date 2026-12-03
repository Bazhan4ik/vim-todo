// Note data shapes and validation, shared by server and browser. A note is one Markdown
// text (`body`): its title is its first line (see format.ts), nothing is stored twice.
import { z } from 'zod';

export interface Note {
	id: string;
	/** The whole note, as Markdown ("# Title\n\nSome **bold** text"). */
	body: string;
	/** ISO instants. */
	createdAt: string;
	updatedAt: string;
}

/** The longest a note can be, in characters. */
export const MAX_NOTE_LENGTH = 200_000;

/** `POST /api/notes` (a new note) and `PATCH /api/notes/[id]` (its new text). */
export const noteBodySchema = z.object({ body: z.string().max(MAX_NOTE_LENGTH) });
export type NoteBody = z.infer<typeof noteBodySchema>;

/** `POST /api/notes/delete` and `/restore`: notes to move to the trash, or out of it. */
export const noteIdsSchema = z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(500) });

/** The list's order: newest first. */
export function sortNotes(notes: readonly Note[]): Note[] {
	return [...notes].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}
