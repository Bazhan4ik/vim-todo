import { notFound } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { deleteEvent } from '#lib/features/events/events.repo.server.ts';
import type { RequestHandler } from './$types';

// Removes an event for good: used to undo creating it.
export const DELETE: RequestHandler = async (event) => {
	guard(event);
	if (!(await deleteEvent(event.params.id))) notFound('Event');
	return new Response(null, { status: 204 });
};
