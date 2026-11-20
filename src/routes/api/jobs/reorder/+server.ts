import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { reorderJobs } from '#lib/features/jobs/jobs.repo.server.ts';
import { jobReorderSchema } from '#lib/features/jobs/types.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const { ids } = await readJson(event.request, jobReorderSchema);
	await guard(event, 'edit');
	await reorderJobs(ids);
	return new Response(null, { status: 204 });
};
