// What the vim commands do on the Jobs tab: the glue between the vim feature (which only
// knows line ids) and the jobs feature (the line rules in jobs/view.ts), like
// list-commands.ts is for tasks. Used by +page.svelte.
import { confirm } from '#lib/core/confirm.svelte.ts';
import { notify } from '#lib/core/notify.svelte.ts';
import { remember } from '#lib/core/undo.svelte.ts';
import type { JobsStore } from '#lib/features/jobs/jobs.store.svelte.ts';
import { MAX_JOB_SUBTASKS } from '#lib/features/jobs/types.ts';
import {
	deletePlan,
	indentPlan,
	jobCountLabel,
	movedOrder,
	movedSubtasks,
	pastePlan,
	registerFrom,
	subtaskGroups,
	togglePlan,
	type JobView
} from '#lib/features/jobs/view.ts';
import type { ActionCommand } from '#lib/features/vim/keymap.ts';
import type { LinesAction, VimOptions } from '#lib/features/vim/vim.store.svelte.ts';

interface Context {
	jobs: JobsStore;
	/** What is on screen (yanked lines hidden). */
	view: () => JobView;
	/** Everything, including yanked lines. */
	fullView: () => JobView;
}

export function jobActions({ jobs, view }: Context): Record<ActionCommand, LinesAction> {
	return {
		// >>: jobs you added go into the job above, as subtasks. A found posting stays a job.
		indent: (ids) => {
			const plan = indentPlan(view(), ids);
			if (!plan) return;
			if (plan.jobIds.some((id) => jobs.get(id)?.addedBy !== 'me')) {
				notify('Only jobs you added yourself can become subtasks; a found posting stays a job.');
				return;
			}
			return jobs.nest(plan.jobIds, plan.parentId);
		},
		// <<: subtasks become jobs of your own, below their job.
		outdent: async (ids) => {
			let first: string | null = null;
			for (const { jobId, subtaskIds } of subtaskGroups(view().lines, ids)) {
				const created = await jobs.unnest(jobId, subtaskIds);
				first ??= created;
			}
			return first;
		},
		// dd: a job leaves the list (the searcher won't add it again); a subtask is deleted.
		delete: async (ids) => {
			const plan = deletePlan(view().lines, ids);
			const subtaskCount = plan.subtasks.reduce((n, g) => n + g.subtaskIds.length, 0);
			if (plan.jobIds.length === 0 && subtaskCount === 0) return;
			const single = plan.jobIds.length === 1 && subtaskCount === 0 ? jobs.get(plan.jobIds[0]) : null;
			const what = single ? `“${single.company ? `${single.company}: ` : ''}${single.title}”` : jobCountLabel(plan.jobIds.length, subtaskCount);
			const ok = await confirm({
				title: `Delete ${what}?`,
				message: plan.jobIds.length ? 'The searcher won’t add a deleted job again. Undo (u) brings it back.' : undefined,
				confirmLabel: 'Delete',
				danger: true
			});
			if (ok) await jobs.removeMany(plan);
		},
		// Enter: tick or untick each job (applied) and subtask (done).
		toggle: (ids) => jobs.setApplied(togglePlan(view(), ids))
	};
}

/** `p`: jobs go below the cursor's job, subtasks below the cursor's line (into its job). */
export function jobPaste({ jobs, view, fullView }: Context): NonNullable<VimOptions['paste']> {
	return async (registerIds, cursorId) => {
		const held = registerFrom(fullView().lines, registerIds);
		const plan = held && pastePlan(view(), held, cursorId);
		if (!held || !plan) return false;
		if (held.kind === 'jobs' && plan.kind === 'jobs') {
			const before = jobs.order();
			await jobs.reorder(movedOrder(before, held.jobIds, plan.afterJobId));
			remember(`moved ${jobCountLabel(held.jobIds.length, 0)}`, () => jobs.reorder(before));
			return held.jobIds[0];
		}
		if (held.kind === 'subtasks' && plan.kind === 'subtasks') {
			const changes = movedSubtasks(jobs.jobs, held.items, plan.jobId, plan.afterSubtaskId, MAX_JOB_SUBTASKS);
			if (!changes) {
				notify(`A job can have at most ${MAX_JOB_SUBTASKS} subtasks.`);
				return false;
			}
			const before = new Map([...changes.keys()].map((id) => [id, jobs.get(id)!.subtasks]));
			await jobs.replaceSubtasks(changes);
			remember(`moved ${jobCountLabel(0, held.items.length)}`, () => jobs.replaceSubtasks(before));
			return held.items[0].subtaskId;
		}
		return false;
	};
}
