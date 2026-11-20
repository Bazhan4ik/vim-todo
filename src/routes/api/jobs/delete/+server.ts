import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { deleteJobs } from '#lib/features/jobs/jobs.repo.server.ts';
import { jobIdsSchema } from '#lib/features/jobs/types.ts';
import type { RequestHandler } from './$types';

// Several jobs out of the list in one request (they stay stored, see deleteJobs).
export const POST: RequestHandler = async (event) => {
	const { ids } = await readJson(event.request, jobIdsSchema);
	await guard(event, 'delete', ids.length);
	return json({ deleted: await deleteJobs(ids) });
};
