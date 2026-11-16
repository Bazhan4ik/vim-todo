import { json } from '@sveltejs/kit';
import { notFound } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { restoreTask } from '#lib/features/tasks/tasks.repo.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	await guard(event, 'edit');
	const task = await restoreTask(event.params.id);
	if (!task) notFound('Task');
	return json(task);
};
