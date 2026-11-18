<script lang="ts">
	import type { Snippet } from 'svelte';
	import { dragHandle } from 'svelte-dnd-action';
	import { formatWhen } from '#lib/core/time.ts';
	import type { TasksStore } from '../tasks.store.svelte';
	import type { Task } from '../types';
	import TaskEditor from './TaskEditor.svelte';

	let {
		task,
		store,
		categories,
		now,
		tz,
		expanded,
		ontoggle,
		renaming = false,
		onrenamed,
		note,
		actions
	}: {
		task: Task;
		store: TasksStore;
		categories: { id: string; name: string }[];
		now: number | null;
		tz: string;
		expanded: boolean;
		ontoggle: () => void;
		/** Show the title as a focused input with its text selected. */
		renaming?: boolean;
		onrenamed?: () => void;
		note?: Snippet<[Task]>;
		actions?: Snippet<[Task]>;
	} = $props();

	const categoryName = $derived(categories.find((c) => c.id === task.categoryId)?.name ?? null);
	const due = $derived.by(() => {
		if (!task.dueAt || now === null) return null;
		const ms = Date.parse(task.dueAt);
		return { label: formatWhen(ms, now, tz, task.dueAllDay), overdue: ms < now && !task.done };
	});
	const subtasksDone = $derived(task.subtasks.filter((s) => s.done).length);

	function toggleSubtask(id: string, done: boolean) {
		store.update(task.id, {
			subtasks: task.subtasks.map((s) => (s.id === id ? { ...s, done } : s))
		});
	}

	// Inline title editing: Enter or leaving the field saves, Escape cancels.
	let renameDone = false;

	function startRename(input: HTMLInputElement) {
		renameDone = false;
		input.focus();
		input.select();
	}

	function finishRename(input: HTMLInputElement, save: boolean) {
		if (renameDone) return;
		renameDone = true;
		const value = input.value.trim();
		if (save && value && value !== task.title) store.update(task.id, { title: value });
		onrenamed?.();
	}

	function renameKeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (event.key === 'Enter') finishRename(event.currentTarget, true);
		else if (event.key === 'Escape') finishRename(event.currentTarget, false);
	}
</script>

<div class="row" class:done={task.done}>
	<span class="handle" use:dragHandle aria-label="Drag to reorder {task.title}">
		<svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true">
			<circle cx="2" cy="3" r="1.3" /><circle cx="8" cy="3" r="1.3" />
			<circle cx="2" cy="8" r="1.3" /><circle cx="8" cy="8" r="1.3" />
			<circle cx="2" cy="13" r="1.3" /><circle cx="8" cy="13" r="1.3" />
		</svg>
	</span>

	<input
		type="checkbox"
		class="check"
		checked={task.done}
		aria-label="Mark {task.title} as {task.done ? 'not done' : 'done'}"
		onchange={(e) => store.update(task.id, { done: e.currentTarget.checked })}
	/>

	<div class="body">
		<div class="head">
			{#if renaming}
				<input
					class="title rename"
					value={task.title}
					maxlength="300"
					aria-label="Title"
					onkeydown={renameKeydown}
					onblur={(e) => finishRename(e.currentTarget, true)}
					{@attach startRename}
				/>
			{:else}
				<button type="button" class="title" aria-expanded={expanded} onclick={ontoggle}>
					{task.title}
				</button>
			{/if}
			<span class="meta">
				{#if task.subtasks.length && (task.done || expanded)}
					<span>{subtasksDone}/{task.subtasks.length}</span>
				{/if}
				{#if categoryName}<span class="tag">{categoryName}</span>{/if}
				{#if due}<span class:overdue={due.overdue}>{due.label}</span>{/if}
			</span>
		</div>

		{#if !task.done || expanded}
			{@render note?.(task)}
		{/if}

		{#if expanded}
			<TaskEditor {task} {store} {categories} {actions} onclose={ontoggle} />
		{:else if !task.done}
			{#if task.description}
				<p class="description">{task.description}</p>
			{/if}
			{#if task.subtasks.length}
				<ul class="subtasks">
					{#each task.subtasks as sub (sub.id)}
						<li class:checked={sub.done}>
							<label>
								<input
									type="checkbox"
									class="check small"
									checked={sub.done}
									onchange={(e) => toggleSubtask(sub.id, e.currentTarget.checked)}
								/>
								<span>{sub.title}</span>
							</label>
						</li>
					{/each}
				</ul>
			{/if}
		{/if}
	</div>
</div>

<style>
	.row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 11px 14px 11px 6px;
	}
	.handle {
		flex: none;
		display: grid;
		place-items: center;
		width: 18px;
		height: 21px;
		fill: var(--text-3);
		opacity: 0.45;
		cursor: grab;
		touch-action: none;
	}
	.row:hover .handle,
	.handle:focus-visible {
		opacity: 1;
	}
	.row > .check {
		margin-top: 2.5px;
	}
	.body {
		flex: 1;
		min-width: 0;
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}
	.title {
		flex: 1;
		min-width: 0;
		text-align: left;
		font-weight: 500;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	.rename {
		margin: -1px -5px;
		padding: 0 4px;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		border-radius: 4px;
		outline: none;
	}
	.meta {
		flex: none;
		display: flex;
		align-items: baseline;
		gap: 10px;
		font-size: 12px;
		color: var(--text-2);
		white-space: nowrap;
	}
	.tag {
		padding: 1px 7px;
		border: 1px solid var(--border);
		border-radius: 999px;
		font-size: 11.5px;
	}
	.overdue {
		color: var(--danger);
	}
	.description {
		margin-top: 2px;
		font-size: 13px;
		color: var(--text-2);
		white-space: pre-line;
		overflow-wrap: anywhere;
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	.subtasks {
		list-style: none;
		margin: 6px 0 0;
		padding: 0;
		display: grid;
		gap: 4px;
	}
	.subtasks label {
		display: flex;
		align-items: flex-start;
		gap: 8px;
		font-size: 13px;
		cursor: pointer;
	}
	.subtasks .check {
		margin-top: 2.5px;
	}
	.subtasks .checked {
		color: var(--text-3);
	}

	/* Finished tasks stay in the list, just quieter. */
	.done .title,
	.done .meta {
		color: var(--text-3);
		font-weight: 400;
	}
	.done .tag {
		border-color: var(--border);
	}
	.done > .check:checked {
		background: var(--text-3);
		border-color: var(--text-3);
	}

	@media (max-width: 520px) {
		.head {
			flex-direction: column;
			gap: 2px;
		}
	}
</style>
