<script lang="ts" module>
	import { Vim } from '@replit/codemirror-vim';

	// `:q` and `:w`. Vim's commands are shared by every editor on the page, so each one
	// tells the editor it was typed in, which passes it on (`onquit` / `onwrite`).
	const QUIT = 'markdown-editor-quit';
	const WRITE = 'markdown-editor-write';
	const tell = (cm: { cm6: { dom: HTMLElement } }, type: string) => cm.cm6.dom.dispatchEvent(new CustomEvent(type));
	Vim.defineEx('quit', 'q', (cm) => tell(cm, QUIT));
	Vim.defineEx('write', 'w', (cm) => tell(cm, WRITE));
</script>

<script lang="ts">
	// A Markdown text editor with vim keys (CodeMirror 6 + @replit/codemirror-vim): normal,
	// insert and visual mode, the mode shown under the text; Ctrl+C leaves insert mode as
	// Esc does (vim's own mapping); Tab types a tab instead of leaving the editor. The Markdown is shown formatted, its signs hidden away
	// from the cursor (live-preview.ts); the text stays plain Markdown.
	//
	// Ways out, for the page to act on: Esc in normal mode (`onblur`), a plain `k` on the
	// first line (`onexitup`), `:q` (`onquit`). `:w` asks to save now (`onwrite`).
	//
	// Knows nothing about notes: it shows `value` while not focused, and reports changes
	// through `oninput`.
	import { history, insertTab } from '@codemirror/commands';
	import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
	import { Annotation, EditorState } from '@codemirror/state';
	import { drawSelection, EditorView, keymap } from '@codemirror/view';
	import { getCM, vim } from '@replit/codemirror-vim';
	import { untrack } from 'svelte';
	import { livePreview } from './live-preview';

	let {
		value,
		readOnly = false,
		focus = false,
		label,
		oninput,
		onfocus,
		onblur,
		onexitup,
		onquit,
		onwrite
	}: {
		/** The text to show; ignored while the editor has the focus (what is typed wins). */
		value: string;
		/** Nothing can be changed (moving and selecting still work). */
		readOnly?: boolean;
		/** Takes the focus when this becomes true. */
		focus?: boolean;
		label?: string;
		/** Called with the whole text after each change (typed, or a task's box clicked). */
		oninput?: (text: string) => void;
		onfocus?: () => void;
		onblur?: () => void;
		/** `k` on the first line in normal mode: the editor has let go of the focus. */
		onexitup?: () => void;
		/** `:q`. */
		onquit?: () => void;
		/** `:w`. */
		onwrite?: () => void;
	} = $props();

	/** Marks the changes that show `value`, which are not reported as typed. */
	const shown = Annotation.define<boolean>();

	let view = $state.raw<EditorView>();

	function mount(node: HTMLElement) {
		const editor = untrack(
			() =>
				new EditorView({
					parent: node,
					state: EditorState.create({
						doc: value,
						extensions: [
							// First, so its keys come before the others (see its README).
							vim({ status: true }),
							// Vim has no Tab, which would move the focus out of the editor: it types a
							// tab in insert mode, and does nothing in the other modes.
							keymap.of([
								{
									key: 'Tab',
									run: (view) => {
										if (getCM(view)?.state.vim?.insertMode) insertTab(view);
										return true;
									}
								}
							]),
							history(),
							drawSelection(),
							markdown({ base: markdownLanguage }),
							livePreview(),
							EditorView.lineWrapping,
							EditorView.contentAttributes.of(label ? { 'aria-label': label } : {}),
							EditorState.readOnly.of(readOnly),
							// Read-only: vim's commands change the text directly, so refuse every change.
							EditorState.changeFilter.of(() => !readOnly),
							EditorView.updateListener.of((update) => {
								if (update.docChanged && !update.transactions.some((tr) => tr.annotation(shown))) {
									oninput?.(update.state.doc.toString());
								}
							})
						]
					})
				})
		);

		/** Normal mode with nothing typed halfway (`d`, `2`, `"a`): where a key is a whole command. */
		const idle = () => {
			const state = getCM(editor)?.state.vim;
			if (!state || state.insertMode || state.visualMode) return false;
			const input = state.inputState;
			return !(input.operator || input.keyBuffer.length || input.prefixRepeat.length || input.motionRepeat.length || input.registerName);
		};
		// Keys that leave the editor, caught before vim sees them (so the state is the one
		// it was in): Esc in normal mode, and `k` on the first line. Elsewhere (insert or
		// visual mode, halfway through a command, the `:` / `/` prompt) they do what they
		// do in vim.
		const leave = (event: KeyboardEvent) => {
			if (event.target !== editor.contentDOM || event.ctrlKey || event.metaKey || event.altKey || !idle()) return;
			if (event.key === 'Escape') {
				editor.contentDOM.blur();
			} else if (event.key === 'k' && editor.state.doc.lineAt(editor.state.selection.main.head).number === 1) {
				event.preventDefault();
				event.stopPropagation();
				editor.contentDOM.blur();
				onexitup?.();
			}
		};
		// `onfocus` / `onblur` for the editor as a whole, the mode bar included: going into
		// vim's `:` / `/` prompt there and back is still editing. Leaving is decided a tick
		// later, as the prompt blurs itself before vim puts the focus back in the text.
		let inside = false;
		let leaving: ReturnType<typeof setTimeout> | undefined;
		const focusin = () => {
			if (inside) return;
			inside = true;
			onfocus?.();
		};
		const focusout = () => {
			clearTimeout(leaving);
			leaving = setTimeout(() => {
				if (!inside || editor.dom.contains(document.activeElement)) return;
				inside = false;
				onblur?.();
			});
		};
		// After vim is done with the command (it puts the focus back in the editor).
		const quit = () => setTimeout(() => onquit?.());
		const write = () => onwrite?.();
		node.addEventListener('keydown', leave, true);
		editor.dom.addEventListener('focusin', focusin);
		editor.dom.addEventListener('focusout', focusout);
		editor.dom.addEventListener(QUIT, quit);
		editor.dom.addEventListener(WRITE, write);
		view = editor;
		return () => {
			clearTimeout(leaving);
			node.removeEventListener('keydown', leave, true);
			editor.dom.removeEventListener('focusin', focusin);
			editor.dom.removeEventListener('focusout', focusout);
			editor.dom.removeEventListener(QUIT, quit);
			editor.dom.removeEventListener(WRITE, write);
			editor.destroy();
			view = undefined;
		};
	}

	// What is stored changed (saved, undone, reloaded): show it, unless typing is going on.
	$effect(() => {
		const text = value;
		if (!view || view.hasFocus || view.state.doc.toString() === text) return;
		view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text }, annotations: shown.of(true) });
	});

	$effect(() => {
		if (focus && view && !view.hasFocus) view.focus();
	});
