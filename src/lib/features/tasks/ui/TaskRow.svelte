<script lang="ts">
	import type { Snippet } from 'svelte';
	import { dragHandle } from 'svelte-dnd-action';
	import { formatWhen } from '#lib/core/time.ts';
	import type { TasksStore } from '../tasks.store.svelte';
	import { showsSubtasks } from '../outline';
	import type { Task } from '../types';
	import RenameInput from './RenameInput.svelte';

	let {
		task,
		store,
		categories,
		now,
		tz,
		cursorId = null,
		selectedIds,
		renamingId = null,
		onrenamed,
		note
	}: {
		task: Task;
		store: TasksStore;
		categories: { id: string; name: string }[];
		now: number | null;
		tz: string;
		/** The focused line; highlights a subtask when it is one of this task's. */
		cursorId?: string | null;
		/** Selected lines; highlights this task's subtasks that are among them. */
		selectedIds?: ReadonlySet<string>;
		/** The line (this task or one of its subtasks) whose title is being edited. */
		renamingId?: string | null;
		onrenamed?: () => void;
		note?: Snippet<[Task]>;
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

	function renameSubtask(id: string, title: string) {
		store.update(task.id, {
			subtasks: task.subtasks.map((s) => (s.id === id ? { ...s, title } : s))
		});
	}

	function scrollIntoView(node: HTMLElement) {
		node.scrollIntoView({ block: 'nearest' });
	}
</script>

<div class="row" class:done={task.done} data-line={task.id}>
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
			<span class="title">
				{#if renamingId === task.id}
					<RenameInput
						value={task.title}
						label="Title"
						onsave={(title) => store.update(task.id, { title })}
						ondone={onrenamed}
					/>
				{:else}
					{task.title}
				{/if}
			</span>
			<span class="meta">
				{#if task.subtasks.length && !showsSubtasks(task)}
					<span>{subtasksDone}/{task.subtasks.length}</span>
				{/if}
				{#if categoryName}<span class="tag">{categoryName}</span>{/if}
				{#if due}<span class:overdue={due.overdue}>{due.label}</span>{/if}
			</span>
		</div>

		{#if showsSubtasks(task)}
			{@render note?.(task)}
			{#if task.description}
				<p class="description">{task.description}</p>
			{/if}
			{#if task.subtasks.length}
				<ul class="subtasks">
					{#each task.subtasks as sub (sub.id)}
						<li
							class:checked={sub.done}
							class:cursor={cursorId === sub.id}
							class:selected={selectedIds?.has(sub.id)}
							data-line={sub.id}
							{@attach cursorId === sub.id && scrollIntoView}
						>
							<label>
								<input
									type="checkbox"
									class="check small"
									checked={sub.done}
									onchange={(e) => toggleSubtask(sub.id, e.currentTarget.checked)}
								/>
								<span class="sub-title">
									{#if renamingId === sub.id}
										<RenameInput
											value={sub.title}
											label="Subtask title"
											onsave={(title) => renameSubtask(sub.id, title)}
											ondone={onrenamed}
										/>
									{:else}
										{sub.title}
									{/if}
								</span>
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
	.subtasks li {
		margin-inline: -6px;
		padding-inline: 6px;
		border-radius: 4px;
	}
	.subtasks li.cursor {
		background: var(--cursor-row);
	}
	.subtasks li.selected {
		background: var(--selected-row);
	}
	.sub-title {
		flex: 1;
		min-width: 0;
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
