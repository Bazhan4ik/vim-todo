import { json } from '@sveltejs/kit';
import { notFound, readJson } from '#lib/core/http.server.ts';
import { deleteCategory, renameCategory } from '#lib/features/categories/categories.repo.server.ts';
import { categoryInputSchema } from '#lib/features/categories/types.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import { clearCategory, deleteTasksInCategory } from '#lib/features/tasks/tasks.repo.server.ts';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async (event) => {
	const { name } = await readJson(event.request, categoryInputSchema);
	await guard(event, 'edit');
	const category = await renameCategory(event.params.id, name);
	if (!category) notFound('Category');
	return json(category);
};

// `?tasks=delete` also moves the category's tasks to the trash (deleting a title in the
// list); otherwise they stay, without a category (settings page).
export const DELETE: RequestHandler = async (event) => {
	await guard(event, 'admin');
	const category = await deleteCategory(event.params.id);
	if (!category) notFound('Category');
	const withTasks = event.url.searchParams.get('tasks') === 'delete';
	const taskIds = withTasks ? await deleteTasksInCategory(category.id) : [];
	if (!withTasks) await clearCategory(category.id);
	return json({ category, taskIds });
};
