import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { restoreJobs } from '#lib/features/jobs/jobs.repo.server.ts';
import { jobIdsSchema } from '#lib/features/jobs/types.ts';
import type { RequestHandler } from './$types';

// Deleted jobs back in the list (Undo).
export const POST: RequestHandler = async (event) => {
	const { ids } = await readJson(event.request, jobIdsSchema);
	await guard(event, 'edit');
	return json(await restoreJobs(ids));
};
