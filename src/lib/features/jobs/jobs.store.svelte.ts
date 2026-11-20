// Browser-side job state, like the tasks store: updates are optimistic (the list changes
// at once, then the server is called; on failure the list is reloaded and the error
// shown).
//
// Methods that are user commands (create, rename, renameSubtask, setField, setApplied,
// removeMany, nest, unnest) record how to reverse themselves with `remember` (see
// core/undo). Their reverses only use the plain methods (update, reorder, discard,
// restoreMany, ...), which record nothing.
import { api } from '#lib/core/api.ts';
import { notify, notifyError } from '#lib/core/notify.svelte.ts';
import { notifyUndoable, remember } from '#lib/core/undo.svelte.ts';
import { OUTCOME_LABELS } from './format';
import { MAX_JOB_SUBTASKS, sortJobs, type Job, type JobCreate, type JobPatch, type JobSubtask } from './types';
import {
	jobCountLabel,
	movedOrder,
	nestedSubtasks,
	restoredSubtasks,
	type JobDeletePlan,
	type TogglePlan
} from './view';

/** The fields you edit in a job's details. */
export type JobField = 'tags' | 'note' | 'outcome';
const EMPTY: { [K in JobField]: Job[K] } = { tags: [], note: '', outcome: null };
const FIELD_NAMES: Record<JobField, string> = { tags: 'tags', note: 'note', outcome: 'outcome' };

export class JobsStore {
	jobs = $state<Job[]>([]);
	/** The postings' full texts, by job id, once loaded (null: the posting has none). */
	descriptions = $state<Record<string, string | null>>({});
	#loading = new Set<string>();

	constructor(initial: Job[]) {
		this.jobs = initial;
	}

	get(id: string): Job | undefined {
		return this.jobs.find((j) => j.id === id);
	}

	/** The job ids top to bottom. */
	order(): string[] {
		return sortJobs(this.jobs).map((j) => j.id);
	}

	async reload() {
		this.jobs = await api.get<Job[]>('/api/jobs');
	}

	/** Loads the posting's full text of job `id` (once). */
	async loadDescription(id: string) {
		if (id in this.descriptions || this.#loading.has(id)) return;
		this.#loading.add(id);
		try {
			const { description } = await api.get<{ description: string | null }>(`/api/jobs/${id}`);
			this.descriptions[id] = description;
		} catch (err) {
			notifyError(err);
		} finally {
			this.#loading.delete(id);
		}
	}

	// Plain methods: they record nothing.

	async update(id: string, patch: JobPatch) {
		const index = this.jobs.findIndex((j) => j.id === id);
		if (index === -1) return;
		this.jobs[index] = { ...this.jobs[index], ...patch };
		try {
			const saved = await api.patch<Job>(`/api/jobs/${id}`, patch);
			const current = this.jobs.findIndex((j) => j.id === id);
			// Only the server's own fields, so edits made while saving are not overwritten.
			if (current !== -1) this.jobs[current] = { ...this.jobs[current], appliedAt: saved.appliedAt, updatedAt: saved.updatedAt };
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
		}
	}

	/** Puts the jobs in this order (`ids`: all of them, top to bottom). */
	async reorder(ids: string[]) {
		const place = new Map(ids.map((id, i) => [id, i]));
		this.jobs = this.jobs.map((j) => (place.has(j.id) ? { ...j, order: place.get(j.id)! } : j));
		try {
			await api.post('/api/jobs/reorder', { ids });
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
		}
	}

	/** Sets the subtask lists of several jobs at once (e.g. subtasks moved between them). */
	async replaceSubtasks(changes: Map<string, JobSubtask[]>) {
		await Promise.all([...changes].map(([id, subtasks]) => this.update(id, { subtasks })));
	}

	/** Removes jobs you added for good (the undo of adding them). */
	async discard(ids: string[]) {
		if (ids.length === 0) return;
		const gone = new Set(ids);
		this.jobs = this.jobs.filter((j) => !gone.has(j.id));
		try {
			await api.post('/api/jobs/discard', { ids });
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
		}
	}

	/** Brings deleted jobs back. */
	async restoreMany(ids: string[]) {
		if (ids.length === 0) return;
		try {
			const restored = await api.post<Job[]>('/api/jobs/restore', { ids });
			const back = new Set(restored.map((j) => j.id));
			this.jobs = [...this.jobs.filter((j) => !back.has(j.id)), ...restored];
		} catch (err) {
			notifyError(err);
		}
	}

	async #add(input: JobCreate): Promise<Job | null> {
		try {
			const job = await api.post<Job>('/api/jobs', input);
			this.jobs = [...this.jobs, job];
			return job;
		} catch (err) {
			notifyError(err);
			return null;
		}
	}

