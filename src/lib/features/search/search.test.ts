import { describe, expect, it } from 'vitest';
import { matchCount, nextMatch } from './search';

const IDS = ['a', 'b', 'c', 'd', 'e'];
const among = (...ids: string[]) => (id: string) => ids.includes(id);

describe('nextMatch', () => {
	it('goes to the next match after the start', () => {
		expect(nextMatch(IDS, 'a', among('c', 'e'), 1)).toBe('c');
		expect(nextMatch(IDS, 'c', among('c', 'e'), 1)).toBe('e');
	});

	it('goes round past the end, the start itself last', () => {
		expect(nextMatch(IDS, 'e', among('b', 'd'), 1)).toBe('b');
		expect(nextMatch(IDS, 'c', among('c'), 1)).toBe('c');
	});

	it('goes up with -1, round past the top', () => {
		expect(nextMatch(IDS, 'd', among('b', 'e'), -1)).toBe('b');
		expect(nextMatch(IDS, 'a', among('b', 'e'), -1)).toBe('e');
		expect(nextMatch(IDS, 'b', among('b'), -1)).toBe('b');
	});

	it('starts from the top (or the bottom, going up) without a start line', () => {
		expect(nextMatch(IDS, null, among('a', 'd'), 1)).toBe('a');
		expect(nextMatch(IDS, null, among('a', 'd'), -1)).toBe('d');
		expect(nextMatch(IDS, 'gone', among('a', 'd'), 1)).toBe('a');
		expect(nextMatch(IDS, 'gone', among('a', 'd'), -1)).toBe('d');
	});

	it('skips count - 1 matches, going round as often as it takes', () => {
		expect(nextMatch(IDS, 'a', among('b', 'c', 'd'), 1, 2)).toBe('c');
		expect(nextMatch(IDS, 'a', among('b', 'c', 'd'), 1, 4)).toBe('b');
		expect(nextMatch(IDS, 'e', among('b', 'c', 'd'), -1, 3)).toBe('b');
	});

	it('finds nothing when nothing matches', () => {
		expect(nextMatch(IDS, 'a', () => false, 1)).toBeNull();
		expect(nextMatch([], null, () => true, 1)).toBeNull();
	});
});

describe('matchCount', () => {
	it('counts the matches and says which one a line is', () => {
		expect(matchCount(IDS, 'd', among('b', 'd', 'e'))).toEqual({ index: 2, total: 3 });
		expect(matchCount(IDS, 'c', among('b', 'd', 'e'))).toEqual({ index: null, total: 3 });
		expect(matchCount(IDS, null, among('b'))).toEqual({ index: null, total: 1 });
		expect(matchCount(IDS, 'a', () => false)).toEqual({ index: null, total: 0 });
	});
});
