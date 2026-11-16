import { json } from '@sveltejs/kit';
import { resolveTimeZone } from '#lib/core/timezone.server.ts';
import { buildImportanceReport } from '#lib/features/importance/importance.server.ts';
import { listTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const tz = resolveTimeZone(url.searchParams.get('tz'));
	return json(await buildImportanceReport(await listTasks(), tz));
};
