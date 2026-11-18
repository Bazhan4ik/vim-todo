<script lang="ts">
	// The draggable list. Other features plug into each row through the `note` and
	// `actions` snippets, and can drive a keyboard cursor through `cursorId` /
	// `renamingId` / `draft`, so this component knows nothing about importance, Claude
	// or vim.
	import type { Snippet } from 'svelte';
	import { flip } from 'svelte/animate';
	import { dragHandleZone, type DndEvent } from 'svelte-dnd-action';
	import type { TasksStore } from '../tasks.store.svelte';
	import type { Task, TaskCreate } from '../types';
	import DraftRow from './DraftRow.svelte';
	import TaskRow from './TaskRow.svelte';

	let {
		tasks,
		store,
		categories,
		now,
		tz,
		note,
		actions,
		cursorId = null,
		renamingId = null,
		onpick,
		onrenamed,
		draft = null,
		draftDefaults,
		ondraftdone,
		empty
	}: {
		/** The tasks to show, already filtered, in display order. */
		tasks: Task[];
		store: TasksStore;
		categories: { id: string; name: string }[];
		now: number | null;
		tz: string;
		/** Rendered under a task's title (e.g. the importance note). */
		note?: Snippet<[Task]>;
		/** Rendered in the footer of the expanded editor (e.g. "Get me started"). */
		actions?: Snippet<[Task]>;
		/** The row shown as focused (slightly highlighted and kept scrolled into view). */
		cursorId?: string | null;
		/** The row whose title is an input, with the text selected. */
		renamingId?: string | null;
		/** Called when the user clicks a row. */
		onpick?: (id: string) => void;
		/** Called when inline title editing ends (saved or cancelled). */
		onrenamed?: () => void;
		/**
		 * Show a placeholder row for a new task next to `anchorId` (or at the top when
		 * the anchor is null or not on screen).
		 */
		draft?: { anchorId: string | null; side: 'above' | 'below' } | null;
		/** Extra fields for tasks created from the draft (e.g. the active category). */
		draftDefaults?: Omit<TaskCreate, 'title'>;
		/** Called when the draft is saved (with the new task) or cancelled (null). */
		ondraftdone?: (task: Task | null) => void;
		/** Shown instead of the list when there are no tasks and no draft. */
		empty?: Snippet;
	} = $props();

	const FLIP_MS = 150;

	// While a drag is in progress the library owns the order.
	let dragOrder = $state<Task[] | null>(null);
	let expandedId = $state<string | null>(null);
	const items = $derived(dragOrder ?? tasks);

	function consider(event: CustomEvent<DndEvent<Task>>) {
		dragOrder = event.detail.items;
	}

	function finalize(event: CustomEvent<DndEvent<Task>>) {
		const ids = event.detail.items.map((t) => t.id);
		dragOrder = null;
		store.reorder(ids);
	}

	// The draft is rendered inside its anchor's <li> so the drag zone's children stay
	// one-to-one with `items`.
	const draftAt = $derived.by(() => {
		if (!draft || items.length === 0) return null;
		if (draft.anchorId && items.some((t) => t.id === draft.anchorId))
			return { anchorId: draft.anchorId, side: draft.side };
		return { anchorId: items[0].id, side: 'above' as const };
	});

	function scrollIntoView(node: HTMLElement) {
		node.scrollIntoView({ block: 'nearest' });
	}
</script>

{#snippet draftRow(position: { anchorId: string; side: 'above' | 'below' } | null)}
	<div class="draft {position?.side ?? ''}" {@attach scrollIntoView}>
		<DraftRow {store} {position} defaults={draftDefaults} ondone={(task) => ondraftdone?.(task)} />
	</div>
{/snippet}

{#if items.length === 0 && draft}
	<ul class="list"><li>{@render draftRow(null)}</li></ul>
{:else if items.length === 0}
	{#if empty}{@render empty()}{:else}<p class="empty">Nothing here yet.</p>{/if}
{:else}
	<ul
		class="list"
		use:dragHandleZone={{ items, flipDurationMs: FLIP_MS, dropTargetStyle: {} }}
		onconsider={consider}
		onfinalize={finalize}
	>
		{#each items as task (task.id)}
			<li
				animate:flip={{ duration: FLIP_MS }}
				class:cursor={cursorId === task.id && !draft}
				onpointerdown={() => onpick?.(task.id)}
				{@attach cursorId === task.id && scrollIntoView}
			>
				{#if draftAt?.anchorId === task.id && draftAt.side === 'above'}
					{@render draftRow(draftAt)}
				{/if}
				<TaskRow
					{task}
					{store}
					{categories}
					{now}
					{tz}
					{note}
					{actions}
					expanded={expandedId === task.id}
					renaming={renamingId === task.id}
					{onrenamed}
					ontoggle={() => (expandedId = expandedId === task.id ? null : task.id)}
				/>
				{#if draftAt?.anchorId === task.id && draftAt.side === 'below'}
					{@render draftRow(draftAt)}
				{/if}
			</li>
		{/each}
	</ul>
{/if}

<style>
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	li {
		border-bottom: 1px solid var(--border);
		background: var(--surface);
	}
	li.cursor {
		background: var(--cursor-row);
	}
	.draft {
		overflow: hidden;
		border-radius: var(--radius);
	}
	.draft.above {
		border-bottom: 1px solid var(--border);
		border-radius: 0;
	}
	li:first-child > .draft.above {
		border-radius: var(--radius) var(--radius) 0 0;
	}
	.draft.below {
		border-top: 1px solid var(--border);
		border-radius: 0;
	}
	li:last-child > .draft.below {
		border-radius: 0 0 var(--radius) var(--radius);
	}
	li:first-child {
		border-radius: var(--radius) var(--radius) 0 0;
	}
	li:last-child {
		border-bottom: 0;
		border-radius: 0 0 var(--radius) var(--radius);
	}
	.empty {
		padding: 40px 0;
		text-align: center;
		color: var(--text-3);
	}
</style>
