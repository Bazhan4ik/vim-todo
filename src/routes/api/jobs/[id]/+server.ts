import { json } from '@sveltejs/kit';
import { notFound, readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { getJob, updateJob } from '#lib/features/jobs/jobs.repo.server.ts';
import { jobPatchSchema } from '#lib/features/jobs/types.ts';
import type { RequestHandler } from './$types';

// With the posting's full text, for the details pane.
export const GET: RequestHandler = async ({ params }) => {
	const found = await getJob(params.id);
	if (!found) notFound('Job');
	return json(found);
};

export const PATCH: RequestHandler = async (event) => {
	guard(event);
	const patch = await readJson(event.request, jobPatchSchema);
	const job = await updateJob(event.params.id, patch);
	if (!job) notFound('Job');
	return json(job);
};
