import { describe, expect, it } from 'vitest';
import { MINUTE } from '#lib/core/time.ts';
import { currentlyTimes, entryTitle, minutes } from './format';

const START = '2026-11-30T10:00:00.000Z';
const at = (min: number) => Date.parse(START) + min * MINUTE;

describe('currentlyTimes', () => {
	it('says how long ago work started', () => {
		expect(currentlyTimes(START, null, at(0.5))).toEqual({ started: 'started just now', finish: null, over: false });
		expect(currentlyTimes(START, null, at(32)).started).toBe('started 32 min ago');
		expect(currentlyTimes(START, null, at(95)).started).toBe('started 1 h 35 min ago');
	});

	it('counts down the estimate, then says how far over it is', () => {
		expect(currentlyTimes(START, 50, at(32))).toMatchObject({ finish: 'finish in 18 min', over: false });
		expect(currentlyTimes(START, 50, at(50))).toMatchObject({ finish: 'finish now', over: false });
		expect(currentlyTimes(START, 50, at(55))).toMatchObject({ finish: 'over by 5 min', over: true });
	});
});

describe('minutes', () => {
	it('writes minutes, and hours past 60', () => {
		expect(minutes(5)).toBe('5 min');
		expect(minutes(60)).toBe('1 h');
		expect(minutes(125)).toBe('2 h 5 min');
	});
});

describe('entryTitle', () => {
	it("puts the category first, then the task's title, then a subtask's", () => {
		expect(entryTitle(null, 'Report', null)).toBe('Report');
		expect(entryTitle('Work', 'Report', null)).toBe('Work: Report');
		expect(entryTitle(null, 'Report', 'Draft intro')).toBe('Report: Draft intro');
		expect(entryTitle('Work', 'Report', 'Draft intro')).toBe('Work: Report: Draft intro');
	});
});
