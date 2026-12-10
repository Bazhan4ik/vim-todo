import { describe, expect, it } from 'vitest';
import { VimStore } from './vim.store.svelte';
import type { Command } from './keymap';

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

	it('goes to the first / last details line with gg / G, staying in the details', () => {
		const { vim } = setup();
		vim.run('down');
		vim.run('right');
		vim.run('bottom');
		expect(vim.detailCursorId).toBe('tags');
		vim.run('to-tabs');
		expect(vim.detailCursorId).toBe('title');
		expect(vim.openedId).toBe('b');
		expect(vim.cursorId).toBe('b');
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

	it('only opens with zo and only folds with zc, which goes out a fold when folded', () => {
		const { vim, lines } = folding();
		vim.run('down');
		vim.run('down');
		expect(vim.cursorId).toBe('b');
		vim.run('fold-open');
		expect(vim.foldedIds).toEqual(new Set());
		vim.run('fold-close');
		expect(lines()).toEqual(['a', 'B', 'b', 'c']);
		vim.run('fold-close');
		expect(lines()).toEqual(['a', 'B']);
		expect(vim.cursorId).toBe('B');
		vim.run('fold-close');
		expect(vim.foldedIds).toEqual(new Set(['b', 'B']));
		vim.run('fold-open');
		expect(lines()).toEqual(['a', 'B', 'b', 'c']);
		vim.run('fold-open');
		expect(lines()).toEqual(['a', 'B', 'b', 'c']);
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
		const vim = new VimStore({ lines: () => ['a', 'b'], switchTab: (delta) => void switched.push(delta) });
		vim.run('yank');
		vim.run('select');
		vim.run('next-tab');
		vim.resetModes();
		vim.run('previous-tab');
		expect(switched).toEqual([1, -1]);
		expect(vim.selecting).toBe(false);
		expect(vim.register).toEqual(['a']);
	});
});

