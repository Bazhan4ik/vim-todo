import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { restoreTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import { restoreManySchema } from '#lib/features/tasks/types.ts';
import type { RequestHandler } from './$types';

// Several tasks out of the trash in one request (Undo of a bulk delete).
export const POST: RequestHandler = async (event) => {
	const { ids } = await readJson(event.request, restoreManySchema);
	await guard(event, 'edit');
	return json(await restoreTasks(ids));
};
