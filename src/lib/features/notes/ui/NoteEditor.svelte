<script lang="ts">
	// The note editor (`l` on a note), right of the list: two lines, like a task's details.
	// The title: `i` (or a click) edits it in place. The content (the Markdown after the
	// title): a plain text box with no frame, which `i` (or a click) types into; Esc,
	// Ctrl/Cmd+Enter or clicking away stops. What is typed is saved as it goes, and the
	// whole stretch of typing is one undo step.
	import RenameInput from '#lib/features/tasks/ui/RenameInput.svelte';
	import { noteTitle, splitNote, type NoteLine } from '../format';
	import type { NotesStore } from '../notes.store.svelte';
	import type { Note } from '../types';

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
		/** On a device that can only view: the content can't be typed into. */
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

	let area = $state<HTMLTextAreaElement>();
	let text = $state('');
	/** The content when typing started (for its undo step); null while not typing. */
	let before: string | null = null;
	let timer: ReturnType<typeof setTimeout> | undefined;

	// The saved content, except while typing: a save landing then would undo the keys typed since.
	$effect.pre(() => {
		const saved = content;
		if (before === null) text = saved;
	});

	// `i` / Enter on the content line: type at its end.
	$effect(() => {
		if (editingId !== 'content' || !area || document.activeElement === area) return;
		area.focus();
		area.setSelectionRange(area.value.length, area.value.length);
	});

	function onfocus() {
		before = text;
	}

	function oninput() {
		clearTimeout(timer);
		timer = setTimeout(() => store.saveContent(note.id, text), AUTOSAVE_MS);
	}

	/** Typing ended: save what is left and record the undo step. */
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

	function onkeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) {
		if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
			event.preventDefault();
			event.currentTarget.blur();
		}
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
			<textarea
				bind:this={area}
				bind:value={text}
				aria-label="Content"
				placeholder="Write here. Markdown works: **bold**, ## headings, - lists"
				readonly={readOnly}
				{onfocus}
				{oninput}
				{onblur}
				{onkeydown}
			></textarea>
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
	/* Just the text, as if it were part of the page: no box, no frame, no handle. */
	textarea {
		display: block;
		width: 100%;
		min-height: 12lh;
		margin: 0;
		padding: 0;
		font: inherit;
		line-height: 1.6;
		color: inherit;
		overflow-wrap: anywhere;
		background: none;
		border: 0;
		outline: none;
		resize: none;
		field-sizing: content;
	}
	textarea::placeholder {
		color: var(--text-3);
	}
</style>
