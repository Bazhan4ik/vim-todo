import { json } from '@sveltejs/kit';
import { notFound, readJson } from '#lib/core/http.server.ts';
import { deleteCategory, renameCategory } from '#lib/features/categories/categories.repo.server.ts';
import { categoryInputSchema } from '#lib/features/categories/types.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { clearCategory } from '#lib/features/tasks/tasks.repo.server.ts';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async (event) => {
	const { name } = await readJson(event.request, categoryInputSchema);
	await guard(event, 'edit');
	const category = await renameCategory(event.params.id, name);
	if (!category) notFound('Category');
	return json(category);
};

export const DELETE: RequestHandler = async (event) => {
	await guard(event, 'admin');
	if (!(await deleteCategory(event.params.id))) notFound('Category');
	await clearCategory(event.params.id);
	return new Response(null, { status: 204 });
};
