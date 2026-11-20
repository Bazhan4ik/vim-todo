import { listCategories } from '#lib/features/categories/categories.repo.server.ts';
import { listJobs } from '#lib/features/jobs/jobs.repo.server.ts';
import { listTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import { FOLDS_COOKIE, readFolds } from '#lib/features/vim/folds.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies }) => {
	const [tasks, categories, jobs] = await Promise.all([listTasks(), listCategories(), listJobs()]);
	return { tasks, categories, jobs, folded: readFolds(cookies.get(FOLDS_COOKIE)) };
};
