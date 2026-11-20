import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { createCategory, listCategories } from '#lib/features/categories/categories.repo.server.ts';
import { categoryCreateSchema } from '#lib/features/categories/types.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { assignCategory } from '#lib/features/tasks/tasks.repo.server.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => json(await listCategories());

export const POST: RequestHandler = async (event) => {
	const { name, after, taskIds } = await readJson(event.request, categoryCreateSchema);
	await guard(event, 'create');
	if (taskIds.length) await guard(event, 'edit');
	const category = await createCategory(name, after);
	await assignCategory(taskIds, category.id);
	return json(category, { status: 201 });
};
