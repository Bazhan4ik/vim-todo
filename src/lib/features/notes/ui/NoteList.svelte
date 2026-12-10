<script lang="ts">
	// The Notes tab's list: one line per note, its title (the first line of its Markdown).
	// Like the task list, a keyboard cursor drives it through `cursorId` / `selectedIds` /
	// `draft` / `lineNumber`; it knows nothing about vim.
	import type { Snippet } from 'svelte';
	import Highlight from '#lib/core/ui/Highlight.svelte';
	import LineNumber from '#lib/core/ui/LineNumber.svelte';
	import DraftRow from '#lib/features/tasks/ui/DraftRow.svelte';
	import { noteTitle } from '../format';
	import type { NotesStore } from '../notes.store.svelte';
	import type { Note } from '../types';

	let {
		notes,
		store,
		cursorId = null,
		lineNumber,
		selectedIds,
		draft = false,
		onpick,
		ondraftdone,
		highlight = null,
		empty
	}: {
		/** What to show, in order. */
		notes: Note[];
		store: NotesStore;
		cursorId?: string | null;
		/** The number shown left of a line, if any. */
		lineNumber?: (id: string) => number | undefined;
		selectedIds?: ReadonlySet<string>;
		/** A row for a new note's title, at the top (new notes go first). */
		draft?: boolean;
		onpick?: (id: string) => void;
		/** Called when the new-note row is saved (with the new note's id) or cancelled (null). */
		ondraftdone?: (id: string | null) => void;
		/** Shown instead of the list when there are no notes and no draft. */
		empty?: Snippet;
		/** What a search found (`/`): marked wherever it is in a note's title. */
		highlight?: string | null;
	} = $props();
</script>

{#if notes.length === 0 && !draft}
	{#if empty}{@render empty()}{:else}<p class="empty">No notes yet.</p>{/if}
{:else}
	<ul class="list">
		{#if draft}
			<li>
				<DraftRow save={(title) => store.create(title)} ondone={(id) => ondraftdone?.(id)} hint="New note's title" />
			</li>
		{/if}
		{#each notes as note (note.id)}
			<li
				class:cursor={cursorId === note.id && !draft}
				class:selected={selectedIds?.has(note.id)}
				onpointerdown={() => onpick?.(note.id)}
			>
				<div class="row" data-line={note.id}>
					<LineNumber n={lineNumber?.(note.id)} current={cursorId === note.id} />
					<span class="title"><Highlight text={noteTitle(note.body)} query={highlight} /></span>
				</div>
			</li>
		{/each}
	</ul>
{/if}

<style>
	/* As the task list (tasks/ui/TaskList.svelte), line numbers in its left gutter included. */
	.list {
		position: relative;
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 2px;
		/* Still the taller lines, not the task list's (app.css): the draft row (DraftRow) follows these. */
		--line: 39px;
		--line-radius: var(--radius);
	}
	li {
		border-radius: var(--radius);
	}
	li.cursor {
		background: var(--cursor-row);
	}
	li.selected {
		background: var(--selected-row);
	}
	/* The same box and text as a task row, without the box to tick. */
	.row {
		padding: 9px 12px;
	}
	.title {
		font-weight: 500;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	.empty {
		padding: 40px 0;
		text-align: center;
		color: var(--text-3);
	}
</style>
