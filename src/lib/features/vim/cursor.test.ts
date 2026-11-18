import { describe, expect, it } from 'vitest';
import { move, place, resolve, span, START } from './cursor';

const ids = ['a', 'b', 'c'];

describe('resolve', () => {
	it('starts on the first row', () => {
		expect(resolve(ids, START)).toBe('a');
	});

	it('is null for an empty list', () => {
		expect(resolve([], START)).toBeNull();
	});

	it('follows the id when the list is reordered', () => {
		expect(resolve(['c', 'b', 'a'], { id: 'b', index: 1 })).toBe('b');
		expect(resolve(['b', 'c', 'a'], { id: 'b', index: 1 })).toBe('b');
	});

	it('falls back to the same position when the id disappears', () => {
		expect(resolve(['a', 'c'], { id: 'b', index: 1 })).toBe('c');
	});

	it('falls back to the last row when the old position is past the end', () => {
		expect(resolve(['a', 'b'], { id: 'c', index: 2 })).toBe('b');
	});
});

describe('move', () => {
	it('moves down and up', () => {
		const down = move(ids, START, 1);
		expect(down).toEqual({ id: 'b', index: 1 });
		expect(move(ids, down, -1)).toEqual({ id: 'a', index: 0 });
	});

	it('stops at the ends', () => {
		expect(move(ids, START, -1)).toEqual({ id: 'a', index: 0 });
		expect(move(ids, { id: 'c', index: 2 }, 1)).toEqual({ id: 'c', index: 2 });
	});

	it('moves from where the id is now, not where it was', () => {
		expect(move(['b', 'a', 'c'], { id: 'a', index: 0 }, 1)).toEqual({ id: 'c', index: 2 });
	});

	it('does nothing on an empty list', () => {
		expect(move([], START, 1)).toEqual(START);
	});
});

describe('place', () => {
	it('puts the cursor on an id', () => {
		expect(place(ids, 'c')).toEqual({ id: 'c', index: 2 });
	});

	it('ignores unknown ids', () => {
		expect(place(ids, 'z')).toEqual(START);
	});
});

describe('span', () => {
	const ids = ['a', 'b', 'c', 'd'];

	it('covers both ends, in list order', () => {
		expect(span(ids, 'b', 'd')).toEqual(['b', 'c', 'd']);
		expect(span(ids, 'd', 'b')).toEqual(['b', 'c', 'd']);
		expect(span(ids, 'c', 'c')).toEqual(['c']);
	});

	it('is empty when an end is missing', () => {
		expect(span(ids, 'a', 'z')).toEqual([]);
		expect(span(ids, null, 'a')).toEqual([]);
	});
});
