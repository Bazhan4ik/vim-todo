import { describe, expect, it } from 'vitest';
import { deadlineLabel, formatPay, jobDetailLines, jobFacts, parseOutcome } from './format';
import { readJob, sortJobs, type Job } from './types';
import {
	buildJobView,
	deletePlan,
	indentPlan,
	jobLineTexts,
	movedOrder,
	movedSubtasks,
	nestedSubtasks,
	pastePlan,
	registerFrom,
	registerLines,
	togglePlan
} from './view';

const job = (id: string, overrides: Partial<Job> = {}): Job => ({
	...readJob({ _id: id, title: id, addedBy: 'searcher', addedAt: new Date('2026-11-01T00:00:00Z') }),
	...overrides
});
const sub = (id: string, done = false) => ({ id, title: id, done });

describe('jobLineTexts', () => {
	it('gives a job its company, title and tags, a subtask its title; not the posting or note', () => {
		const found = job('a', {
			title: 'Robotics Intern',
			company: 'Neuromorphic',
			tags: ['Dream'],
			note: 'pattern',
			locations: ['Austin'],
			subtasks: [sub('Email recruiter')]
		});
		const mine = job('b', { title: 'My own', company: '', addedBy: 'me' });
		const texts = jobLineTexts(buildJobView([found, mine]));
		expect(texts.get('a')).toEqual(['Neuromorphic', 'Robotics Intern', 'Dream']);
		expect(texts.get('Email recruiter')).toEqual(['Email recruiter']);
		expect(texts.get('b')).toEqual(['My own']);
		expect([...texts.values()].flat()).not.toContain('pattern');
		expect([...texts.values()].flat()).not.toContain('Austin');
	});
});

describe('readJob', () => {
	it('reads a searcher document, dates as ISO strings', () => {
		const read = readJob({
			_id: 'j1',
			title: 'Robotics Learning Intern',
			company: 'Neuromorphic',
			locations: ['San Francisco, CA, USA', ''],
			pay: { min: 6000, max: 9000, currency: 'USD', per: 'month' },
			priority: 3,
			outreach: { approach: 'Apply on the site.', message: 'Hi Ege,' },
			resumeTips: ['Add PyTorch'],
			applied: false,
			addedBy: 'searcher',
			addedAt: new Date('2026-11-20T03:07:10Z'),
			description: 'Full text'
		});
		expect(read).toMatchObject({
			id: 'j1',
			company: 'Neuromorphic',
			locations: ['San Francisco, CA, USA'],
			priority: 3,
			outreach: { approach: 'Apply on the site.', message: 'Hi Ege,' },
			resumeTips: ['Add PyTorch'],
			hasDescription: true,
			addedAt: '2026-11-20T03:07:10.000Z'
		});
		expect(read).not.toHaveProperty('description');
	});

	it('reads missing or odd fields as empty instead of failing', () => {
		const read = readJob({ _id: 'j2', title: 42, deadline: 'soon', pay: { currency: 'CAD' }, outcome: 'ghosted', subtasks: [{ id: 's' }, 'x'] });
		expect(read).toMatchObject({
			title: '(untitled)',
			deadline: null,
			pay: null,
			outcome: null,
			subtasks: [],
			tags: [],
			priority: null,
			outreach: null,
			resumeTips: [],
			addedBy: 'searcher'
		});
	});
});

describe('sortJobs', () => {
	it('puts new (unplaced) jobs first by priority then newest, then yours in order', () => {
		const jobs = [
			job('placed2', { order: 2 }),
			job('new-p2', { priority: 2, addedAt: '2026-11-03T00:00:00Z' }),
			job('placed1', { order: 1 }),
			job('new-p1-old', { priority: 1, addedAt: '2026-11-01T00:00:00Z' }),
			job('new-p1-new', { priority: 1, addedAt: '2026-11-02T00:00:00Z' })
		];
		expect(sortJobs(jobs).map((j) => j.id)).toEqual(['new-p1-new', 'new-p1-old', 'new-p2', 'placed1', 'placed2']);
	});
});

