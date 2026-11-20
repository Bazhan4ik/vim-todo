import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { removeTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import { deleteManySchema } from '#lib/features/tasks/types.ts';
import type { RequestHandler } from './$types';

// Removes tasks for good, not to the trash: used to undo creating them.
export const POST: RequestHandler = async (event) => {
	const { ids } = await readJson(event.request, deleteManySchema);
	await guard(event, 'delete', ids.length);
	await removeTasks(ids);
	return new Response(null, { status: 204 });
};
