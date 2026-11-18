<script lang="ts">
	// The draggable list. Other features plug into each row through the `note` and
	// `actions` snippets, and can drive a keyboard cursor through `cursorId` /
	// `renamingId`, so this component knows nothing about importance, Claude or vim.
	import type { Snippet } from 'svelte';
	import { flip } from 'svelte/animate';
	import { dragHandleZone, type DndEvent } from 'svelte-dnd-action';
	import type { TasksStore } from '../tasks.store.svelte';
	import type { Task } from '../types';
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
		onrenamed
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

	function scrollIntoView(node: HTMLElement) {
		node.scrollIntoView({ block: 'nearest' });
	}
</script>

{#if items.length === 0}
	<p class="empty">Nothing here yet.</p>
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
				class:cursor={cursorId === task.id}
				onpointerdown={() => onpick?.(task.id)}
				{@attach cursorId === task.id && scrollIntoView}
			>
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
