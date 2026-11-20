// Job positions: the `jobs` collection, whose shape is agreed in docs/job-schema.md. A
// searcher (e.g. a Claude session) adds them; the app shows them in the Jobs tab and only
// writes your tracking fields (applied, outcome, tags, note, subtasks, order, deletedAt),
// plus everything of the jobs you add yourself. Shared by server and browser. Pure.
import { z } from 'zod';

export const OUTCOMES = ['interviewing', 'offer', 'rejected', 'withdrawn'] as const;
export type Outcome = (typeof OUTCOMES)[number];

export interface JobSubtask {
	id: string;
	title: string;
	done: boolean;
}

export interface Pay {
	min: number | null;
	max: number | null;
	currency: string;
	per: string;
}

export interface Contact {
	name: string;
	role: string | null;
	url: string | null;
}

/**
 * A job as the app uses it. Dates are ISO strings; days ("2027-01-15") stay text. The
 * posting's full text (`description`) is not here: it is loaded when its details open.
 */
export interface Job {
	id: string;
	// The posting, from the searcher (a job you add yourself has a title and little else).
	title: string;
	company: string;
	companyUrl: string | null;
	type: string;
	term: string | null;
	startDate: string | null;
	duration: string | null;
	locations: string[];
	workMode: string | null;
	applyUrl: string;
	postingUrl: string | null;
	postedOn: string | null;
	deadline: string | null;
	pay: Pay | null;
	summary: string;
	skills: string[];
	eligibility: string | null;
	materials: string[];
	fit: string | null;
	contacts: Contact[];
	priority: number | null;
	outreach: { approach: string | null; message: string | null } | null;
	resumeTips: string[];
	/** Whether there is a full posting text to load. */
	hasDescription: boolean;
	// Yours.
	applied: boolean;
	appliedAt: string | null;
	outcome: Outcome | null;
	tags: string[];
	note: string;
	subtasks: JobSubtask[];
	/** Your place for it in the list; null until you move something (new jobs come first). */
	order: number | null;
	// Bookkeeping.
	source: string;
	addedBy: 'searcher' | 'me';
	addedAt: string;
	checkedAt: string | null;
	closedAt: string | null;
	updatedAt: string;
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');
const textOrNull = (value: unknown) => (typeof value === 'string' && value.trim() ? value : null);
const texts = (value: unknown) =>
	Array.isArray(value) ? value.filter((v): v is string => typeof v === 'string' && v.trim() !== '') : [];
const numberOrNull = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) ? value : null);
const day = (value: unknown) => (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null);
const instant = (value: unknown) =>
	value instanceof Date ? value.toISOString() : typeof value === 'string' && value ? value : null;
const record = (value: unknown) =>
	value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;

/**
 * Reads a stored job document (minus `description`). The searcher writes these, so
 * anything missing or of the wrong type reads as its empty value instead of failing.
 */
export function readJob(doc: Record<string, unknown>): Job {
	const pay = record(doc.pay);
	const outreach = record(doc.outreach);
	return {
		id: String(doc._id),
		title: text(doc.title) || '(untitled)',
		company: text(doc.company),
		companyUrl: textOrNull(doc.companyUrl),
		type: text(doc.type) || 'other',
		term: textOrNull(doc.term),
		startDate: day(doc.startDate),
		duration: textOrNull(doc.duration),
		locations: texts(doc.locations),
		workMode: textOrNull(doc.workMode),
		applyUrl: text(doc.applyUrl),
		postingUrl: textOrNull(doc.postingUrl),
		postedOn: day(doc.postedOn),
		deadline: day(doc.deadline),
		pay:
			pay && (numberOrNull(pay.min) !== null || numberOrNull(pay.max) !== null)
				? { min: numberOrNull(pay.min), max: numberOrNull(pay.max), currency: text(pay.currency) || 'USD', per: text(pay.per) }
				: null,
		summary: text(doc.summary),
		skills: texts(doc.skills),
		eligibility: textOrNull(doc.eligibility),
		materials: texts(doc.materials),
		fit: textOrNull(doc.fit),
		contacts: (Array.isArray(doc.contacts) ? doc.contacts : []).flatMap((c) => {
			const contact = record(c);
			return contact && textOrNull(contact.name)
				? [{ name: text(contact.name), role: textOrNull(contact.role), url: textOrNull(contact.url) }]
				: [];
		}),
		priority: numberOrNull(doc.priority),
		outreach:
			outreach && (textOrNull(outreach.approach) || textOrNull(outreach.message))
				? { approach: textOrNull(outreach.approach), message: textOrNull(outreach.message) }
				: null,
		resumeTips: texts(doc.resumeTips),
		hasDescription: doc.hasDescription === true || textOrNull(doc.description) !== null,
		applied: doc.applied === true,
		appliedAt: instant(doc.appliedAt),
		outcome: OUTCOMES.includes(doc.outcome as Outcome) ? (doc.outcome as Outcome) : null,
		tags: texts(doc.tags),
		note: text(doc.note),
		subtasks: (Array.isArray(doc.subtasks) ? doc.subtasks : []).flatMap((s) => {
			const sub = record(s);
			return sub && typeof sub.id === 'string' && textOrNull(sub.title)
				? [{ id: sub.id, title: text(sub.title), done: sub.done === true }]
				: [];
		}),
		order: numberOrNull(doc.order),
		source: text(doc.source),
		addedBy: doc.addedBy === 'me' ? 'me' : 'searcher',
		addedAt: instant(doc.addedAt) ?? new Date(0).toISOString(),
		checkedAt: instant(doc.checkedAt),
		closedAt: instant(doc.closedAt),
		updatedAt: instant(doc.updatedAt) ?? new Date(0).toISOString()
	};
}

/**
 * The list's order: jobs not placed yet (new from the searcher) first, by priority (1
 * first) then newest; then the ones you placed, in your order.
 */
export function sortJobs(jobs: readonly Job[]): Job[] {
	return [...jobs].sort((a, b) => {
		if ((a.order === null) !== (b.order === null)) return a.order === null ? -1 : 1;
		if (a.order !== null && b.order !== null) return a.order - b.order;
		return (a.priority ?? Infinity) - (b.priority ?? Infinity) || b.addedAt.localeCompare(a.addedAt);
	});
}

export const MAX_JOB_SUBTASKS = 100;

const id = z.string().min(1).max(64);
const title = z.string().trim().min(1, 'Title is required.').max(200);

export const jobSubtaskSchema = z.object({ id, title: z.string().trim().min(1).max(300), done: z.boolean() });

/** What the app may change on a job. `title` only on a job you added yourself. */
export const jobPatchSchema = z
	.object({
		applied: z.boolean(),
		outcome: z.enum(OUTCOMES).nullable(),
		tags: z.array(z.string().trim().min(1).max(30)).max(20),
		note: z.string().max(10_000),
		subtasks: z.array(jobSubtaskSchema).max(MAX_JOB_SUBTASKS),
		title
	})
	.partial();

/** A job you add yourself: a title, maybe ticked and with subtasks (a subtask made into a job). */
export const jobCreateSchema = z.object({
	title,
	applied: z.boolean().default(false),
	subtasks: z.array(jobSubtaskSchema).max(MAX_JOB_SUBTASKS).default([])
});

export const jobIdsSchema = z.object({ ids: z.array(id).min(1).max(5000) });
/** All the jobs, in the order they should be. */
export const jobReorderSchema = z.object({ ids: z.array(id).max(5000) });

export type JobPatch = z.output<typeof jobPatchSchema>;
export type JobCreate = z.input<typeof jobCreateSchema>;

export function newId(): string {
	return crypto.randomUUID();
}
