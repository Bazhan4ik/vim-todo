import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { assignCategory, reorderTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import { reorderSchema } from '#lib/features/tasks/types.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const { ids, assign } = await readJson(event.request, reorderSchema);
	await guard(event, 'edit');
	if (assign) await assignCategory(assign.taskIds, assign.categoryId);
	await reorderTasks(ids);
	return new Response(null, { status: 204 });
};
