// The list as it is on screen (see `Screen`): the page scrolls as a whole, and each
// line's element has `data-line="<line id>"` (as TaskList draws them). A task's element
// holds its subtasks' elements too; its own line ends where the first of them starts.
import type { Screen } from './vim.store.svelte';

export const windowScreen: Screen = {
	box: (id) => {
		const line = document.querySelector(`[data-line="${CSS.escape(id)}"]`);
		if (!line) return null;
		const { top, bottom } = line.getBoundingClientRect();
		const inner = line.querySelector('[data-line]');
		return { top, bottom: inner ? inner.getBoundingClientRect().top : bottom };
	},
	height: () => window.innerHeight,
	scrollBy: (px) => window.scrollBy({ top: px, behavior: 'instant' }),
	scrollToTop: () => window.scrollTo({ top: 0, behavior: 'instant' })
};
