import { describe, expect, it } from 'vitest';
import { VimStore } from './vim.store.svelte';

// A list "a, b, c" where only b and c have details, each with lines title, note, tags.
function setup() {
	const list = $state({ ids: ['a', 'b', 'c'] });
	const ran: string[] = [];
	const vim = new VimStore({
		lines: () => list.ids,
		actions: { delete: (ids) => void ran.push(`delete ${ids}`) },
		details: {
			canOpen: (id) => list.ids.includes(id) && id !== 'a',
			lines: () => ['title', 'note', 'tags'],
			start: () => 'note',
			clear: (id, line) => void ran.push(`clear ${id} ${line}`)
		}
	});
	return { list, vim, ran };
}

describe('details pane', () => {
	it('opens with l on a line that has details, cursor on the start line', () => {
		const { vim } = setup();
		vim.run('right');
		expect(vim.openedId).toBeNull(); // a has no details
		vim.run('down');
		vim.run('right');
		expect(vim.openedId).toBe('b');
		expect(vim.detailCursorId).toBe('note');
	});

	it('moves j/k inside the details while the list cursor stays put', () => {
		const { vim } = setup();
		vim.run('down');
		vim.run('right');
		vim.run('down');
		expect(vim.detailCursorId).toBe('tags');
		vim.run('down');
		expect(vim.detailCursorId).toBe('tags');
		vim.run('up');
		vim.run('up');
		vim.run('up');
		expect(vim.detailCursorId).toBe('title');
		expect(vim.cursorId).toBe('b');
	});

	it('goes back to the list with h, where it was', () => {
		const { vim } = setup();
		vim.run('down');
		vim.run('right');
		vim.run('down');
		vim.run('left');
		expect(vim.openedId).toBeNull();
		expect(vim.cursorId).toBe('b');
		vim.run('down');
		expect(vim.cursorId).toBe('c');
	});

	it('edits the details line with i or Enter', () => {
		const { vim } = setup();
		vim.run('down');
		vim.run('right');
		vim.run('edit');
		expect(vim.detailEditingId).toBe('note');
		vim.stopEditingDetail();
		vim.run('up');
		vim.run('toggle');
		expect(vim.detailEditingId).toBe('title');
	});

	it('ignores list commands while the details are open', () => {
		const { vim, ran } = setup();
		vim.run('down');
		vim.run('right');
		vim.run('yank');
		vim.run('select');
		vim.run('open-below');
		expect(ran).toEqual([]);
		expect(vim.register).toBeNull();
		expect(vim.selecting).toBe(false);
		expect(vim.draft).toBeNull();
		vim.run('left');
		vim.run('delete');
		expect(ran).toEqual(['delete b']);
	});

	it('clears the details line with dd, not the list line', () => {
		const { vim, ran } = setup();
		vim.run('down');
		vim.run('right');
		vim.run('delete');
		vim.run('down');
		vim.run('delete');
		expect(ran).toEqual(['clear b note', 'clear b tags']);
		expect(vim.openedId).toBe('b');
	});

	it('shows another line’s details when it is clicked, and closes for one without', () => {
		const { vim } = setup();
		vim.run('down');
		vim.run('right');
		vim.pick('c');
		expect(vim.openedId).toBe('c');
		expect(vim.detailCursorId).toBe('note');
		vim.pick('a');
		expect(vim.openedId).toBeNull();
		expect(vim.cursorId).toBe('a');
	});

	it('closes by itself when its line goes away', () => {
		const { list, vim } = setup();
		vim.run('down');
		vim.run('right');
		list.ids = ['a', 'c'];
		expect(vim.openedId).toBeNull();
	});
});

// a | B: b [b1, b2], c — a line's parent is the one folding it hides it under.
function folding(initial: string[] = []) {
	const parents: Record<string, string | null> = { a: null, B: null, b: 'B', b1: 'b', b2: 'b', c: 'B' };
	const changes: string[][] = [];
	const vim: VimStore = new VimStore({
		lines: () => lines(),
		folds: {
			canFold: (id) => id === 'B' || id === 'b',
			parent: (id) => parents[id] ?? null,
			initial,
			onchange: (ids) => void changes.push(ids)
		}
	});
	const hiddenBy = (id: string): boolean => {
		const parent = parents[id];
		return parent !== null && (vim.foldedIds.has(parent) || hiddenBy(parent));
	};
	const lines = () => Object.keys(parents).filter((id) => !hiddenBy(id));
	return { vim, lines, changes };
}

