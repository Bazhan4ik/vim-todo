import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { createJob, listJobs } from '#lib/features/jobs/jobs.repo.server.ts';
import { jobCreateSchema } from '#lib/features/jobs/types.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => json(await listJobs());

// A job you add yourself (the searcher writes to the database directly).
export const POST: RequestHandler = async (event) => {
	guard(event);
	const input = await readJson(event.request, jobCreateSchema);
	return json(await createJob(input), { status: 201 });
};