</script>

<div {@attach mount}></div>

<style>
	/* As tall as what it is in (the text scrolls inside, the mode bar under it), or as
	   its text where that has no set height. No outline when focused. */
	div,
	div :global(.cm-editor) {
		height: 100%;
	}
	div :global(.cm-editor.cm-focused) {
		outline: none;
	}
	/* The page's font, so headings and the rest read like the app (the live preview sizes them). */
	div :global(.cm-scroller) {
		font-family: inherit;
		line-height: 1.6;
	}
	/* The mode bar on the page's background, not CodeMirror's gray (opaque, should text
	   ever pass under it). */
	div :global(.cm-editor .cm-panels) {
		background: var(--bg);
		color: var(--text);
	}
	div :global(.cm-editor .cm-panels-bottom) {
		border-top-color: var(--border);
	}
	/* The selection in the theme's colors (CodeMirror's own is light gray, on a long selector). */
	div :global(.cm-editor .cm-selectionLayer .cm-selectionBackground) {
		background: var(--selected-row) !important;
	}
	/* A light gray cursor: vim's block (normal and visual mode; the letter shows on it) and
	   the line in insert mode. */
	div :global(.cm-editor .cm-fat-cursor) {
		background: var(--border-strong);
	}
	div :global(.cm-editor:not(.cm-focused) .cm-fat-cursor) {
		background: none;
		outline-color: var(--border-strong);
	}
	div :global(.cm-editor .cm-cursor) {
		border-left-color: var(--border-strong);
	}
</style>
