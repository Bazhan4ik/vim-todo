import { error, json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { createEvent, listEvents } from '#lib/features/events/events.repo.server.ts';
import { eventCreateSchema, eventRangeSchema } from '#lib/features/events/types.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const range = eventRangeSchema.safeParse({ from: url.searchParams.get('from'), to: url.searchParams.get('to') });
	if (!range.success) error(400, { message: 'Give `from` and `to` as ISO times, `to` after `from`.', code: 'invalid' });
	// `&displayed=1`: also every event to display after `from`, however far off (the List tab's events coming up).
	const displayed = url.searchParams.get('displayed') === '1';
	return json(await listEvents(new Date(range.data.from), new Date(range.data.to), { displayed }));
};

export const POST: RequestHandler = async (event) => {
	guard(event);
	const input = await readJson(event.request, eventCreateSchema);
	return json(await createEvent(input), { status: 201 });
};
