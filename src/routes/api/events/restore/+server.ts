import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { restoreEvents } from '#lib/features/events/events.repo.server.ts';
import { eventIdsSchema } from '#lib/features/events/types.ts';
import type { RequestHandler } from './$types';

// Events out of the trash (Undo of a delete).
export const POST: RequestHandler = async (event) => {
	guard(event);
	const { ids } = await readJson(event.request, eventIdsSchema);
	return json(await restoreEvents(ids));
};
