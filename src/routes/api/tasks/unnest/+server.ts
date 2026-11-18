import { json } from '@sveltejs/kit';
import { notFound, readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { unnestSubtasks } from '#lib/features/tasks/tasks.repo.server.ts';
import { unnestSchema } from '#lib/features/tasks/types.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const { parentId, subtaskIds, tasks } = await readJson(event.request, unnestSchema);
	await guard(event, 'create', tasks?.length ?? subtaskIds.length);
	await guard(event, 'edit');
	const result = await unnestSubtasks(parentId, subtaskIds, tasks);
	if (!result) notFound('Subtask');
	return json(result);
};
