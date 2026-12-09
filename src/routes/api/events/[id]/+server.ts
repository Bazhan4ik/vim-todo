import { json } from '@sveltejs/kit';
import { notFound, readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { deleteEvent, updateEvent } from '#lib/features/events/events.repo.server.ts';
import { eventUpdateSchema } from '#lib/features/events/types.ts';
import type { RequestHandler } from './$types';

// A new title, or whether it is displayed (`{ title?, display? }`).
export const PATCH: RequestHandler = async (event) => {
	guard(event);
	const input = await readJson(event.request, eventUpdateSchema);
	const updated = await updateEvent(event.params.id, input);
	if (!updated) notFound('Event');
	return json(updated);
};

// Removes an event for good: used to undo creating it.
export const DELETE: RequestHandler = async (event) => {
	guard(event);
	if (!(await deleteEvent(event.params.id))) notFound('Event');
	return new Response(null, { status: 204 });
};