	async #delete(ids: string[]): Promise<boolean> {
		const gone = new Set(ids);
		this.jobs = this.jobs.filter((j) => !gone.has(j.id));
		try {
			await api.post('/api/jobs/delete', { ids });
			return true;
		} catch (err) {
			notifyError(err);
			await this.reload().catch(() => {});
			return false;
		}
	}

	// User commands: each records its undo.

	/** A job you add yourself, next to job `near.anchorId` (top of the list without one). Returns its id. */
	async create(title: string, near: { anchorId: string; side: 'above' | 'below' } | null): Promise<string | null> {
		const before = this.order();
		const job = await this.#add({ title });
		if (!job) return null;
		const anchor = near && before.includes(near.anchorId) ? before.indexOf(near.anchorId) : -1;
		const at = anchor === -1 ? 0 : near!.side === 'below' ? anchor + 1 : anchor;
		await this.reorder([...before.slice(0, at), job.id, ...before.slice(at)]);
		remember(`added “${truncate(job.title)}”`, async () => {
			await this.discard([job.id]);
			await this.reorder(before);
		});
		return job.id;
	}

	/** Renames a job you added (a found posting keeps its title). */
	async rename(id: string, title: string) {
		const job = this.get(id);
		if (!job || job.title === title) return;
		if (job.addedBy !== 'me') return notify('A job the searcher found keeps the title of its posting.');
		await this.update(id, { title });
		remember(`renamed “${truncate(job.title)}”`, () => this.update(id, { title: job.title }));
	}

	async renameSubtask(jobId: string, subtaskId: string, title: string) {
		const job = this.get(jobId);
		const sub = job?.subtasks.find((s) => s.id === subtaskId);
		if (!job || !sub || sub.title === title) return;
		const before = job.subtasks;
		await this.update(jobId, { subtasks: before.map((s) => (s.id === subtaskId ? { ...s, title } : s)) });
		remember(`renamed “${truncate(sub.title)}”`, () => {
			const current = this.get(jobId);
			if (current) return this.update(jobId, { subtasks: current.subtasks.map((s) => (s.id === subtaskId ? { ...s, title: sub.title } : s)) });
		});
	}

	/** Sets your tags, note or outcome of a job. */
	async setField<K extends JobField>(id: string, key: K, value: Job[K]) {
		const job = this.get(id);
		if (!job || JSON.stringify(job[key]) === JSON.stringify(value)) return;
		const before = job[key];
		await this.update(id, { [key]: value });
		const what = key === 'outcome' && value ? `marked “${truncate(job.title)}” ${OUTCOME_LABELS[value as Job['outcome'] & string]}` : `changed the ${FIELD_NAMES[key]} of “${truncate(job.title)}”`;
		remember(what, () => this.update(id, { [key]: before }));
	}

	/** `dd` in the details: empties one of your fields. */
	clearField(id: string, key: string) {
		if (key in EMPTY) return this.setField(id, key as JobField, structuredClone(EMPTY[key as JobField]));
	}

	/** Ticks jobs as applied and subtasks as done (or unticks them), each on its own. */
	async setApplied({ jobIds, subtasks, done }: TogglePlan) {
		const jobsBefore = jobIds.flatMap((id) => (this.get(id) ? [[id, this.get(id)!.applied] as const] : []));
		const subtasksBefore = subtasks.flatMap(({ jobId }) => (this.get(jobId) ? [[jobId, this.get(jobId)!.subtasks] as const] : []));
		const ids = new Set(subtasks.flatMap((g) => g.subtaskIds));
		await Promise.all([
			...jobIds.map((id) => this.update(id, { applied: done })),
			...subtasksBefore.map(([jobId, list]) =>
				this.update(jobId, { subtasks: list.map((s) => (ids.has(s.id) ? { ...s, done } : s)) })
			)
		]);
		const count = jobsBefore.length + ids.size;
		remember(`${done ? 'ticked' : 'unticked'} ${count === 1 ? '1 line' : `${count} lines`}`, () =>
			Promise.all([
				...jobsBefore.map(([id, applied]) => this.update(id, { applied })),
				...subtasksBefore.map(([jobId, list]) => {
					const current = this.get(jobId);
					const was = new Map(list.map((s) => [s.id, s.done]));
					return current && this.update(jobId, { subtasks: current.subtasks.map((s) => (was.has(s.id) ? { ...s, done: was.get(s.id)! } : s)) });
				})
			])
		);
	}

	/** Deletes whole jobs and single subtasks in one go, with one toast and one Undo. */
	async removeMany({ jobIds, subtasks }: JobDeletePlan) {
		const removed = jobIds.flatMap((id) => this.get(id) ?? []);
		const edits = subtasks.flatMap(({ jobId, subtaskIds }) => {
			const job = this.get(jobId);
			return job ? [{ jobId, before: job.subtasks, ids: new Set(subtaskIds) }] : [];
		});
		if (removed.length === 0 && edits.length === 0) return;
		if (removed.length && !(await this.#delete(removed.map((j) => j.id)))) return;
		await Promise.all(edits.map(({ jobId, before, ids }) => this.update(jobId, { subtasks: before.filter((s) => !ids.has(s.id)) })));

		const subtaskCount = edits.reduce((n, e) => n + e.ids.size, 0);
		const what = removed.length === 1 && subtaskCount === 0 ? `“${truncate(removed[0].title)}”` : jobCountLabel(removed.length, subtaskCount);
		notifyUndoable(`Deleted ${what}.`, `deleted ${what}`, async () => {
			await this.restoreMany(removed.map((j) => j.id));
			for (const { jobId, before, ids } of edits) {
				const current = this.get(jobId);
				if (current) await this.update(jobId, { subtasks: restoredSubtasks(before, current.subtasks, ids) });
			}
		});
	}

	/**
	 * `>>`: jobs you added become subtasks of job `parentId` (same ids, their own subtasks
	 * following them). Returns the first one's id, where the cursor goes.
	 */
	async nest(jobIds: string[], parentId: string): Promise<string | null> {
		const parent = this.get(parentId);
		const children = jobIds.flatMap((id) => this.get(id) ?? []);
		if (!parent || children.length === 0) return null;
		const subtasks = nestedSubtasks(parent, children, MAX_JOB_SUBTASKS);
		if (!subtasks) {
			notify(`A job can have at most ${MAX_JOB_SUBTASKS} subtasks.`);
			return null;
		}
		const before = parent.subtasks;
		const added = new Set(subtasks.slice(before.length).map((s) => s.id));
		await this.update(parentId, { subtasks });
		if (!(await this.#delete(children.map((j) => j.id)))) return null;
		const what = children.length === 1 ? `“${truncate(children[0].title)}”` : jobCountLabel(children.length, 0);
		notifyUndoable(`Moved ${what} into “${truncate(parent.title)}”.`, `moved ${what} into “${truncate(parent.title)}”`, async () => {
			await this.restoreMany(children.map((j) => j.id));
			const current = this.get(parentId);
			if (current) await this.update(parentId, { subtasks: current.subtasks.filter((s) => !added.has(s.id)) });
		});
		return children[0].id;
	}

	/** `<<`: subtasks of job `jobId` become jobs of your own right below it. Returns the first one's id. */
	async unnest(jobId: string, subtaskIds: string[]): Promise<string | null> {
		const job = this.get(jobId);
		if (!job) return null;
		const ids = new Set(subtaskIds);
		const moving = job.subtasks.filter((s) => ids.has(s.id));
		if (moving.length === 0) return null;
		const orderBefore = this.order();
		const subtasksBefore = job.subtasks;
		await this.update(jobId, { subtasks: subtasksBefore.filter((s) => !ids.has(s.id)) });
		const created: Job[] = [];
		for (const sub of moving) {
			const made = await this.#add({ title: sub.title, applied: sub.done });
			if (made) created.push(made);
		}
		await this.reorder(movedOrder(this.order(), created.map((j) => j.id), jobId));
		remember(`made ${jobCountLabel(0, moving.length)} into jobs`, async () => {
			await this.discard(created.map((j) => j.id));
			const current = this.get(jobId);
			if (current) await this.update(jobId, { subtasks: restoredSubtasks(subtasksBefore, current.subtasks, ids) });
			await this.reorder(orderBefore);
		});
		return created[0]?.id ?? null;
	}
}

function truncate(text: string, max = 40): string {
	return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
