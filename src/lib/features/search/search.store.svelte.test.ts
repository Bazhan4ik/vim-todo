import { beforeEach, describe, expect, it } from 'vitest';
import { toasts } from '#lib/core/notify.svelte.ts';
import { VimStore } from '#lib/features/vim/vim.store.svelte.ts';
import { SearchStore, type SearchList } from './search.store.svelte';

// A list whose lines say: a "task1", b "Report" (tagged Quick), c "task2 and task3", d
// "Groceries" (a task whose note, not searched, says "task").
function setup() {
	const texts: Record<string, string[]> = { a: ['task1'], b: ['Report', 'Quick'], c: ['task2 and task3'], d: ['Groceries'] };
	const search = new SearchStore();
	const vim: VimStore = new VimStore({
		lines: () => Object.keys(texts),
		search: { lines: () => Object.keys(texts), ...search.keys(() => list) }
	});
	const list: SearchList = { vim, texts: (id) => texts[id] ?? [] };
	return { search, vim };
}

/** `/`, typing `text` one key at a time, as the input does. */
function typeSearch(search: SearchStore, vim: VimStore, text: string) {
	vim.run('search');
	for (let i = 1; i <= text.length; i++) search.type(text.slice(0, i));
}

beforeEach(() => void toasts.splice(0));

describe('search', () => {
	it('while typed, highlights it and the cursor shows the first match after the cursor', () => {
		const { search, vim } = setup();
		typeSearch(search, vim, 'task');
		expect(search.highlight).toBe('task');
		expect(vim.cursorId).toBe('c');
		expect(search.count).toEqual({ index: 2, total: 2, selecting: false });
		search.type('sk1');
		expect(vim.cursorId).toBe('a');
		expect(search.count).toEqual({ index: 1, total: 1, selecting: false });
	});

	it('Enter goes there and keeps it highlighted', () => {
		const { search, vim } = setup();
		typeSearch(search, vim, 'quick');
		search.submit();
		expect(search.typing).toBeNull();
		expect(vim.cursorId).toBe('b');
		expect(search.highlight).toBe('quick');
		expect(search.count).toBeNull();
	});

	it('n / N go round the lines that match, with a count', () => {
		const { search, vim } = setup();
		typeSearch(search, vim, 'task');
		search.submit();
		expect(vim.cursorId).toBe('c');
		vim.run('search-next');
		expect(vim.cursorId).toBe('a');
		vim.run('search-next');
		expect(vim.cursorId).toBe('c');
		vim.run('search-previous');
		expect(vim.cursorId).toBe('a');
		vim.run('search-previous');
		expect(vim.cursorId).toBe('c');
		vim.run('search-next', 3);
		expect(vim.cursorId).toBe('a');
	});

	it('finds only what the lines’ texts say', () => {
		const { search, vim } = setup();
		vim.pick('b');
		typeSearch(search, vim, 'note');
		expect(search.count).toEqual({ index: null, total: 0, selecting: false });
		expect(vim.cursorId).toBe('b');
	});

	it('Esc while typing goes back, and the last search stays', () => {
		const { search, vim } = setup();
		typeSearch(search, vim, 'task');
		search.submit();
		typeSearch(search, vim, 'rep');
		expect(vim.cursorId).toBe('b');
		expect(search.highlight).toBe('rep');
		search.cancel();
		expect(vim.cursorId).toBe('c');
		expect(search.highlight).toBe('task');
		vim.run('search-next');
		expect(vim.cursorId).toBe('a');
	});

	it('Enter with nothing typed searches for the last search again', () => {
		const { search, vim } = setup();
		typeSearch(search, vim, 'task');
		search.submit();
		vim.run('search');
		expect(search.highlight).toBe('task');
		search.submit();
		expect(vim.cursorId).toBe('a');
	});

	it('says when nothing is found, the cursor back where it was', () => {
		const { search, vim } = setup();
		vim.pick('b');
		typeSearch(search, vim, 'zzz');
		search.submit();
		expect(vim.cursorId).toBe('b');
		expect(toasts.map((t) => t.message)).toEqual(['Not found: zzz']);
		vim.run('search-next');
		expect(toasts.map((t) => t.message)).toEqual(['Not found: zzz', 'Not found: zzz']);
	});

	it('n before any search says how to start one', () => {
		const { vim } = setup();
		vim.run('search-next');
		expect(vim.cursorId).toBe('a');
		expect(toasts.map((t) => t.message)).toEqual(['No search yet: / to start one.']);
	});

	it('Esc in the list stops the highlighting; n / N start it again', () => {
		const { search, vim } = setup();
		typeSearch(search, vim, 'task');
		search.submit();
		vim.run('cancel');
		expect(search.highlight).toBeNull();
		vim.run('search-previous');
		expect(search.highlight).toBe('task');
		expect(vim.cursorId).toBe('a');
		search.clear();
		expect(search.highlight).toBeNull();
	});

	it('the input losing the focus leaves the cursor where it shows a match', () => {
		const { search, vim } = setup();
		typeSearch(search, vim, 'groc');
		search.stop();
		expect(search.typing).toBeNull();
		expect(vim.cursorId).toBe('d');
		expect(search.highlight).toBeNull();
	});
});
