import { error, json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { nestTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import { MAX_SUBTASKS, nestSchema } from '#lib/features/tasks/types.ts';
import type { RequestHandler } from './$types';

// The moved tasks' documents are removed, so this counts as deleting them.
export const POST: RequestHandler = async (event) => {
	const { ids, parentId } = await readJson(event.request, nestSchema);
	await guard(event, 'delete', ids.length);
	await guard(event, 'edit');
	const result = await nestTasks(ids, parentId);
	if (result === 'not_found') error(404, { message: 'Task not found.', code: 'not_found' });
	if (result === 'too_many')
		error(400, { message: `A task can have at most ${MAX_SUBTASKS} subtasks.`, code: 'invalid' });
	return json(result);
};
