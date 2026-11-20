// The list as it is on screen, for Ctrl+D / Ctrl+U (see `Screen`): the page scrolls as a
// whole, and each line's element has `data-line="<line id>"` (as TaskList draws them).
import type { Screen } from './vim.store.svelte';

export const windowScreen: Screen = {
	top: (id) => document.querySelector(`[data-line="${CSS.escape(id)}"]`)?.getBoundingClientRect().top ?? null,
	height: () => window.innerHeight,
	scrollBy: (px) => window.scrollBy({ top: px, behavior: 'instant' })
};
