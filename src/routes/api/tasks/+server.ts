import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { createTask, listTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import { taskCreateSchema } from '#lib/features/tasks/types.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => json(await listTasks());

export const POST: RequestHandler = async (event) => {
	const input = await readJson(event.request, taskCreateSchema);
	await guard(event, 'create', 1 + input.subtasks.length);
	return json(await createTask(input), { status: 201 });
};
