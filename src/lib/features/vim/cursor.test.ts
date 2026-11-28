import { describe, expect, it } from 'vitest';
import { centerBy, jump, lineNumbers, move, pageMove, place, resolve, revealBy, screenEdge, span, START } from './cursor';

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

describe('jump', () => {
	// Two tasks without a category, then categories A, B (empty) and C, each a title and its tasks.
	const lines = ['u1', 'u2', 'A', 'a1', 'a2', 'B', 'C', 'c1'];
	const group = (id: string) => (id.startsWith('u') ? '' : id[0].toUpperCase());
	const from = (id: string, delta: 1 | -1) => jump(lines, place(lines, id), group, delta).id;

	it('goes to the next title, from a title or any task under it', () => {
		expect(from('u1', 1)).toBe('A');
		expect(from('A', 1)).toBe('B');
		expect(from('a2', 1)).toBe('B');
		expect(from('B', 1)).toBe('C');
	});

	it('goes to the previous title, from a title or any task under it', () => {
		expect(from('c1', -1)).toBe('B');
		expect(from('C', -1)).toBe('B');
		expect(from('a2', -1)).toBe('u1');
		expect(from('A', -1)).toBe('u1');
	});

	it('stops at the first and last line', () => {
		expect(from('C', 1)).toBe('c1');
		expect(from('c1', 1)).toBe('c1');
		expect(from('u2', -1)).toBe('u1');
		expect(from('u1', -1)).toBe('u1');
	});

	it('does nothing on an empty list', () => {
		expect(jump([], START, group, 1)).toEqual(START);
	});
});

describe('pageMove', () => {
	// Ten lines 40px apart, the cursor's on screen at 0; the 4th is folded away (not drawn).
	const lines = ['l0', 'l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9'];
	const top = (id: string) => (id === 'l4' ? null : Number(id.slice(1)) * 40);
	const from = (id: string, delta: 1 | -1, distance = 200) => pageMove(lines, place(lines, id), delta, distance, top).id;

	it('goes to the line closest to that far down or up', () => {
		expect(from('l0', 1)).toBe('l5');
		expect(from('l1', 1, 90)).toBe('l3');
		expect(from('l8', -1, 130)).toBe('l5');
	});

	it('skips lines that are not drawn; of two equally close, takes the nearer', () => {
		expect(from('l0', 1, 160)).toBe('l3');
		expect(from('l8', -1, 160)).toBe('l5');
	});

	it('moves at least one line, and stops at the ends', () => {
		expect(from('l0', 1, 5)).toBe('l1');
		expect(from('l7', 1)).toBe('l9');
		expect(from('l9', 1)).toBe('l9');
		expect(from('l1', -1)).toBe('l0');
		expect(from('l0', -1)).toBe('l0');
	});

	it('does nothing on an empty list', () => {
		expect(pageMove([], START, 1, 200, top)).toEqual(START);
	});
});

describe('screenEdge', () => {
	// Lines 50px apart, 40px tall, on a 200px screen scrolled `y` down; l2 is folded away.
	const lines = ['l0', 'l1', 'l2', 'l3', 'l4', 'l5'];
	const at = (y: number) => (id: string) => {
		const top = Number(id.slice(1)) * 50 - y;
		return id === 'l2' ? null : { top, bottom: top + 40 };
	};

	it('finds the highest and lowest line wholly on screen', () => {
		expect(screenEdge(lines, at(0), 200, 'top')).toBe('l0');
		expect(screenEdge(lines, at(0), 200, 'bottom')).toBe('l3');
	});

	it('finds the line closest to the middle of the screen', () => {
		// l1 is 50..90, l3 150..190 (l2 isn't drawn): l1 is 30px from 100, l3 70px.
		expect(screenEdge(lines, at(0), 200, 'middle')).toBe('l1');
		// l1 is 30..70, l3 130..170: as close; the higher one.
		expect(screenEdge(lines, at(20), 200, 'middle')).toBe('l1');
		expect(screenEdge(lines, at(60), 200, 'middle')).toBe('l3');
	});

	it('skips lines cut off at an edge, and lines not drawn', () => {
		// l0 is at -20..20, l4 at 180..220.
		expect(screenEdge(lines, at(20), 200, 'top')).toBe('l1');
		expect(screenEdge(lines, at(20), 200, 'bottom')).toBe('l3');
		// l1 at -10..30; l2 would be next but isn't drawn.
		expect(screenEdge(lines, at(60), 200, 'top')).toBe('l3');
	});

	it('takes a line partly on screen when none is wholly', () => {
		const tall = (id: string) => ({ top: id === 'a' ? -100 : 150, bottom: id === 'a' ? 150 : 400 });
		expect(screenEdge(['a', 'b'], tall, 200, 'top')).toBe('a');
		expect(screenEdge(['a', 'b'], tall, 200, 'bottom')).toBe('b');
	});

	it('is null when nothing is on screen', () => {
		expect(screenEdge(lines, at(1000), 200, 'top')).toBeNull();
		expect(screenEdge([], at(0), 200, 'bottom')).toBeNull();
	});
});

describe('revealBy', () => {
	it('is 0 for a line that is on screen with room to spare', () => {
		expect(revealBy({ top: 100, bottom: 140 }, 600, 48)).toBe(0);
	});

	it('scrolls a line near or past an edge to the margin', () => {
		expect(revealBy({ top: 580, bottom: 620 }, 600, 48)).toBe(620 - 552);
		expect(revealBy({ top: 20, bottom: 60 }, 600, 48)).toBe(20 - 48);
		expect(revealBy({ top: -500, bottom: -460 }, 600, 48)).toBe(-548);
	});

	it('shows the top of a line taller than the screen, with less margin when tight', () => {
		expect(revealBy({ top: -50, bottom: 700 }, 600, 48)).toBe(-50);
		expect(revealBy({ top: 300, bottom: 1100 }, 600, 48)).toBe(300);
		// 540px tall on 600: 30px each side is all there is.
		expect(revealBy({ top: 0, bottom: 540 }, 600, 48)).toBe(-30);
	});
});

describe('centerBy', () => {
	it('puts the middle of the line in the middle of the screen', () => {
		expect(centerBy({ top: 500, bottom: 540 }, 600)).toBe(220);
		expect(centerBy({ top: 0, bottom: 40 }, 600)).toBe(-280);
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

describe('lineNumbers', () => {
	it('counts lines away from the cursor, which shows its own position', () => {
		const numbers = lineNumbers(['a', 'b', 'c', 'd'], 'c');
		expect([...numbers.values()]).toEqual([2, 1, 3, 1]);
	});

	it('shows positions with no cursor in the lines (on the tab bar)', () => {
		expect([...lineNumbers(['a', 'b'], null).values()]).toEqual([1, 2]);
		expect([...lineNumbers(['a', 'b'], 'gone').values()]).toEqual([1, 2]);
	});
});
