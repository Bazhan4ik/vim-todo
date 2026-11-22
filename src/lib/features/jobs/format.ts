// How a job reads on screen: the short facts on its line, and the lines of its details
// pane (yours to edit first, then the posting, read-only). Pure.
import { formatDay, zonedToUtc } from '#lib/core/time.ts';
import { OUTCOMES, type Job, type Outcome, type Pay } from './types';

export const OUTCOME_LABELS: Record<Outcome, string> = {
	interviewing: 'Interviewing',
	offer: 'Offer',
	rejected: 'Rejected',
	withdrawn: 'Withdrawn'
};

/** Typed outcome: any start of one ("int", "o"); empty for none. null = doesn't read. */
export function parseOutcome(input: string): { value: Outcome | null } | null {
	const typed = input.trim().toLowerCase();
	if (!typed || typed === 'none') return { value: null };
	const match = OUTCOMES.find((o) => o.startsWith(typed));
	return match ? { value: match } : null;
}

/** "$28–34/hour", "CA$6K–9K/month", "$40K/year". */
export function formatPay(pay: Pay): string {
	let money: Intl.NumberFormat;
	try {
		money = new Intl.NumberFormat('en-US', { style: 'currency', currency: pay.currency, notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 });
	} catch {
		money = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
	}
	const [low, high] = [pay.min ?? pay.max!, pay.max ?? pay.min!];
	const amount = low === high ? money.format(low) : `${money.format(low)}–${money.format(high).replace(/^[^\d]+/, '')}`;
	const per = { hour: '/hour', week: '/week', month: '/month', year: '/year', total: ' total' }[pay.per] ?? '';
	return `${amount}${per}`;
}

const WORK_MODES: Record<string, string> = { onsite: 'On-site', hybrid: 'Hybrid', remote: 'Remote' };

/** "Toronto, ON, Canada · Hybrid". */
export function formatWhere(job: Job): string {
	return [job.locations.join('; '), job.workMode ? (WORK_MODES[job.workMode] ?? job.workMode) : ''].filter(Boolean).join(' · ');
}

/** "Summer 2027 · starts 2027-05-03 · 16 weeks". */
export function formatTiming(job: Job): string {
	return [job.term, job.startDate && `starts ${job.startDate}`, job.duration].filter(Boolean).join(' · ');
}

/** The short facts under a job's title in the list. */
export function jobFacts(job: Job): string {
	return [formatWhere(job), job.pay && formatPay(job.pay), job.term].filter(Boolean).join(' · ');
}

/** The deadline at the end of a job's line: "tomorrow", "Jan 15"; overdue once the day is over. */
export function deadlineLabel(deadline: string, now: number, tz: string): { label: string; overdue: boolean } {
	const [y, m, d] = deadline.split('-').map(Number);
	const end = zonedToUtc(y, m, d, 23, 59, tz);
	return { label: `apply by ${formatDay(end, now, tz)}`, overdue: end < now };
}

/** The lines of a job's details pane (see `jobDetailLines`). */
export type JobDetailLine =
	| 'title'
	| 'tags'
	| 'note'
	| 'outcome'
	| 'company'
	| 'summary'
	| 'fit'
	| 'eligibility'
	| 'skills'
	| 'apply'
	| 'deadline'
	| 'where'
	| 'when'
	| 'pay'
	| 'priority'
	| 'materials'
	| 'approach'
	| 'message'
	| 'tips'
	| 'contacts'
	| 'posting'
	| 'description'
	| 'found';

/** Lines Enter opens in a new browser tab. */
export function lineLink(job: Job, line: JobDetailLine): string | null {
	if (line === 'apply') return job.applyUrl || null;
	if (line === 'posting') return job.postingUrl;
	if (line === 'company') return job.companyUrl;
	return null;
}

/** Lines you edit (the rest is the posting, read-only); `title` only on a job you added. */
export function isEditable(job: Job, line: JobDetailLine): boolean {
	return line === 'tags' || line === 'note' || line === 'outcome' || (line === 'title' && job.addedBy === 'me');
}

/** The details pane, top to bottom: the title, your fields, then what the posting says (only what it has). */
export function jobDetailLines(job: Job): JobDetailLine[] {
	const has: Record<JobDetailLine, boolean> = {
		title: true,
		tags: true,
		note: true,
		outcome: true,
		company: Boolean(job.company),
		summary: Boolean(job.summary),
		fit: Boolean(job.fit),
		eligibility: Boolean(job.eligibility),
		skills: job.skills.length > 0,
		apply: Boolean(job.applyUrl),
		deadline: Boolean(job.deadline || job.postedOn),
		where: Boolean(formatWhere(job)),
		when: Boolean(formatTiming(job)),
		pay: job.pay !== null,
		priority: job.priority !== null,
		materials: job.materials.length > 0,
		approach: Boolean(job.outreach?.approach),
		message: Boolean(job.outreach?.message),
		tips: job.resumeTips.length > 0,
		contacts: job.contacts.length > 0,
		posting: Boolean(job.postingUrl),
		description: job.hasDescription,
		found: Boolean(job.source) || job.addedBy === 'me'
	};
	return (Object.keys(has) as JobDetailLine[]).filter((line) => has[line]);
}

/** "2027-01-15" → "Fri 15 Jan 2027" (a calendar day, the same everywhere). */
export function formatDayLong(day: string): string {
	return new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })
		.format(new Date(`${day}T00:00:00Z`))
		.replace(',', '');
}

/** An instant as a day where you are: "20 Nov 2026". */
export function formatInstantDay(iso: string, tz: string): string {
	return new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: 'numeric', month: 'short', year: 'numeric' }).format(new Date(iso));
}
