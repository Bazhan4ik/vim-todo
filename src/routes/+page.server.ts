import { listCategories } from '#lib/features/categories/categories.repo.server.ts';
import { listTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import { FOLDS_COOKIE, readFolds } from '#lib/features/vim/folds.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies }) => {
	const [tasks, categories] = await Promise.all([listTasks(), listCategories()]);
	return { tasks, categories, folded: readFolds(cookies.get(FOLDS_COOKIE)) };
};
