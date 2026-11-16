import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { reorderTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import { reorderSchema } from '#lib/features/tasks/types.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const { ids } = await readJson(event.request, reorderSchema);
	await guard(event, 'edit');
	await reorderTasks(ids);
	return new Response(null, { status: 204 });
};
