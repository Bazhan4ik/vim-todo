import { listCategories } from '#lib/features/categories/categories.repo.server.ts';
import { listTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const [tasks, categories] = await Promise.all([listTasks(), listCategories()]);
	return { tasks, categories };
};
