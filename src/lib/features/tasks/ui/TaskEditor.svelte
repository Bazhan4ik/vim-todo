<script lang="ts">
	// Inline editor shown when a task row is expanded. Every field saves on change
	// (i.e. when you leave it or press Enter); there is no Save button.
	import type { Snippet } from 'svelte';
	import { ESTIMATE_OPTIONS } from '../due';
	import type { TasksStore } from '../tasks.store.svelte';
	import { emptyProperties } from '../properties';
	import { newId, type Task } from '../types';

	let {
		task,
		store,
		categories,
		actions,
		onclose
	}: {
		task: Task;
		store: TasksStore;
		categories: { id: string; name: string }[];
		actions?: Snippet<[Task]>;
		onclose: () => void;
	} = $props();

	let newSubtask = $state('');
	const due = $derived({ date: task.properties.dueDate ?? '', time: task.properties.dueTime ?? '' });

	function saveTitle(event: Event & { currentTarget: HTMLInputElement }) {
		const value = event.currentTarget.value.trim();
		if (value) store.update(task.id, { title: value });
		else event.currentTarget.value = task.title;
	}

	function saveSubtasks(subtasks: Task['subtasks']) {
		store.update(task.id, { subtasks });
	}

	function renameSubtask(id: string, input: HTMLInputElement) {
		const value = input.value.trim();
		if (!value) return removeSubtask(id);
		saveSubtasks(task.subtasks.map((s) => (s.id === id ? { ...s, title: value } : s)));
	}

	function removeSubtask(id: string) {
		saveSubtasks(task.subtasks.filter((s) => s.id !== id));
	}

	function addSubtask(event: SubmitEvent) {
		event.preventDefault();
		const value = newSubtask.trim();
		if (!value) return;
		saveSubtasks([...task.subtasks, { id: newId(), title: value, done: false, properties: emptyProperties('subtask') }]);
		newSubtask = '';
	}

	function blurOnEnter(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (event.key === 'Enter') event.currentTarget.blur();
	}
</script>

<div class="editor">
	<div>
		<label class="label" for="title-{task.id}">Title</label>
		<input
			id="title-{task.id}"
			class="field"
			value={task.title}
			onchange={saveTitle}
			onkeydown={blurOnEnter}
		/>
	</div>

	<div>
		<label class="label" for="steps-{task.id}">First steps</label>
		<textarea
			id="steps-{task.id}"
			class="field"
			rows="3"
			placeholder="How would you start? e.g. research the definition of culture, pick one point to discuss"
			value={task.description}
			onchange={(e) => store.update(task.id, { description: e.currentTarget.value })}
		></textarea>
	</div>

	<div>
		<span class="label">Subtasks</span>
		<ul class="subtasks">
			{#each task.subtasks as sub (sub.id)}
				<li>
					<input
						type="checkbox"
						class="check small"
						checked={sub.done}
						aria-label="Mark {sub.title} as done"
						onchange={(e) =>
							saveSubtasks(
								task.subtasks.map((s) =>
									s.id === sub.id ? { ...s, done: e.currentTarget.checked } : s
								)
							)}
					/>
					<input
						class="subtask-title"
						class:checked={sub.done}
						value={sub.title}
						aria-label="Subtask title"
						onchange={(e) => renameSubtask(sub.id, e.currentTarget)}
						onkeydown={blurOnEnter}
					/>
					<button
						type="button"
						class="remove"
						aria-label="Remove subtask {sub.title}"
						onclick={() => removeSubtask(sub.id)}>×</button
					>
				</li>
			{/each}
		</ul>
		<form class="add-subtask" onsubmit={addSubtask}>
			<input class="field" placeholder="Add a subtask…" aria-label="New subtask" bind:value={newSubtask} />
		</form>
	</div>

	<div class="grid">
		<div>
			<label class="label" for="category-{task.id}">Category</label>
			<select
				id="category-{task.id}"
				class="field"
				value={task.categoryId ?? ''}
				onchange={(e) => store.update(task.id, { categoryId: e.currentTarget.value || null })}
			>
				<option value="">None</option>
				{#each categories as category (category.id)}
					<option value={category.id}>{category.name}</option>
				{/each}
			</select>
		</div>
		<div>
			<label class="label" for="due-{task.id}">Due date</label>
			<input
				id="due-{task.id}"
				type="date"
				class="field"
				value={due.date}
				onchange={(e) => store.setProperty(task.id, 'dueDate', e.currentTarget.value || null)}
			/>
		</div>
		<div>
			<label class="label" for="time-{task.id}">Due time <span class="optional">optional</span></label>
			<input
				id="time-{task.id}"
				type="time"
				class="field"
				value={due.time}
				disabled={!due.date}
				onchange={(e) => store.setProperty(task.id, 'dueTime', e.currentTarget.value || null)}
			/>
		</div>
		<div>
			<label class="label" for="estimate-{task.id}">Time needed</label>
			<select
				id="estimate-{task.id}"
				class="field"
				value={task.estimateMinutes ?? ''}
				onchange={(e) =>
					store.update(task.id, {
						estimateMinutes: e.currentTarget.value ? Number(e.currentTarget.value) : null
					})}
			>
				<option value="">Not set (1 hour)</option>
				{#each ESTIMATE_OPTIONS as option (option.minutes)}
					<option value={option.minutes}>{option.label}</option>
				{/each}
			</select>
		</div>
	</div>

	<div class="footer">
		<div class="actions">{@render actions?.(task)}</div>
		<div class="actions">
			<button type="button" class="button quiet danger" onclick={() => store.remove(task.id)}>
				Delete
			</button>
			<button type="button" class="button" onclick={onclose}>Close</button>
		</div>
	</div>
</div>

<style>
	.editor {
		display: grid;
		gap: 14px;
		margin: 10px 0 4px;
	}
	.subtasks {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.subtasks li {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 2px 0;
	}
	.subtask-title {
		flex: 1;
		min-width: 0;
		padding: 3px 6px;
		margin-left: -6px;
		background: none;
		border: 1px solid transparent;
		border-radius: 5px;
		font-size: 13px;
	}
	.subtask-title:hover {
		border-color: var(--border);
	}
	.subtask-title:focus {
		outline: none;
		border-color: var(--text-2);
		background: var(--surface);
	}
	.subtask-title.checked {
		color: var(--text-3);
	}
	.remove {
		flex: none;
		width: 24px;
		height: 24px;
		border-radius: 5px;
		color: var(--text-3);
		font-size: 16px;
		line-height: 1;
	}
	.remove:hover {
		background: var(--hover);
		color: var(--danger);
	}
	.add-subtask {
		margin-top: 4px;
	}
	.add-subtask .field {
		font-size: 13px;
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: 10px;
	}
	.optional {
		font-weight: 400;
		color: var(--text-3);
	}
	.footer {
		display: flex;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 8px;
	}
	.actions {
		display: flex;
		gap: 8px;
	}
	@media (max-width: 620px) {
		.grid {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
