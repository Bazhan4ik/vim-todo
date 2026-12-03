import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { restoreNotes } from '#lib/features/notes/notes.repo.server.ts';
import { noteIdsSchema } from '#lib/features/notes/types.ts';
import type { RequestHandler } from './$types';

// Deleted notes back in the list (Undo).
export const POST: RequestHandler = async (event) => {
	guard(event);
	const { ids } = await readJson(event.request, noteIdsSchema);
	return json(await restoreNotes(ids));
};
