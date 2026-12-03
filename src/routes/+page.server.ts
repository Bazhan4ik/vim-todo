import { listCategories } from '#lib/features/categories/categories.repo.server.ts';
import { getCurrent } from '#lib/features/currently/currently.server.ts';
import { listJobs } from '#lib/features/jobs/jobs.repo.server.ts';
import { listNotes } from '#lib/features/notes/notes.repo.server.ts';
import { listTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import { FOLDS_COOKIE, readFolds } from '#lib/features/vim/folds.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ cookies }) => {
	const [tasks, categories, jobs, notes, currently] = await Promise.all([
		listTasks(),
		listCategories(),
		listJobs(),
		listNotes(),
		getCurrent()
	]);
	return { tasks, categories, jobs, notes, currently, folded: readFolds(cookies.get(FOLDS_COOKIE)) };
};
