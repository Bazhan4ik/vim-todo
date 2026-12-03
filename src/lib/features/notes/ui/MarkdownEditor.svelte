<script lang="ts">
	// A Markdown text editor with vim keys (CodeMirror 6 + @replit/codemirror-vim): normal,
	// insert and visual mode, the mode shown under the text. The Markdown is styled as it
	// is typed (headings, bold, ...); the text stays plain Markdown. Esc in normal mode
	// leaves the editor (`onblur`), so the page's keys take over again.
	//
	// Knows nothing about notes: it shows `value` while not focused, and reports what is
	// typed through `oninput`.
	import { history } from '@codemirror/commands';
	import { markdown } from '@codemirror/lang-markdown';
	import { defaultHighlightStyle, syntaxHighlighting } from '@codemirror/language';
	import { EditorState } from '@codemirror/state';
	import { drawSelection, EditorView } from '@codemirror/view';
	import { getCM, vim } from '@replit/codemirror-vim';
	import { untrack } from 'svelte';

	let {
		value,
		readOnly = false,
		focus = false,
		label,
		oninput,
		onfocus,
		onblur
	}: {
		/** The text to show; ignored while the editor has the focus (what is typed wins). */
		value: string;
		/** Nothing can be changed (moving and selecting still work). */
		readOnly?: boolean;
		/** Takes the focus when this becomes true. */
		focus?: boolean;
		label?: string;
		/** Called with the whole text after each change. */
		oninput?: (text: string) => void;
		onfocus?: () => void;
		onblur?: () => void;
	} = $props();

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
							history(),
							drawSelection(),
							markdown(),
							syntaxHighlighting(defaultHighlightStyle),
							EditorView.lineWrapping,
							EditorView.contentAttributes.of(label ? { 'aria-label': label } : {}),
							EditorState.readOnly.of(readOnly),
							// Read-only: vim's commands change the text directly, so refuse every change.
							EditorState.changeFilter.of(() => !readOnly),
							EditorView.updateListener.of((update) => {
								// Only typing: not `value` being shown (the effect below, never while focused).
								if (update.docChanged && update.view.hasFocus) oninput?.(update.state.doc.toString());
								if (update.focusChanged) (update.view.hasFocus ? onfocus : onblur)?.();
							})
						]
					})
				})
		);
		// Esc in normal mode leaves the editor; in insert or visual mode, halfway through a
		// command (`d`, `2`, `"a`) or in the `:` / `/` prompt it does what it does in vim.
		// Caught before the editor sees it, so the state is the one it was in.
		const leave = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || event.target !== editor.contentDOM) return;
			const state = getCM(editor)?.state.vim;
			if (!state || state.insertMode || state.visualMode) return;
			const input = state.inputState;
			const pending = input.operator || input.keyBuffer.length || input.prefixRepeat.length || input.motionRepeat.length || input.registerName;
			if (!pending) editor.contentDOM.blur();
		};
		node.addEventListener('keydown', leave, true);
		view = editor;
		return () => {
			node.removeEventListener('keydown', leave, true);
			editor.destroy();
			view = undefined;
		};
	}

	// What is stored changed (saved, undone, reloaded): show it, unless typing is going on.
	$effect(() => {
		const text = value;
		if (!view || view.hasFocus || view.state.doc.toString() === text) return;
		view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
	});

	$effect(() => {
		if (focus && view && !view.hasFocus) view.focus();
	});
</script>

<div {@attach mount}></div>
