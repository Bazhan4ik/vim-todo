// The Jobs tab as lines, like the task list: each job is a line, followed by its subtasks
// (unless folded). And what the vim commands do to those lines: tick, delete, nest a job
// you added into the job above (`>>`), make subtasks jobs again (`<<`), and where yanked
// lines go (`p`). Pure.
import { sortJobs, type Job, type JobSubtask } from './types';

export interface JobLine {
	/** The job id on a job line, the subtask id on a subtask line. */
	id: string;
	kind: 'job' | 'subtask';
	jobId: string;
	subtaskId: string | null;
}

export interface JobView {
	/** The jobs on screen, in list order (each with all its subtasks, folded or not). */
	jobs: Job[];
	/** The lines on screen: what is folded away is left out. */
	lines: JobLine[];
	/** Jobs with subtasks, which can fold. */
	foldable: ReadonlySet<string>;
	/** The folded ones among them. */
	folded: ReadonlySet<string>;
}

/** The jobs in list order; anything in `hidden` (yanked) is left out, as are subtasks of jobs in `folded`. */
export function buildJobView(
	jobs: readonly Job[],
	hidden: ReadonlySet<string> = new Set(),
	folded: ReadonlySet<string> = new Set()
): JobView {
	const shown = sortJobs(jobs).filter((job) => !hidden.has(job.id));
	const subtasksOf = (job: Job) => job.subtasks.filter((s) => !hidden.has(s.id));
	const foldable = new Set(shown.filter((job) => subtasksOf(job).length).map((job) => job.id));
	const shut = new Set([...folded].filter((id) => foldable.has(id)));
	const lines = shown.flatMap((job): JobLine[] => [
		{ id: job.id, kind: 'job', jobId: job.id, subtaskId: null },
		...(shut.has(job.id) ? [] : subtasksOf(job)).map((sub) => ({
			id: sub.id,
			kind: 'subtask' as const,
			jobId: job.id,
			subtaskId: sub.id
		}))
	]);
	return { jobs: shown, lines, foldable, folded: shut };
}

/**
 * What a search (`/`) looks at on each line of `view`: a job's company and title (its line
 * shows "Company: Title") and your tags, a subtask's title. Never the posting's details
 * (where, pay, ...), your note or the description.
 */
export function jobLineTexts(view: JobView): Map<string, string[]> {
	const jobs = new Map(view.jobs.map((job) => [job.id, job]));
	return new Map(
		view.lines.map((line): [string, string[]] => {
			const job = jobs.get(line.jobId)!;
			if (line.kind === 'job') return [line.id, [...(job.company ? [job.company] : []), job.title, ...job.tags]];
			return [line.id, [job.subtasks.find((s) => s.id === line.subtaskId)?.title ?? '']];
		})
	);
}

/** Subtasks grouped by their job, in list order. */
export interface SubtaskGroup {
	jobId: string;
	subtaskIds: string[];
}

/** The subtask lines among `ids`, grouped by job. */
export function subtaskGroups(lines: readonly JobLine[], ids: readonly string[]): SubtaskGroup[] {
	const selected = new Set(ids);
	const groups = new Map<string, string[]>();
	for (const line of lines) {
		if (line.kind !== 'subtask' || !selected.has(line.id)) continue;
		groups.set(line.jobId, [...(groups.get(line.jobId) ?? []), line.subtaskId!]);
	}
	return [...groups].map(([jobId, subtaskIds]) => ({ jobId, subtaskIds }));
}

function jobIdsIn(lines: readonly JobLine[], ids: readonly string[]): string[] {
	const selected = new Set(ids);
	return lines.filter((l) => l.kind === 'job' && selected.has(l.id)).map((l) => l.id);
}

/** Enter: the jobs to tick as applied (or not) and the subtasks to tick, all the same way. */
export interface TogglePlan {
	jobIds: string[];
	subtasks: SubtaskGroup[];
	/** Ticked unless every one of them already is. */
	done: boolean;
}

export function togglePlan(view: JobView, ids: readonly string[]): TogglePlan {
	const jobIds = jobIdsIn(view.lines, ids);
	const subtasks = subtaskGroups(view.lines, ids);
	const job = (id: string) => view.jobs.find((j) => j.id === id)!;
	const states = [
		...jobIds.map((id) => job(id).applied),
		...subtasks.flatMap(({ jobId, subtaskIds }) =>
			subtaskIds.map((id) => job(jobId).subtasks.find((s) => s.id === id)!.done)
		)
	];
	return { jobIds, subtasks, done: !states.every(Boolean) };
}

/** dd: whole jobs (their subtasks go with them), and subtasks of other jobs. */
export interface JobDeletePlan {
	jobIds: string[];
	subtasks: SubtaskGroup[];
}

export function deletePlan(lines: readonly JobLine[], ids: readonly string[]): JobDeletePlan {
	const jobIds = jobIdsIn(lines, ids);
	const gone = new Set(jobIds);
	return { jobIds, subtasks: subtaskGroups(lines, ids).filter((g) => !gone.has(g.jobId)) };
}

/** `>>`: the jobs among `ids` go into the job of the line above the first of them; null if there is none. */
export function indentPlan(view: JobView, ids: readonly string[]): { jobIds: string[]; parentId: string } | null {
	const jobIds = jobIdsIn(view.lines, ids);
	if (jobIds.length === 0) return null;
	const index = view.lines.findIndex((l) => l.id === jobIds[0]);
	const parentId = index > 0 ? view.lines[index - 1].jobId : null;
	return parentId && !jobIds.includes(parentId) ? { jobIds, parentId } : null;
}

