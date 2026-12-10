// Search, as in vim: `/` opens an input; while it is typed, its matches are highlighted and
// the cursor shows the first one after it (Esc goes back); Enter goes there and keeps the
// matches highlighted, and `n` / `N` go to the next / previous one, until Esc (with nothing
// else to stop) or `:nohlsearch`. One for the page, so the last search carries over to the
// other tabs, as vim's does to other windows.
//
// A list is searched through its VimStore (which lines, in what order, from where; see
// `SearchOptions`) and what each line says (`texts`, e.g. its title and tags).
import { hasMatch } from '#lib/core/match.ts';
import { notify } from '#lib/core/notify.svelte.ts';
import type { SearchOptions, VimStore } from '#lib/features/vim/vim.store.svelte.ts';
import { matchCount, nextMatch } from './search';

export interface SearchList {
	vim: VimStore;
	/** What a search looks at on line `id`, e.g. its title and tags. */
	texts: (id: string) => readonly string[];
}

export class SearchStore {
	/** What is typed after `/`; null when no search is being typed. */
	typing = $state<string | null>(null);
	/** The last search, which `n` / `N` look for; empty before the first. */
	last = $state('');
	/** The last search's matches are highlighted (from Enter, `n` or `N` until Esc or `:nohlsearch`). */
	#shown = $state(false);
	/** The list a search is being typed in. */
	#list = $state.raw<SearchList | null>(null);
	/** The line the cursor shows while a search is typed: its first match (null: none). */
	#preview = $state<string | null>(null);

	/** What the lists mark: what is being typed, else the last search while it is shown. */
	highlight = $derived(this.typing || (this.#shown && this.last) || null);

	/**
	 * While a search is typed: how many lines match, and which of them the cursor shows
	 * ("2/5"). In select mode only the lines of the selection's section count (`selecting`).
	 */
	count = $derived.by(() => {
		const list = this.#list;
		const query = this.typing;
		if (!list || !query) return null;
		const count = matchCount(list.vim.searchLines(), this.#preview, this.#test(list, query));
		return { ...count, selecting: list.vim.selecting };
	});

	/** `VimOptions.search` of a list, but for its `lines`. */
	keys(list: () => SearchList): Omit<SearchOptions, 'lines'> {
		return {
			open: () => this.open(list()),
			next: (delta, count) => this.next(list(), delta, count),
			clear: () => this.clear()
		};
	}

	/** `/`: a search is typed in `list`. */
	open(list: SearchList) {
		list.vim.beginSearch();
		this.#list = list;
		this.#preview = null;
		this.typing = '';
	}

	/** The search typed so far: the cursor shows its first match. */
	type(text: string) {
		const list = this.#list;
		if (!list || this.typing === null) return;
		this.typing = text;
		this.#preview = text ? this.#find(list, text, 1, 1) : null;
		list.vim.previewSearch(this.#preview);
	}

	/** Enter: to the first match (nothing typed: the last search's, as in vim), highlighting them all. */
	submit() {
		const list = this.#list;
		const query = this.typing || this.last;
		this.#close();
		if (!list) return;
		if (!query) return list.vim.endSearch(null);
		this.last = query;
		this.#shown = true;
		const id = this.#find(list, query, 1, 1);
		list.vim.endSearch(id);
		if (!id) notFound(query);
	}

	/** Esc while typing: the cursor goes back where it was. */
	cancel() {
		const list = this.#list;
		this.#close();
		list?.vim.endSearch(null);
	}

	/** The input lost the focus (e.g. a click on a line): no search, and the cursor stays. */
	stop() {
		const list = this.#list;
		this.#close();
		list?.vim.stopSearch();
	}

	/** `n` (1) / `N` (-1): the cursor goes to the `count`th next / previous match of the last search. */
	next(list: SearchList, delta: 1 | -1, count = 1) {
		if (!this.last) return notify('No search yet: / to start one.');
		this.#shown = true;
		const id = this.#find(list, this.last, delta, count);
		if (id) list.vim.goTo(id);
		else notFound(this.last);
	}

	/** Esc or `:nohlsearch`: no more highlighting until the next search (`n` / `N` too). */
	clear() {
		this.#shown = false;
	}

	#find(list: SearchList, query: string, delta: 1 | -1, count: number): string | null {
		return nextMatch(list.vim.searchLines(), list.vim.searchStart(), this.#test(list, query), delta, count);
	}

	#test(list: SearchList, query: string) {
		return (id: string) => hasMatch(list.texts(id), query);
	}

	#close() {
		this.typing = null;
		this.#list = null;
		this.#preview = null;
	}
}

function notFound(query: string) {
	notify(`Not found: ${query}`, { kind: 'error' });
}
