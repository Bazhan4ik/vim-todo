import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { discardJobs } from '#lib/features/jobs/jobs.repo.server.ts';
import { jobIdsSchema } from '#lib/features/jobs/types.ts';
import type { RequestHandler } from './$types';

// Removes jobs you added for good: used to undo adding them.
export const POST: RequestHandler = async (event) => {
	const { ids } = await readJson(event.request, jobIdsSchema);
	await guard(event, 'delete', ids.length);
	await discardJobs(ids);
	return new Response(null, { status: 204 });
};