/**
 * The subtasks `parent` has once `children` move into it: its own, then each child as a
 * subtask (same id, ticked if applied) followed by the child's subtasks. Null if too many.
 */
export function nestedSubtasks(parent: Job, children: readonly Job[], max: number): JobSubtask[] | null {
	const subtasks = [
		...parent.subtasks,
		...children.flatMap((child) => [{ id: child.id, title: child.title, done: child.applied }, ...child.subtasks])
	];
	return subtasks.length > max ? null : subtasks;
}

/** What `y` holds until `p`: whole jobs (with their subtasks) if any were yanked, else subtasks. */
export type JobRegister =
	| { kind: 'jobs'; jobIds: string[] }
	| { kind: 'subtasks'; items: { jobId: string; subtaskId: string }[] };

export function registerFrom(lines: readonly JobLine[], ids: readonly string[]): JobRegister | null {
	const jobIds = jobIdsIn(lines, ids);
	if (jobIds.length) return { kind: 'jobs', jobIds };
	const items = subtaskGroups(lines, ids).flatMap(({ jobId, subtaskIds }) => subtaskIds.map((subtaskId) => ({ jobId, subtaskId })));
	return items.length ? { kind: 'subtasks', items } : null;
}

/** The lines out of view while `register` waits to be pasted. */
export function registerLines(lines: readonly JobLine[], register: JobRegister): Set<string> {
	if (register.kind === 'subtasks') return new Set(register.items.map((i) => i.subtaskId));
	const jobs = new Set(register.jobIds);
	return new Set(lines.filter((l) => jobs.has(l.jobId)).map((l) => l.id));
}

/**
 * Where `p` puts the register, from the cursor's line: jobs below the cursor's job (at
 * the top without a cursor); subtasks below the cursor's subtask, or first in the
 * cursor's job. `markerId`: the line the blue marker goes under. Null if they can't go.
 */
export type JobPastePlan =
	| { kind: 'jobs'; afterJobId: string | null; markerId: string | null }
	| { kind: 'subtasks'; jobId: string; afterSubtaskId: string | null; markerId: string };

export function pastePlan(view: JobView, register: JobRegister, cursorId: string | null): JobPastePlan | null {
	const line = view.lines.find((l) => l.id === cursorId) ?? null;
	if (register.kind === 'jobs') return { kind: 'jobs', afterJobId: line?.jobId ?? null, markerId: line?.jobId ?? null };
	if (!line) return null;
	return { kind: 'subtasks', jobId: line.jobId, afterSubtaskId: line.subtaskId, markerId: line.id };
}

/** The job ids in order after moving `moved` right after `afterId` (null = to the top). */
export function movedOrder(order: readonly string[], moved: readonly string[], afterId: string | null): string[] {
	const set = new Set(moved);
	const rest = order.filter((id) => !set.has(id));
	const at = afterId === null ? 0 : rest.indexOf(afterId) + 1;
	return [...rest.slice(0, at), ...moved.filter((id) => order.includes(id)), ...rest.slice(at)];
}

/**
 * The subtask lists that change when `items` move into job `jobId`, after
 * `afterSubtaskId` (null = first). Null if that job would have too many.
 */
export function movedSubtasks(
	jobs: readonly Job[],
	items: readonly { jobId: string; subtaskId: string }[],
	jobId: string,
	afterSubtaskId: string | null,
	max: number
): Map<string, JobSubtask[]> | null {
	const moving = new Set(items.map((i) => i.subtaskId));
	const taken = items.flatMap(({ jobId: from, subtaskId }) => jobs.find((j) => j.id === from)?.subtasks.find((s) => s.id === subtaskId) ?? []);
	const changes = new Map<string, JobSubtask[]>();
	for (const from of new Set(items.map((i) => i.jobId))) {
		const job = jobs.find((j) => j.id === from);
		if (job) changes.set(from, job.subtasks.filter((s) => !moving.has(s.id)));
	}
	const target = changes.get(jobId) ?? jobs.find((j) => j.id === jobId)?.subtasks;
	if (!target) return null;
	const at = afterSubtaskId === null ? 0 : target.findIndex((s) => s.id === afterSubtaskId) + 1;
	const next = [...target.slice(0, at), ...taken, ...target.slice(at)];
	if (next.length > max) return null;
	changes.set(jobId, next);
	return changes;
}

/** "2 jobs and 1 subtask". */
export function jobCountLabel(jobs: number, subtasks: number): string {
	const part = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
	if (jobs && subtasks) return `${part(jobs, 'job')} and ${part(subtasks, 'subtask')}`;
	return jobs ? part(jobs, 'job') : part(subtasks, 'subtask');
}

/**
 * Puts removed subtasks back (Undo): `before` was the list when they went, `current` is
 * the list now. Keeps the original order, plus anything added since.
 */
export function restoredSubtasks(
	before: readonly JobSubtask[],
	current: readonly JobSubtask[],
	restoredIds: ReadonlySet<string>
): JobSubtask[] {
	const now = new Map(current.map((s) => [s.id, s]));
	const kept = before.flatMap((s) => (restoredIds.has(s.id) ? [s] : (now.get(s.id) ?? [])));
	const known = new Set(before.map((s) => s.id));
	return [...kept, ...current.filter((s) => !known.has(s.id))];
}
