import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { createNote, listNotes } from '#lib/features/notes/notes.repo.server.ts';
import { noteBodySchema } from '#lib/features/notes/types.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => json(await listNotes());

export const POST: RequestHandler = async (event) => {
	guard(event);
	const input = await readJson(event.request, noteBodySchema);
	return json(await createNote(input), { status: 201 });
};
