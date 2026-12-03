<script lang="ts">
	// The note editor (`l` on a note), right of the list: two lines, like a task's details.
	// The title: `i` (or a click) edits it in place. The content (the Markdown after the
	// title): a Markdown editor with vim keys (MarkdownEditor), which `i` (or a click)
	// goes into, in normal mode; Esc in normal mode, or clicking away, leaves it. What is
	// typed is saved as it goes, and the whole stretch of editing is one undo step of the
	// page (inside the editor, `u` is the editor's own undo).
	import RenameInput from '#lib/features/tasks/ui/RenameInput.svelte';
	import { noteTitle, splitNote, type NoteLine } from '../format';
	import type { NotesStore } from '../notes.store.svelte';
	import type { Note } from '../types';
	import MarkdownEditor from './MarkdownEditor.svelte';

	/** Typing is saved after this long without a key. */
	const AUTOSAVE_MS = 1000;

	let {
		note,
		store,
		readOnly = false,
		cursorId = null,
		editingId = null,
		onpick,
		onedit,
		ondone
	}: {
		note: Note;
		store: NotesStore;
		/** On a device that can only view: the content can't be changed. */
		readOnly?: boolean;
		/** The editor line the cursor is on. */
		cursorId?: string | null;
		/** The editor line being edited. */
		editingId?: string | null;
		onpick?: (line: NoteLine) => void;
		onedit?: (line: NoteLine) => void;
		/** Called when editing a line ends. */
		ondone?: () => void;
	} = $props();

	const content = $derived(splitNote(note.body).content);

	/** What the editor holds while it has the focus. */
	let text = '';
	/** The content when editing started (for its undo step); null while not editing. */
	let before: string | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;

	function onfocus() {
		text = content;
		before = content;
	}

	function oninput(typed: string) {
		text = typed;
		clearTimeout(timer);
		timer = setTimeout(() => store.saveContent(note.id, text), AUTOSAVE_MS);
	}

	/** Editing ended: save what is left and record the undo step. */
	function finish() {
		if (before === null) return;
		clearTimeout(timer);
		if (text !== before) store.setContent(note.id, text, before);
		before = null;
	}

	function onblur() {
		finish();
		if (editingId === 'content') ondone?.();
	}

	// Closing the editor (or opening another note) while typing still saves it.
	$effect(() => finish);

	// On pointerup, not pointerdown: the browser moves focus on mousedown, which would
	// take it straight away from the editor that pointerdown opened.
	function pointer(line: NoteLine) {
		if (editingId === line) return;
		onpick?.(line);
		onedit?.(line);
	}

	function scrollIntoView(node: HTMLElement) {
		node.scrollIntoView({ block: 'nearest' });
	}
</script>

<aside aria-label="Note">
	<ul>
		<li
			class="line title"
			class:cursor={cursorId === 'title'}
			onpointerup={() => pointer('title')}
			{@attach cursorId === 'title' && scrollIntoView}
		>
			<h2>
				{#if editingId === 'title'}
					<RenameInput value={noteTitle(note.body)} label="Title" onsave={(title) => store.rename(note.id, title)} ondone={() => ondone?.()} />
				{:else}
					{noteTitle(note.body)}
				{/if}
			</h2>
		</li>
		<li class="line" class:cursor={cursorId === 'content'} onpointerup={() => pointer('content')}>
			<MarkdownEditor
				value={content}
				{readOnly}
				focus={editingId === 'content'}
				label="Content"
				{oninput}
				{onfocus}
				{onblur}
			/>
		</li>
	</ul>
</aside>

<style>
	/* As the task details (tasks/ui/details/TaskDetails.svelte). */
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 4px;
	}
	.line {
		padding: 9px 12px;
		border-radius: var(--radius);
		cursor: text;
	}
	.line.cursor {
		background: var(--cursor-row);
	}
	.title {
		margin-bottom: 6px;
	}
	h2 {
		font-size: 20px;
		font-weight: 650;
		line-height: 1.35;
		letter-spacing: -0.01em;
		overflow-wrap: anywhere;
	}
</style>
