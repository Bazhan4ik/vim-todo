import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { trashEvents } from '#lib/features/events/events.repo.server.ts';
import { eventIdsSchema } from '#lib/features/events/types.ts';
import type { RequestHandler } from './$types';

// Several events to the trash in one request (`dd` in the day pane).
export const POST: RequestHandler = async (event) => {
	guard(event);
	const { ids } = await readJson(event.request, eventIdsSchema);
	await trashEvents(ids);
	return new Response(null, { status: 204 });
};
