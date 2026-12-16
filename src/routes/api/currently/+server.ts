import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { getEntries, setEntries } from '#lib/features/currently/currently.server.ts';
import { currentlySchema, type Currently } from '#lib/features/currently/types.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => json({ entries: await getEntries() } satisfies Currently);

export const POST: RequestHandler = async (event) => {
	guard(event);
	const { entries } = await readJson(event.request, currentlySchema);
	await setEntries(entries);
	return new Response(null, { status: 204 });
};