describe('a tab with a cursor of its own', () => {
	function own(options: { readOnly?: () => void; changing?: ReadonlySet<Command> } = {}) {
		const switched: number[] = [];
		const ran: string[] = [];
		const vim = new VimStore({
			lines: () => [],
			switchTab: (d) => void switched.push(d),
			// `k` goes up to the tab bar, as from a top row.
			keys: (command, count) => {
				ran.push(count === undefined ? command : `${count}${command}`);
				if (command === 'up') return 'tabs';
			},
			...options
		});
		return { vim, switched, ran };
	}

	it('gets every key but gt / gT', () => {
		const { vim, switched, ran } = own();
		vim.run('down', 3);
		vim.run('left');
		vim.run('next-tab');
		expect(ran).toEqual(['3down', 'left']);
		expect(switched).toEqual([1]);
		expect(vim.tabsFocused).toBe(false);
	});

	it('puts the cursor on the tab bar when asked; j there goes back, the rest stay on the bar', () => {
		const { vim, switched, ran } = own();
		vim.run('up');
		expect(vim.tabsFocused).toBe(true);
		vim.run('bottom');
		vim.run('screen-top');
		vim.run('right');
		expect(switched).toEqual([1]);
		expect(vim.tabsFocused).toBe(true);
		vim.run('down');
		expect(vim.tabsFocused).toBe(false);
		expect(ran).toEqual(['up']);
	});

	it('leaves the tab bar for it when the page says so', () => {
		const { vim } = own();
		vim.run('up');
		vim.leaveTabs();
		expect(vim.tabsFocused).toBe(false);
	});

	it('does not get the keys that change something on a device that can only view', () => {
		let refused = 0;
		const { vim, ran } = own({ readOnly: () => void refused++ });
		vim.run('delete');
		vim.run('down');
		expect(ran).toEqual(['down']);
		expect(refused).toBe(1);
	});

	it('refuses only the keys it says change something, when it says', () => {
		let refused = 0;
		const { vim, ran } = own({ readOnly: () => void refused++, changing: new Set(['delete']) });
		vim.run('toggle');
		vim.run('delete');
		expect(ran).toEqual(['toggle']);
		expect(refused).toBe(1);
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

	it('leaves it for where the cursor was in the list when the page says so', () => {
		const { vim } = tabbed();
		vim.run('down');
		vim.run('to-tabs');
		vim.leaveTabs();
		expect(vim.tabsFocused).toBe(false);
		expect(vim.cursorId).toBe('b');
	});
});

describe('sections', () => {
	// Sections "a" (a, a1, a2) and "b" (b, b1), e.g. two category titles and their tasks.
	function setup() {
		return new VimStore({ lines: () => ['a', 'a1', 'a2', 'b', 'b1'], group: (id) => id[0] });
	}

	it('} and { jump between the sections', () => {
		const vim = setup();
		vim.run('down');
		vim.run('next-section');
		expect(vim.cursorId).toBe('b');
		vim.run('down');
		vim.run('previous-section');
		expect(vim.cursorId).toBe('a');
	});

	it('select mode stays in its section: } and { go to its last and first line', () => {
		const vim = setup();
		vim.run('down');
		vim.run('select');
		vim.run('next-section');
		expect(vim.cursorId).toBe('a2');
		expect(vim.selectedIds).toEqual(['a1', 'a2']);
		vim.run('previous-section');
		expect(vim.selectedIds).toEqual(['a', 'a1']);
	});

	it('wait while the details are open', () => {
		const vim = new VimStore({
			lines: () => ['a', 'a1', 'b'],
			group: (id) => id[0],
			details: { canOpen: (id) => id === 'a1', lines: () => ['title', 'note'] }
		});
		vim.run('down');
		vim.run('right');
		vim.run('next-section');
		expect(vim.cursorId).toBe('a1');
		expect(vim.detailCursorId).toBe('title');
	});
});

describe('G, Ctrl+D and Ctrl+U', () => {
	// Lines a1..a3 (section a), b1..b4 (section b), 50px apart on a 200px screen.
	const ids = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3', 'b4'];
	function setup() {
		const scrolled: (number | 'top')[] = [];
		const vim = new VimStore({
			lines: () => ids,
			group: (id) => id[0],
			switchTab: () => {},
			screen: {
				box: (id) => ({ top: ids.indexOf(id) * 50, bottom: ids.indexOf(id) * 50 + 40 }),
				height: () => 200,
				scrollBy: (px) => void scrolled.push(px),
				scrollToTop: () => void scrolled.push('top')
			}
		});
		return { vim, scrolled };
	}

	it('G goes to the last line; in select mode, the last of its section', () => {
		const { vim } = setup();
		vim.run('bottom');
		expect(vim.cursorId).toBe('b4');
		vim.run('previous-section');
		vim.run('previous-section');
		vim.run('select');
		vim.run('bottom');
		expect(vim.selectedIds).toEqual(['a1', 'a2', 'a3']);
	});

	it('G on the tab bar goes down to the last line', () => {
		const { vim } = setup();
		vim.run('to-tabs');
		vim.run('bottom');
		expect(vim.tabsFocused).toBe(false);
		expect(vim.cursorId).toBe('b4');
	});

	it('Ctrl+D / Ctrl+U move half a screen and scroll as far', () => {
		const { vim, scrolled } = setup();
		vim.run('half-page-down');
		expect(vim.cursorId).toBe('a3');
		vim.run('half-page-down');
		expect(vim.cursorId).toBe('b2');
		vim.run('half-page-up');
		expect(vim.cursorId).toBe('a3');
		expect(scrolled).toEqual([100, 100, -100]);
	});
});

describe('keeping the cursor on screen', () => {
	// Lines 50px apart (40px tall); the window shows 200px, scrolled `scrollY` down.
	const ids = ['l0', 'l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9'];
	function setup() {
		const page = { scrollY: 0 };
		const vim = new VimStore({
			lines: () => ids,
			switchTab: () => {},
			screen: {
				box: (id) => ({ top: ids.indexOf(id) * 50 - page.scrollY, bottom: ids.indexOf(id) * 50 + 40 - page.scrollY }),
				height: () => 200,
				scrollBy: (px) => void (page.scrollY += px),
				scrollToTop: () => void (page.scrollY = 0)
			}
		});
		return { vim, page };
	}

	it('scrolls only when the line comes within SCROLL_MARGIN_PX of an edge', () => {
		const { vim, page } = setup();
		vim.run('down');
		vim.run('down');
		vim.reveal();
		// l2 (100-140) ends 60px above the bottom (200): no need.
		expect(page.scrollY).toBe(0);
		vim.run('down');
		vim.reveal();
		// l3 (150-190) is within 48px of the bottom: scroll until 48px are left.
		expect(page.scrollY).toBe(190 - (200 - 48));
	});

	it('brings back a line that is off screen, keeping the margin', () => {
		const { vim, page } = setup();
		vim.run('bottom');
		vim.reveal();
		expect(page.scrollY).toBe(490 - 200 + 48);
		page.scrollY = 0; // scrolled away with the mouse
		vim.run('up');
		vim.reveal();
		expect(page.scrollY).toBe(440 - 200 + 48);
	});

	it('goes to the top for the tab bar', () => {
		const { vim, page } = setup();
		page.scrollY = 300;
		vim.run('to-tabs');
		vim.reveal();
		expect(page.scrollY).toBe(0);
	});

	it('zz puts the cursor line in the middle', () => {
		const { vim, page } = setup();
		vim.run('bottom');
		vim.run('up');
		vim.run('center');
		// l8 is 400-440: its middle (420) at the middle of the window (100).
		expect(page.scrollY).toBe(320);
	});
});


describe('read only', () => {
	// The list "a, b" with details on both, where only the note line changes anything.
	function readOnlySetup() {
		const ran: string[] = [];
		const vim = new VimStore({
			lines: () => ['a', 'b'],
			actions: {
				delete: (ids) => void ran.push(`delete ${ids}`),
				toggle: (ids) => void ran.push(`toggle ${ids}`)
			},
			paste: () => void ran.push('paste'),
			readOnly: () => void ran.push('refused'),
			details: {
				canOpen: () => true,
				lines: () => ['note', 'link'],
				clear: (id, line) => void ran.push(`clear ${id} ${line}`),
				editable: (_id, line) => line === 'note'
			}
		});
		return { vim, ran };
	}

	it('refuses the commands that change something, and keeps the list as it was', () => {
		const { vim, ran } = readOnlySetup();
		for (const command of ['delete', 'toggle', 'edit', 'open-below', 'open-above', 'yank', 'paste'] as const) {
			vim.run(command);
		}
		expect(ran).toEqual(Array(7).fill('refused'));
		expect(vim.renamingId).toBeNull();
		expect(vim.draft).toBeNull();
		expect(vim.register).toBeNull();
	});

	it('still moves, selects and opens the details', () => {
		const { vim, ran } = readOnlySetup();
		vim.run('down');
		expect(vim.cursorId).toBe('b');
		vim.run('select');
		expect(vim.selecting).toBe(true);
		vim.run('cancel');
		vim.run('right');
		expect(vim.openedId).toBe('b');
		expect(ran).toEqual([]);
	});

	it('in the details, refuses editing and clearing a line that changes something, not a link', () => {
		const { vim, ran } = readOnlySetup();
		vim.run('right');
		vim.run('edit');
		expect(vim.detailEditingId).toBeNull();
		vim.run('delete');
		vim.run('down');
		vim.run('toggle');
		expect(vim.detailEditingId).toBe('link');
		expect(ran).toEqual(['refused', 'refused']);
	});

	it('refuses a click on a line that changes something', () => {
		const { vim, ran } = readOnlySetup();
		vim.run('right');
		vim.editDetail('note');
		expect(vim.detailCursorId).toBe('note');
		expect(vim.detailEditingId).toBeNull();
		expect(ran).toEqual(['refused']);
	});
});

describe('H and L', () => {
	// Lines 50px apart (40px tall) in sections a (l0, l1) and b (l2..l9); the window
	// shows 200px, scrolled `scrollY` down. `press` runs a key, then reveals if the cursor
	// moved, like VimKeys.
	const ids = ['l0', 'l1', 'l2', 'l3', 'l4', 'l5', 'l6', 'l7', 'l8', 'l9'];
	function setup(scrollY = 0) {
		const page = { scrollY };
		const vim = new VimStore({
			lines: () => ids,
			group: (id) => (Number(id[1]) < 2 ? 'a' : 'b'),
			switchTab: () => {},
			screen: {
				box: (id) => ({ top: ids.indexOf(id) * 50 - page.scrollY, bottom: ids.indexOf(id) * 50 + 40 - page.scrollY }),
				height: () => 200,
				scrollBy: (px) => void (page.scrollY += px),
				scrollToTop: () => void (page.scrollY = 0)
			}
		});
		const press = (command: Command) => {
			const before = { id: vim.cursorId, tabs: vim.tabsFocused };
			vim.run(command);
			if (vim.cursorId !== before.id || vim.tabsFocused !== before.tabs) vim.reveal();
		};
		return { vim, page, press };
	}

	it('go to the lowest and highest line on screen, without scrolling', () => {
		const { vim, page, press } = setup();
		press('screen-bottom');
		// l3 (150-190) is within SCROLL_MARGIN_PX of the bottom, but stays where it is.
		expect(vim.cursorId).toBe('l3');
		expect(page.scrollY).toBe(0);
		press('screen-top');
		expect(vim.cursorId).toBe('l0');
		expect(page.scrollY).toBe(0);
	});

	it('skip lines cut off at the edges of the window', () => {
		// l2 is at -20..20 and l6 at 180..220.
		const { vim, page, press } = setup(120);
		press('screen-top');
		expect(vim.cursorId).toBe('l3');
		press('screen-bottom');
		expect(vim.cursorId).toBe('l5');
		press('screen-bottom');
		expect(vim.cursorId).toBe('l5');
		expect(page.scrollY).toBe(120);
	});

	it('leave the page to scroll as usual on the next move', () => {
		const { vim, page, press } = setup();
		press('screen-bottom');
		press('down');
		expect(vim.cursorId).toBe('l4');
		// l4 (200-240) comes into view with the margin below it.
		expect(page.scrollY).toBe(240 - (200 - 48));
	});

	it('stay in the section in select mode', () => {
		const { vim, press } = setup();
		press('select');
		press('screen-bottom');
		expect(vim.selectedIds).toEqual(['l0', 'l1']);
	});

	it('work from the tab bar', () => {
		const { vim, page, press } = setup();
		press('to-tabs');
		press('screen-bottom');
		expect(vim.tabsFocused).toBe(false);
		expect(vim.cursorId).toBe('l3');
		expect(page.scrollY).toBe(0);
	});
});

describe('counts', () => {
	function tabbed() {
		return new VimStore({ lines: () => ['a', 'b', 'c', 'd', 'e'], switchTab: () => {} });
	}

	it('moves that many lines with j / k, stopping at the ends', () => {
		const vim = tabbed();
		vim.run('down', 3);
		expect(vim.cursorId).toBe('d');
		vim.run('down', 9);
		expect(vim.cursorId).toBe('e');
		vim.run('up', 2);
		expect(vim.cursorId).toBe('c');
		// Past the first line it stops there: only k on the first line reaches the tab bar.
		vim.run('up', 5);
		expect(vim.cursorId).toBe('a');
		expect(vim.tabsFocused).toBe(false);
		vim.run('up', 2);
		expect(vim.tabsFocused).toBe(true);
	});

	it('goes to a line with G or gg, counted from 1, also from the tab bar', () => {
		const vim = tabbed();
		vim.run('bottom', 4);
		expect(vim.cursorId).toBe('d');
		vim.run('to-tabs', 2);
		expect(vim.cursorId).toBe('b');
		vim.run('bottom', 99);
		expect(vim.cursorId).toBe('e');
		vim.run('to-tabs');
		expect(vim.tabsFocused).toBe(true);
		vim.run('bottom', 3);
		expect(vim.tabsFocused).toBe(false);
		expect(vim.cursorId).toBe('c');
		vim.run('to-tabs');
		vim.run('down', 2);
		expect(vim.cursorId).toBe('b');
	});

	it('numbers the lines from the cursor', () => {
		const vim = tabbed();
		expect([...vim.numbers.values()]).toEqual([1, 1, 2, 3, 4]);
		vim.run('down', 2);
		expect([...vim.numbers.values()]).toEqual([2, 1, 3, 1, 2]);
		vim.run('to-tabs');
		expect([...vim.numbers.values()]).toEqual([1, 2, 3, 4, 5]);
	});

	it('counts in the details pane too', () => {
		const { vim } = setup();
		vim.run('down');
		vim.run('right');
		vim.run('bottom', 1);
		expect(vim.detailCursorId).toBe('title');
		vim.run('down', 2);
		expect(vim.detailCursorId).toBe('tags');
		vim.run('to-tabs', 2);
		expect(vim.detailCursorId).toBe('note');
		expect(vim.openedId).toBe('b');
	});
});

describe('header lines', () => {
	// A header line "now" above the list "a1, a2, b1" (sections a and b).
	function headed() {
		const state = $state({ header: ['now'] });
		const ran: string[] = [];
		const vim = new VimStore({
			lines: () => ['a1', 'a2', 'b1'],
			group: (id) => id[0],
			actions: { delete: (ids) => void ran.push(`delete ${ids}`) },
			header: { lines: () => state.header, run: (id, command) => void ran.push(`${id} ${command}`) },
			switchTab: () => {}
		});
		return { state, ran, vim };
	}

	it('starts on the header line and moves on and off it like any line', () => {
		const { vim } = headed();
		expect(vim.cursorId).toBe('now');
		vim.run('down');
		expect(vim.cursorId).toBe('a1');
		vim.run('up');
		expect(vim.cursorId).toBe('now');
		vim.run('up');
		expect(vim.tabsFocused).toBe(true);
		vim.run('down');
		expect(vim.cursorId).toBe('now');
	});

	it('gives the header line no number: line 1 is the list’s first', () => {
		const { vim } = headed();
		expect([...vim.numbers.entries()]).toEqual([
			['a1', 1],
			['a2', 2],
			['b1', 3]
		]);
		vim.run('bottom', 1);
		expect(vim.cursorId).toBe('a1');
		vim.run('to-tabs');
		vim.run('down', 3);
		expect(vim.cursorId).toBe('b1');
	});

	it('sends the keys that aren’t moves on a header line to the page', () => {
		const { vim, ran } = headed();
		vim.run('toggle');
		vim.run('delete');
		vim.run('select');
		vim.run('right'); // no details here
		expect(ran).toEqual(['now toggle', 'now delete', 'now select']);
		expect(vim.selecting).toBe(false);
		vim.run('down');
		vim.run('delete');
		expect(ran.at(-1)).toBe('delete a1');
	});

	it('is a section of its own for } and {', () => {
		const { vim } = headed();
		vim.run('next-section');
		expect(vim.cursorId).toBe('a1');
		vim.run('next-section');
		expect(vim.cursorId).toBe('b1');
		vim.run('previous-section');
		vim.run('previous-section');
		expect(vim.cursorId).toBe('now');
	});

	it('keeps select mode off the header line', () => {
		const { vim } = headed();
		vim.run('down');
		vim.run('select');
		vim.run('up');
		vim.run('up');
		expect(vim.cursorId).toBe('a1');
		expect(vim.selectedIds).toEqual(['a1']);
	});

	it('opens and closes the header line’s details with l / h, like a list line’s', () => {
		const vim = new VimStore({
			lines: () => ['a1'],
			header: { lines: () => ['now'], run: () => {} },
			details: { canOpen: () => true, lines: () => ['title', 'note'] }
		});
		vim.run('right');
		expect(vim.openedId).toBe('now');
		vim.run('down');
		expect(vim.detailCursorId).toBe('note');
		vim.run('left');
		expect(vim.openedId).toBeNull();
		expect(vim.cursorId).toBe('now');
	});

	it('moves to the list when the header line goes away', () => {
		const { vim, state } = headed();
		state.header = [];
		expect(vim.cursorId).toBe('a1');
	});
});

describe('the pane on the left', () => {
	// The list "a, b" (b has details) and a left pane "s0 … s4" starting at s2.
	function withLeft() {
		const vim = new VimStore({
			lines: () => ['a', 'b'],
			header: { lines: () => ['now'], run: () => {} },
			details: { canOpen: (id) => id === 'b', lines: () => ['title', 'note'] },
			leftPane: { lines: () => ['s0', 's1', 's2', 's3', 's4'], start: () => 's2' },
			switchTab: () => {}
		});
		return vim;
	}

	it('opens with h from any list line (the header too), at its start line', () => {
		const vim = withLeft();
		vim.run('left');
		expect(vim.leftOpen).toBe(true);
		expect(vim.leftCursorId).toBe('s2');
		vim.run('right');
		vim.run('down');
		vim.run('down');
		vim.run('left');
		expect(vim.leftCursorId).toBe('s2');
	});

	it('moves one line with j / k (a count: that many), stopping at the ends; the list cursor stays', () => {
		const vim = withLeft();
		vim.run('down');
		vim.run('left');
		vim.run('down');
		expect(vim.leftCursorId).toBe('s3');
		vim.run('down', 5);
		expect(vim.leftCursorId).toBe('s4');
		vim.run('up', 3);
		expect(vim.leftCursorId).toBe('s1');
		vim.run('up', 9);
		expect(vim.leftCursorId).toBe('s0');
		expect(vim.cursorId).toBe('a');
	});

	it('closes with l, back in the list where the cursor was', () => {
		const vim = withLeft();
		vim.run('down', 2);
		vim.run('left');
		vim.run('right');
		expect(vim.leftOpen).toBe(false);
		expect(vim.leftCursorId).toBeNull();
		expect(vim.cursorId).toBe('b');
		expect(vim.openedId).toBeNull(); // l closed the pane, it didn't open the details
	});

	it('goes to the first / last line with gg / G, and to line n with a count', () => {
		const vim = withLeft();
		vim.run('left');
		vim.run('bottom');
		expect(vim.leftCursorId).toBe('s4');
		vim.run('to-tabs');
		expect(vim.leftCursorId).toBe('s0');
		expect(vim.tabsFocused).toBe(false);
		vim.run('bottom', 2);
		expect(vim.leftCursorId).toBe('s1');
		vim.run('to-tabs', 99);
		expect(vim.leftCursorId).toBe('s4');
	});

	it('selects from where v was pressed to the cursor; Esc or v again stops', () => {
		const vim = withLeft();
		vim.run('left');
		vim.run('select');
		vim.run('down', 2);
		expect(vim.leftSelectedIds).toEqual(['s2', 's3', 's4']);
		vim.run('up', 4);
		expect(vim.leftSelectedIds).toEqual(['s0', 's1', 's2']);
		vim.run('cancel');
		expect(vim.leftSelecting).toBe(false);
		vim.run('select');
		vim.run('select');
		expect(vim.leftSelectedIds).toEqual([]);
		expect(vim.selecting).toBe(false); // the list's select mode is another thing
	});

	it('starts a new item over the selection, or the cursor’s line, with i', () => {
		const vim = withLeft();
		vim.run('left');
		vim.run('edit');
		expect(vim.leftDraft).toEqual(['s2']);
		vim.stopLeftDraft();
		vim.run('select');
		vim.run('down');
		vim.run('edit');
		expect(vim.leftDraft).toEqual(['s2', 's3']);
		expect(vim.leftSelecting).toBe(false);
		vim.run('right');
		expect(vim.leftDraft).toBeNull();
	});

	it('deletes what is on the selection, or the cursor’s line, with dd', () => {
		const deleted: string[][] = [];
		const vim = new VimStore({
			lines: () => ['a'],
			leftPane: { lines: () => ['s0', 's1', 's2'], delete: (ids) => void deleted.push(ids) }
		});
		vim.run('left');
		vim.run('delete');
		vim.run('select');
		vim.run('down', 2);
		vim.run('delete');
		expect(deleted).toEqual([['s0'], ['s0', 's1', 's2']]);
		expect(vim.leftSelecting).toBe(false);
		expect(vim.leftOpen).toBe(true);
	});

	it('doesn’t start one on a device that can only view', () => {
		let refused = 0;
		const vim = new VimStore({ lines: () => ['a'], leftPane: { lines: () => ['s0'] }, readOnly: () => void refused++ });
		vim.run('left');
		vim.run('edit');
		expect(vim.leftDraft).toBeNull();
		expect(refused).toBe(1);
	});

	it('undoes with u, and ignores the keys it has no use for', () => {
		let undone = 0;
		const vim = new VimStore({ lines: () => ['a', 'b'], leftPane: { lines: () => ['s0', 's1'] }, undo: () => void undone++ });
		vim.run('left');
		vim.run('undo');
		vim.run('paste');
		vim.run('open-below');
		vim.run('left');
		expect(undone).toBe(1);
		expect(vim.draft).toBeNull();
		expect(vim.leftOpen).toBe(true);
	});

	it('goes to the highest / lowest line in view with H / L without scrolling, and centres with zz', () => {
		// Lines 100px tall, s0 at 0; the pane shows 250px from `scrolled`.
		let scrolled = 0;
		const screen = {
			box: (id: string) => {
				const top = Number(id.slice(1)) * 100 - scrolled;
				return { top, bottom: top + 100 };
			},
			height: () => 250,
			scrollBy: (by: number) => void (scrolled += by),
			scrollToTop: () => void (scrolled = 0)
		};
		const vim = new VimStore({ lines: () => ['a'], leftPane: { lines: () => ['s0', 's1', 's2', 's3', 's4'], screen } });
		vim.run('left');
		vim.revealLeft(); // opening: s0 centred (a real pane stops at its top)
		expect(scrolled).toBe(-75);
		scrolled = 100; // s1 and s2 wholly in view
		vim.run('screen-bottom');
		vim.revealLeft();
		expect(vim.leftCursorId).toBe('s2');
		expect(scrolled).toBe(100);
		vim.run('screen-top');
		vim.revealLeft();
		expect(vim.leftCursorId).toBe('s1');
		expect(scrolled).toBe(100);
		vim.run('center');
		expect(scrolled).toBe(25); // s1's middle (50 in view) to the pane's (125)
	});

	it('doesn’t open from the tab bar (h switches tabs there) or the details (h closes them)', () => {
		const vim = withLeft();
		vim.run('to-tabs');
		vim.run('left');
		expect(vim.leftOpen).toBe(false);
		vim.run('down', 2);
		vim.run('right');
		expect(vim.openedId).toBe('b');
		vim.run('left');
		expect(vim.openedId).toBeNull();
		expect(vim.leftOpen).toBe(false);
	});

	it('closes when a list line is clicked or the tab changes', () => {
		const vim = withLeft();
		vim.run('left');
		vim.pick('b');
		expect(vim.leftOpen).toBe(false);
		vim.run('left');
		vim.resetModes();
		expect(vim.leftOpen).toBe(false);
	});
});

describe('search', () => {
	// The header line H above a | B: b [b1, b2], c (a alone, the rest in group B). Line i
	// on screen (H is 0) is 50px tall, at 50 * i - scroll.
	function searching(initial: string[] = [], height = 1000) {
		const parents: Record<string, string | null> = { a: null, B: null, b: 'B', b1: 'b', b2: 'b', c: 'B' };
		const calls: string[] = [];
		const page = { scroll: 0 };
		const vim: VimStore = new VimStore({
			lines: () => lines(),
			group: (id) => (id === 'a' ? 'a' : 'B'),
			switchTab: () => {},
			header: { lines: () => ['H'], run: (_, command) => void calls.push(`header ${command}`) },
			folds: { canFold: (id) => id === 'B' || id === 'b', parent: (id) => parents[id] ?? null, initial },
			details: { canOpen: (id) => id !== 'H', lines: () => ['title', 'note'] },
			search: {
				lines: () => Object.keys(parents),
				open: () => void calls.push('open'),
				next: (delta, count) => void calls.push(`next ${delta} ${count}`),
				clear: () => void calls.push('clear')
			},
			screen: {
				box: (id) => {
					const i = ['H', ...lines()].indexOf(id);
					return i === -1 ? null : { top: i * 50 - page.scroll, bottom: i * 50 + 50 - page.scroll };
				},
				height: () => height,
				scrollBy: (px) => void (page.scroll += px),
				scrollToTop: () => void (page.scroll = 0)
			}
		});
		const hiddenBy = (id: string): boolean => {
			const parent = parents[id];
			return parent !== null && (vim.foldedIds.has(parent) || hiddenBy(parent));
		};
		const lines = () => Object.keys(parents).filter((id) => !hiddenBy(id));
		return { vim, calls, page };
	}

	it('gives the page /, n and N (with a count), from a header line and the tab bar too', () => {
		const { vim, calls } = searching();
		expect(vim.cursorId).toBe('H');
		vim.run('search');
		vim.run('search-next', 3);
		vim.run('search-previous');
		vim.run('to-tabs');
		vim.run('search-next');
		expect(calls).toEqual(['open', 'next 1 3', 'next -1 1', 'next 1 1']);
	});

	it('does nothing with them in the details', () => {
		const { vim, calls } = searching();
		vim.pick('a');
		vim.run('right');
		vim.run('search');
		vim.run('search-next');
		expect(calls).toEqual([]);
	});

	it('Esc stops the selection, then puts yanked lines back, then stops the highlighting', () => {
		const { vim, calls } = searching();
		vim.pick('a');
		vim.run('select');
		vim.run('cancel');
		expect(vim.selecting).toBe(false);
		vim.run('yank');
		vim.run('cancel');
		expect(vim.register).toBeNull();
		expect(calls).toEqual([]);
		vim.run('cancel');
		vim.run('to-tabs');
		vim.run('cancel');
		expect(calls).toEqual(['clear', 'clear']);
	});

	it('goes through the header, then every line, folded away or not', () => {
		const { vim } = searching(['b']);
		expect(vim.searchLines()).toEqual(['H', 'a', 'B', 'b', 'b1', 'b2', 'c']);
	});

	it('in select mode, only through the group’s lines on screen', () => {
		const { vim } = searching(['b']);
		vim.pick('B');
		vim.run('select');
		expect(vim.searchLines()).toEqual(['B', 'b', 'c']);
	});

	it('starts from the cursor, from the top on the tab bar, from where it began while typed', () => {
		const { vim } = searching();
		vim.pick('a');
		expect(vim.searchStart()).toBe('a');
		vim.beginSearch();
		vim.previewSearch('c');
		expect(vim.cursorId).toBe('c');
		expect(vim.searchStart()).toBe('a');
		vim.endSearch('c');
		expect(vim.searchStart()).toBe('c');
		vim.run('to-tabs');
		expect(vim.searchStart()).toBeNull();
	});

	it('shows a match while typed without opening folds, then goes there opening them', () => {
		const { vim } = searching(['B']);
		vim.pick('a');
		vim.beginSearch();
		vim.previewSearch('b1');
		expect(vim.cursorId).toBe('B');
		expect(vim.foldedIds).toEqual(new Set(['B']));
		vim.previewSearch(null);
		expect(vim.cursorId).toBe('a');
		vim.previewSearch('b1');
		vim.endSearch('b1');
		expect(vim.cursorId).toBe('b1');
		expect(vim.foldedIds).toEqual(new Set());
	});

	it('cancelled, goes back where it was, the page scrolled back as it was', () => {
		const { vim, page } = searching();
		page.scroll = 120;
		vim.pick('c');
		vim.beginSearch();
		vim.previewSearch('a');
		// The page scrolls to show the match.
		page.scroll = 0;
		vim.endSearch(null);
		expect(vim.cursorId).toBe('c');
		expect(page.scroll).toBe(120);
		// The cursor moved, so the page will be asked to show it: it is shown already.
		vim.reveal();
		expect(page.scroll).toBe(120);
	});

	it('while typed, scrolls from where the page was, only as far as the match needs', () => {
		// 200px tall: a (50-100) is in view, c (300-350) is not.
		const { vim, page } = searching([], 200);
		vim.pick('a');
		vim.beginSearch();
		vim.previewSearch('c');
		expect(page.scroll).toBe(198);
		// Back to a match that was in view: the page is as it was, not scrolled up to a.
		vim.previewSearch('a');
		expect(page.scroll).toBe(0);
		vim.previewSearch('c');
		vim.previewSearch(null);
		expect(vim.cursorId).toBe('a');
		expect(page.scroll).toBe(0);
	});

	it('cancelled, goes back to the tab bar if it began there', () => {
		const { vim } = searching();
		vim.run('to-tabs');
		vim.beginSearch();
		vim.previewSearch('c');
		expect(vim.tabsFocused).toBe(false);
		expect(vim.cursorId).toBe('c');
		vim.endSearch(null);
		expect(vim.tabsFocused).toBe(true);
	});

	it('stopped, leaves the cursor where it shows a match', () => {
		const { vim } = searching();
		vim.pick('a');
		vim.beginSearch();
		vim.previewSearch('c');
		vim.stopSearch();
		expect(vim.cursorId).toBe('c');
		expect(vim.searchStart()).toBe('c');
		vim.endSearch(null);
		expect(vim.cursorId).toBe('c');
	});
});
