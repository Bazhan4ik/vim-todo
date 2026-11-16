import { json } from '@sveltejs/kit';
import { notFound, readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { deleteTask, getTask, updateTask } from '#lib/features/tasks/tasks.repo.server.ts';
import { taskPatchSchema } from '#lib/features/tasks/types.ts';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async (event) => {
	const patch = await readJson(event.request, taskPatchSchema);

	if (!event.locals.device.trusted) {
		// Adding or removing subtasks counts against the same budgets as whole tasks.
		const current = await getTask(event.params.id);
		if (!current) notFound('Task');
		if (patch.subtasks) {
			const before = new Set(current.subtasks.map((s) => s.id));
			const after = new Set(patch.subtasks.map((s) => s.id));
			await guard(event, 'create', [...after].filter((id) => !before.has(id)).length);
			await guard(event, 'delete', [...before].filter((id) => !after.has(id)).length);
		}
		await guard(event, 'edit');
	}

	const task = await updateTask(event.params.id, patch);
	if (!task) notFound('Task');
	return json(task);
};

export const DELETE: RequestHandler = async (event) => {
	await guard(event, 'delete');
	if (!(await deleteTask(event.params.id))) notFound('Task');
	return new Response(null, { status: 204 });
};
