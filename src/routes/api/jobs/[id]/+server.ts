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
	const patch = await readJson(event.request, jobPatchSchema);

	if (!event.locals.device.trusted) {
		// Adding or removing subtasks counts against the same budgets as whole jobs.
		const found = await getJob(event.params.id);
		if (!found) notFound('Job');
		if (patch.subtasks) {
			const before = new Set(found.job.subtasks.map((s) => s.id));
			const after = new Set(patch.subtasks.map((s) => s.id));
			await guard(event, 'create', [...after].filter((id) => !before.has(id)).length);
			await guard(event, 'delete', [...before].filter((id) => !after.has(id)).length);
		}
		await guard(event, 'edit');
	}

	const job = await updateJob(event.params.id, patch);
	if (!job) notFound('Job');
	return json(job);
};