describe('the jobs view', () => {
	const jobs = [
		job('a', { order: 0, subtasks: [sub('a1'), sub('a2', true)] }),
		job('b', { order: 1, applied: true }),
		job('c', { order: 2, addedBy: 'me', subtasks: [sub('c1')] })
	];

	it('lists each job then its subtasks; folded and hidden lines are left out', () => {
		expect(buildJobView(jobs).lines.map((l) => l.id)).toEqual(['a', 'a1', 'a2', 'b', 'c', 'c1']);
		const view = buildJobView(jobs, new Set(['a2', 'b']), new Set(['c']));
		expect(view.lines.map((l) => l.id)).toEqual(['a', 'a1', 'c']);
		expect([...view.foldable]).toEqual(['a', 'c']);
		expect([...view.folded]).toEqual(['c']);
	});

	it('Enter ticks everything picked, or unticks if all were', () => {
		const view = buildJobView(jobs);
		expect(togglePlan(view, ['a', 'a1'])).toEqual({ jobIds: ['a'], subtasks: [{ jobId: 'a', subtaskIds: ['a1'] }], done: true });
		expect(togglePlan(view, ['b', 'a2']).done).toBe(false);
	});

	it('dd takes whole jobs, and subtasks of the jobs that stay', () => {
		expect(deletePlan(buildJobView(jobs).lines, ['a', 'a1', 'c1'])).toEqual({
			jobIds: ['a'],
			subtasks: [{ jobId: 'c', subtaskIds: ['c1'] }]
		});
	});

	it('>> puts jobs into the job of the line above', () => {
		const view = buildJobView(jobs);
		expect(indentPlan(view, ['c'])).toEqual({ jobIds: ['c'], parentId: 'b' });
		expect(indentPlan(view, ['b'])).toEqual({ jobIds: ['b'], parentId: 'a' });
		expect(indentPlan(view, ['a'])).toBeNull();
		expect(indentPlan(view, ['a1'])).toBeNull();
	});

	it('a nested job becomes a subtask with its id, its subtasks following it', () => {
		const [a, , c] = jobs;
		expect(nestedSubtasks(a, [{ ...c, applied: true }], 100)).toEqual([sub('a1'), sub('a2', true), sub('c', true), sub('c1')]);
		expect(nestedSubtasks(a, [c], 3)).toBeNull();
	});

	it('y holds jobs (hiding their subtasks too) or subtasks; p puts them after the cursor', () => {
		const view = buildJobView(jobs);
		const held = registerFrom(view.lines, ['b', 'a1'])!;
		expect(held).toEqual({ kind: 'jobs', jobIds: ['b'] });
		expect([...registerLines(view.lines, { kind: 'jobs', jobIds: ['a'] })]).toEqual(['a', 'a1', 'a2']);
		expect(pastePlan(view, held, 'c1')).toEqual({ kind: 'jobs', afterJobId: 'c', markerId: 'c' });
		expect(pastePlan(view, held, null)).toEqual({ kind: 'jobs', afterJobId: null, markerId: null });

		const subs = registerFrom(view.lines, ['a1'])!;
		expect(pastePlan(view, subs, 'c')).toEqual({ kind: 'subtasks', jobId: 'c', afterSubtaskId: null, markerId: 'c' });
		expect(pastePlan(view, subs, 'c1')).toEqual({ kind: 'subtasks', jobId: 'c', afterSubtaskId: 'c1', markerId: 'c1' });
		expect(pastePlan(view, subs, null)).toBeNull();
	});

	it('moves jobs and subtasks', () => {
		expect(movedOrder(['a', 'b', 'c'], ['a'], 'c')).toEqual(['b', 'c', 'a']);
		expect(movedOrder(['a', 'b', 'c'], ['c'], null)).toEqual(['c', 'a', 'b']);
		const changes = movedSubtasks(jobs, [{ jobId: 'a', subtaskId: 'a1' }], 'c', 'c1', 100)!;
		expect(changes.get('a')).toEqual([sub('a2', true)]);
		expect(changes.get('c')).toEqual([sub('c1'), sub('a1')]);
		// Within the same job: moved to the top.
		expect(movedSubtasks(jobs, [{ jobId: 'a', subtaskId: 'a2' }], 'a', null, 100)!.get('a')).toEqual([sub('a2', true), sub('a1')]);
	});
});

describe('formatting', () => {
	it('writes pay ranges short', () => {
		expect(formatPay({ min: 28, max: 34, currency: 'USD', per: 'hour' })).toBe('$28–34/hour');
		expect(formatPay({ min: 6000, max: 9000, currency: 'USD', per: 'month' })).toBe('$6K–9K/month');
		expect(formatPay({ min: 40000, max: null, currency: 'USD', per: 'year' })).toBe('$40K/year');
	});

	it('sums up a job under its title', () => {
		expect(jobFacts(job('x', { locations: ['Toronto, ON'], workMode: 'hybrid', term: 'Summer 2027' }))).toBe(
			'Toronto, ON · Hybrid · Summer 2027'
		);
	});

	it('reads typed outcomes from any start of the word', () => {
		expect(parseOutcome('int')).toEqual({ value: 'interviewing' });
		expect(parseOutcome('O')).toEqual({ value: 'offer' });
		expect(parseOutcome('')).toEqual({ value: null });
		expect(parseOutcome('ghosted')).toBeNull();
	});

	it('says when to apply by, overdue once the day is over', () => {
		const now = Date.parse('2026-11-20T15:00:00Z');
		expect(deadlineLabel('2026-11-21', now, 'UTC')).toEqual({ label: 'apply by tomorrow', overdue: false });
		expect(deadlineLabel('2026-11-19', now, 'UTC')).toEqual({ label: 'apply by yesterday', overdue: true });
	});

	it('shows only the details a job has', () => {
		expect(jobDetailLines(job('x'))).toEqual(['title', 'tags', 'note', 'outcome']);
		expect(
			jobDetailLines(job('y', { applyUrl: 'https://a', priority: 2, outreach: { approach: null, message: 'Hi' }, source: 'LinkedIn' }))
		).toEqual(['title', 'tags', 'note', 'outcome', 'apply', 'priority', 'message', 'found']);
	});

	it('puts your fields first, then what the job is and whether it fits', () => {
		const full = job('z', {
			company: 'Acme',
			summary: 'Builds robots',
			fit: 'You know ROS',
			eligibility: 'Students',
			skills: ['Python'],
			applyUrl: 'https://a',
			pay: { min: 20, max: 30, currency: 'USD', per: 'hour' }
		});
		expect(jobDetailLines(full)).toEqual(
			['title', 'tags', 'note', 'outcome', 'company', 'summary', 'fit', 'eligibility', 'skills', 'apply', 'pay']
		);
	});
});
