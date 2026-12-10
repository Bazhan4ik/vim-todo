import { describe, expect, it } from 'vitest';
import { hasMatch, matchParts, matchRanges } from './match';

describe('matchRanges', () => {
	it('finds every match, in order', () => {
		expect(matchRanges('task1 and task2', 'task')).toEqual([
			[0, 4],
			[10, 14]
		]);
		expect(matchRanges('task1', 'sk1')).toEqual([[2, 5]]);
		expect(matchRanges('aaaa', 'aa')).toEqual([
			[0, 2],
			[2, 4]
		]);
	});

	it('ignores case, unless the search has a capital letter', () => {
		expect(matchRanges('Report', 'rep')).toEqual([[0, 3]]);
		expect(matchRanges('report', 'Rep')).toEqual([]);
		expect(matchRanges('Report', 'Rep')).toEqual([[0, 3]]);
	});

	it('takes the search as plain text', () => {
		expect(matchRanges('a.b axb', 'a.b')).toEqual([[0, 3]]);
		expect(matchRanges('cost (est.) $5', '(est.) $')).toEqual([[5, 13]]);
		expect(matchRanges('a\\b', '\\')).toEqual([[1, 2]]);
	});

	it('finds nothing for nothing', () => {
		expect(matchRanges('task', '')).toEqual([]);
		expect(matchRanges('', 'a')).toEqual([]);
	});

	it('keeps positions right when lower case changes a letter’s length', () => {
		// "İ".toLowerCase() is two characters long.
		expect(matchRanges('İstanbul trip', 'trip')).toEqual([[9, 13]]);
	});
});

describe('hasMatch', () => {
	it('looks in each text', () => {
		expect(hasMatch(['Report', 'Quick'], 'qui')).toBe(true);
		expect(hasMatch(['Report', 'Quick'], 'note')).toBe(false);
		expect(hasMatch([], 'a')).toBe(false);
	});
});

describe('matchParts', () => {
	it('cuts the text at each match', () => {
		expect(matchParts('task1 and task2', 'task')).toEqual([
			{ text: 'task', match: true },
			{ text: '1 and ', match: false },
			{ text: 'task', match: true },
			{ text: '2', match: false }
		]);
	});

	it('is the whole text when nothing matches', () => {
		expect(matchParts('task', 'x')).toEqual([{ text: 'task', match: false }]);
		expect(matchParts('task', null)).toEqual([{ text: 'task', match: false }]);
		expect(matchParts('', 'x')).toEqual([{ text: '', match: false }]);
	});

	it('is just the match when all of it matches', () => {
		expect(matchParts('Quick', 'quick')).toEqual([{ text: 'Quick', match: true }]);
	});
});
