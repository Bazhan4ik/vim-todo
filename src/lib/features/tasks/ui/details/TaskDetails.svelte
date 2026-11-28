<script lang="ts">
	// The details pane of a task or one of its subtasks: the title, then each of its
	// properties (see properties.ts), one line each, top to bottom (`detailLines`).
	// Subtasks have fewer properties. A cursor moves over the lines like in the list;
	// clicking a line starts editing it.
	import type { Snippet } from 'svelte';
	import { keysFor, propertyDef, type DetailLine, type PropertyKey } from '../../properties';
	import type { TasksStore } from '../../tasks.store.svelte';
	import type { Task } from '../../types';
	import RenameInput from '../RenameInput.svelte';
	import { EDITORS } from './editors';

	let {
		task,
		subtaskId = null,
		store,
		cursorId = null,
		editingId = null,
		onpick,
		onedit,
		ondone,
		note
	}: {
		task: Task;
		/** Show this subtask of `task` instead of the task itself. */
		subtaskId?: string | null;
		store: TasksStore;
		/** The details line the cursor is on. */
		cursorId?: string | null;
		/** The details line being edited. */
		editingId?: string | null;
		onpick?: (line: DetailLine) => void;
		onedit?: (line: DetailLine) => void;
		/** Called when editing a line ends. */
		ondone?: () => void;
		/** Shown under a task's title while it is not done (e.g. the importance note). */
		note?: Snippet<[Task]>;
	} = $props();

	const subtask = $derived(subtaskId ? (task.subtasks.find((s) => s.id === subtaskId) ?? null) : null);
	const item = $derived(subtask ?? task);
	const keys = $derived(keysFor(subtask ? 'subtask' : 'task'));
	const values = $derived(item.properties as Record<string, unknown>);

	function rename(title: string) {
		if (subtask) store.renameSubtask(task.id, subtask.id, title);
		else store.rename(task.id, title);
	}

	function save(key: PropertyKey, value: unknown) {
		if (subtask) store.setSubtaskProperty(task.id, subtask.id, key as 'note', value as string);
		else store.setProperty(task.id, key, value as never);
	}

	// On pointerup, not pointerdown: the browser moves focus on mousedown, which would
	// take it straight away from the editor that pointerdown opened.
	function pointer(line: DetailLine) {
		if (editingId === line) return;
		onpick?.(line);
		onedit?.(line);
	}

	function scrollIntoView(node: HTMLElement) {
		node.scrollIntoView({ block: 'nearest' });
	}
</script>

<aside aria-label="{subtask ? 'Subtask' : 'Task'} details">
	<ul>
		<li
			class="line title"
			class:cursor={cursorId === 'title'}
			onpointerup={() => pointer('title')}
			{@attach cursorId === 'title' && scrollIntoView}
		>
			{#if subtask}<span class="parent">{task.title}</span>{/if}
			<h2 class:done={item.done}>
				{#if editingId === 'title'}
					<RenameInput value={item.title} label="Title" onsave={rename} ondone={() => ondone?.()} />
				{:else}
					{item.title}
				{/if}
			</h2>
			{#if !subtask && !task.done}{@render note?.(task)}{/if}
		</li>

		{#each keys as key (key)}
			{@const def = propertyDef(key)}
			{@const Editor = EDITORS[def.kind].Editor}
			<li
				class="line"
				class:cursor={cursorId === key}
				onpointerup={() => pointer(key)}
				{@attach cursorId === key && scrollIntoView}
			>
				<Editor
					{def}
					value={values[key]}
					editing={editingId === key}
					onsave={(value) => save(key, value)}
					ondone={() => ondone?.()}
				/>
			</li>
		{/each}
	</ul>

	<p class="hint">
		<kbd>j</kbd> <kbd>k</kbd> move · <kbd>i</kbd> edit · <kbd>dd</kbd> clear · <kbd>h</kbd> back to the list
	</p>
</aside>

<style>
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
	.parent {
		display: block;
		margin-bottom: 2px;
		font-size: 12px;
		color: var(--text-3);
		overflow-wrap: anywhere;
	}
	h2 {
		font-size: 20px;
		font-weight: 650;
		line-height: 1.35;
		letter-spacing: -0.01em;
		overflow-wrap: anywhere;
	}
	h2.done {
		color: var(--text-3);
	}
	.hint {
		margin-top: 18px;
		padding: 0 12px;
		font-size: 12px;
		color: var(--text-3);
	}
	kbd {
		font: inherit;
		font-weight: 600;
		color: var(--text-2);
	}
</style>
