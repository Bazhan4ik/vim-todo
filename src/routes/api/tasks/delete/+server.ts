import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { deleteTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import { deleteManySchema } from '#lib/features/tasks/types.ts';
import type { RequestHandler } from './$types';

// Several tasks to the trash in one request, so the device limit is checked for all of them.
export const POST: RequestHandler = async (event) => {
	const { ids } = await readJson(event.request, deleteManySchema);
	await guard(event, 'delete', ids.length);
	return json({ deleted: await deleteTasks(ids) });
};
