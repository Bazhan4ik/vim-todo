import { json } from '@sveltejs/kit';
import { notFound, readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { deleteNote, updateNote } from '#lib/features/notes/notes.repo.server.ts';
import { noteBodySchema } from '#lib/features/notes/types.ts';
import type { RequestHandler } from './$types';

// The note's new text (`{ body }`, the whole Markdown).
export const PATCH: RequestHandler = async (event) => {
	guard(event);
	const input = await readJson(event.request, noteBodySchema);
	const note = await updateNote(event.params.id, input);
	if (!note) notFound('Note');
	return json(note);
};

// Removes a note for good: used to undo creating it.
export const DELETE: RequestHandler = async (event) => {
	guard(event);
	if (!(await deleteNote(event.params.id))) notFound('Note');
	return new Response(null, { status: 204 });
};
