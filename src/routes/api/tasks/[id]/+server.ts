import { json } from '@sveltejs/kit';
import { notFound, readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { deleteTask, updateTask } from '#lib/features/tasks/tasks.repo.server.ts';
import { taskPatchSchema } from '#lib/features/tasks/types.ts';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async (event) => {
	guard(event);
	const patch = await readJson(event.request, taskPatchSchema);
	const task = await updateTask(event.params.id, patch);
	if (!task) notFound('Task');
	return json(task);
};

export const DELETE: RequestHandler = async (event) => {
	guard(event);
	if (!(await deleteTask(event.params.id))) notFound('Task');
	return new Response(null, { status: 204 });
};
