import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { trashNotes } from '#lib/features/notes/notes.repo.server.ts';
import { noteIdsSchema } from '#lib/features/notes/types.ts';
import type { RequestHandler } from './$types';

// Several notes to the trash in one request (`dd`).
export const POST: RequestHandler = async (event) => {
	guard(event);
	const { ids } = await readJson(event.request, noteIdsSchema);
	await trashNotes(ids);
	return new Response(null, { status: 204 });
};
