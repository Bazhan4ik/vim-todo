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

/**
 * Lines in an element that scrolls on its own (e.g. a side pane): where they are in its
 * visible area, found by their `data-line` inside it. `element` may be missing (closed).
 */
export function elementScreen(element: () => HTMLElement | null): Screen {
	return {
		box: (id) => {
			const area = element();
			const line = area?.querySelector(`[data-line="${CSS.escape(id)}"]`);
			if (!area || !line) return null;
			const view = area.getBoundingClientRect();
			const { top, bottom } = line.getBoundingClientRect();
			return { top: top - view.top, bottom: bottom - view.top };
		},
		height: () => element()?.clientHeight ?? 0,
		scrollBy: (px) => element()?.scrollBy({ top: px, behavior: 'instant' }),
		scrollToTop: () => element()?.scrollTo({ top: 0, behavior: 'instant' })
	};
}
