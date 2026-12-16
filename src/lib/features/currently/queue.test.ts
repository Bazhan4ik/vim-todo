import { describe, expect, it } from 'vitest';
import { restarted, withAdded, without, type EntryKey } from './queue';
import type { Entry } from './types';

const EARLIER = '2026-12-16T09:00:00.000Z';
const NOW = '2026-12-16T10:00:00.000Z';

const entry = (taskId: string, startedAt: string | null = null, subtaskId: string | null = null): Entry => ({
	taskId,
	subtaskId,
	startedAt
});
const key = (taskId: string, subtaskId: string | null = null): EntryKey => ({ taskId, subtaskId });
const all = () => true;
const except = (...gone: string[]) => (k: EntryKey) => !gone.includes(k.subtaskId ?? k.taskId);

describe('withAdded', () => {
	it('starts the first one added to an empty list', () => {
		expect(withAdded([], [key('a'), key('b')], all, NOW)).toEqual([entry('a', NOW), entry('b')]);
	});

	it('adds at the end, leaving the first one as it was', () => {
		expect(withAdded([entry('a', EARLIER)], [key('b')], all, NOW)).toEqual([entry('a', EARLIER), entry('b')]);
	});

	it('tells a subtask from its task, and adds nothing twice', () => {
		const added = withAdded([entry('a', EARLIER)], [key('a'), key('a', 's'), key('a', 's')], all, NOW);
		expect(added).toEqual([entry('a', EARLIER), entry('a', null, 's')]);
	});

	it('drops what is no longer shown, the first one shown staying as it was', () => {
		expect(withAdded([entry('a', EARLIER), entry('b', EARLIER)], [key('c')], except('a'), NOW)).toEqual([
			entry('b', EARLIER),
			entry('c')
		]);
	});
});

describe('without', () => {
	it('starts the next one when the first goes', () => {
		expect(without([entry('a', EARLIER), entry('b'), entry('c')], [key('a')], all, NOW)).toEqual([
			entry('b', NOW),
			entry('c')
		]);
	});

	it('leaves the first one as it was when another goes', () => {
		expect(without([entry('a', EARLIER), entry('b'), entry('c')], [key('b')], all, NOW)).toEqual([
			entry('a', EARLIER),
			entry('c')
		]);
	});

	it('can empty the list', () => {
		expect(without([entry('a', EARLIER)], [key('a')], all, NOW)).toEqual([]);
	});
});

describe('restarted', () => {
	it('starts the first one shown over, keeping the rest', () => {
		const entries = [entry('a', EARLIER), entry('b', EARLIER), entry('c')];
		expect(restarted(entries, except('a'), NOW)).toEqual([entry('a', EARLIER), entry('b', NOW), entry('c')]);
	});
});
