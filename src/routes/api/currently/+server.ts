import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { getCurrent, setCurrent } from '#lib/features/currently/currently.server.ts';
import { currentlySchema, type Currently } from '#lib/features/currently/types.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => json({ current: await getCurrent() } satisfies Currently);

export const POST: RequestHandler = async (event) => {
	guard(event);
	const { current } = await readJson(event.request, currentlySchema);
	await setCurrent(current);
	return new Response(null, { status: 204 });
};