describe('folds', () => {
	it('folds and opens the cursor line with za', () => {
		const { vim, lines, changes } = folding();
		vim.run('down');
		vim.run('fold');
		expect(lines()).toEqual(['a', 'B']);
		expect(vim.cursorId).toBe('B');
		vim.run('fold');
		expect(lines()).toEqual(['a', 'B', 'b', 'b1', 'b2', 'c']);
		expect(changes).toEqual([['B'], []]);
	});

	it('on a line that can’t fold, folds the one it is under, and the cursor goes there', () => {
		const { vim, lines } = folding();
		for (let i = 0; i < 4; i++) vim.run('down');
		expect(vim.cursorId).toBe('b2');
		vim.run('fold');
		expect(lines()).toEqual(['a', 'B', 'b', 'c']);
		expect(vim.cursorId).toBe('b');
		vim.run('down');
		expect(vim.cursorId).toBe('c');
		vim.run('fold');
		expect(lines()).toEqual(['a', 'B']);
		expect(vim.cursorId).toBe('B');
		// Nothing to fold above a.
		vim.run('up');
		vim.run('fold');
		expect(vim.foldedIds).toEqual(new Set(['b', 'B']));
	});

	it('folds every foldable selected line, or opens them all if all were folded', () => {
		const { vim, lines } = folding(['b']);
		vim.run('down');
		vim.run('select');
		vim.run('down');
		vim.run('fold');
		expect(vim.selecting).toBe(false);
		expect(vim.foldedIds).toEqual(new Set(['b', 'B']));
		expect(lines()).toEqual(['a', 'B']);
		expect(vim.cursorId).toBe('B');
	});

	it('opens the folds over a line the cursor is sent to', () => {
		const { vim, lines, changes } = folding(['B', 'b']);
		expect(lines()).toEqual(['a', 'B']);
		vim.pick('b1');
		expect(vim.cursorId).toBe('b1');
		expect(lines()).toEqual(['a', 'B', 'b', 'b1', 'b2', 'c']);
		expect(changes).toEqual([[]]);
	});
});

describe('tabs', () => {
	it('asks for the next or previous tab with gt / gT, ending the modes but keeping the register', () => {
		const switched: number[] = [];
		let idle = false;
		const vim = new VimStore({ lines: () => ['a', 'b'], switchTab: (delta) => void switched.push(delta), idle: () => idle });
		vim.run('yank');
		vim.run('select');
		vim.run('next-tab');
		vim.resetModes();
		vim.run('previous-tab');
		expect(switched).toEqual([1, -1]);
		expect(vim.selecting).toBe(false);
		expect(vim.register).toEqual(['a']);

		// A tab without a list: only gt / gT work.
		idle = true;
		vim.run('down');
		vim.run('open-below');
		vim.run('next-tab');
		expect(vim.cursorId).toBe('a');
		expect(vim.draft).toBeNull();
		expect(switched).toEqual([1, -1, 1]);
	});
});

describe('the tab bar', () => {
	function tabbed() {
		const switched: number[] = [];
		const vim = new VimStore({ lines: () => ['a', 'b'], switchTab: (delta) => void switched.push(delta) });
		return { vim, switched };
	}

	it('is above the first line: k goes there, h / l switch tabs and stay, j comes back', () => {
		const { vim, switched } = tabbed();
		vim.run('down');
		vim.run('up');
		expect(vim.tabsFocused).toBe(false);
		vim.run('up');
		expect(vim.tabsFocused).toBe(true);
		vim.run('right');
		vim.run('right');
		vim.run('left');
		expect(switched).toEqual([1, 1, -1]);
		expect(vim.tabsFocused).toBe(true);
		vim.run('down');
		expect(vim.tabsFocused).toBe(false);
		expect(vim.cursorId).toBe('a');
	});

	it('ignores list keys there', () => {
		const { vim } = tabbed();
		vim.run('up');
		vim.run('select');
		vim.run('open-below');
		vim.run('yank');
		expect(vim.selecting).toBe(false);
		expect(vim.draft).toBeNull();
		expect(vim.register).toBeNull();
	});

	it('is not reached in select mode, nor without tabs', () => {
		const { vim } = tabbed();
		vim.run('select');
		vim.run('up');
		expect(vim.tabsFocused).toBe(false);
		const plain = new VimStore({ lines: () => ['a'] });
		plain.run('up');
		expect(plain.tabsFocused).toBe(false);
	});

	it('is where gg goes, from anywhere', () => {
		const { vim } = tabbed();
		vim.run('down');
		vim.run('select');
		vim.run('to-tabs');
		expect(vim.tabsFocused).toBe(true);
		expect(vim.selecting).toBe(false);
		vim.run('down');
		expect(vim.cursorId).toBe('a');
		const plain = new VimStore({ lines: () => ['a'] });
		plain.run('to-tabs');
		expect(plain.tabsFocused).toBe(false);
	});

	it('leaves it for a clicked line', () => {
		const { vim } = tabbed();
		vim.run('up');
		vim.pick('b');
		expect(vim.tabsFocused).toBe(false);
		expect(vim.cursorId).toBe('b');
	});

	it('keeps the cursor there on a tab without a list', () => {
		let idle = true;
		const switched: number[] = [];
		const vim = new VimStore({ lines: () => ['a'], switchTab: (d) => void switched.push(d), idle: () => idle });
		expect(vim.tabsFocused).toBe(true);
		vim.run('down');
		expect(vim.tabsFocused).toBe(true);
		// h / l from there keep it on the bar on the next tab too.
		vim.run('right');
		idle = false;
		expect(switched).toEqual([1]);
		expect(vim.tabsFocused).toBe(true);
	});
});
