<script lang="ts">
	// A placeholder row for a task being written: laid out like TaskRow, but the title
	// is an input that is focused on mount. Enter saves, Escape (or leaving it empty)
	// cancels; leaving it with text in it saves, so nothing typed is lost.
	import type { TasksStore } from '../tasks.store.svelte';
	import type { Task, TaskCreate, TaskPosition } from '../types';

	let {
		store,
		position,
		defaults,
		ondone
	}: {
		store: TasksStore;
		/** Where the task goes; null = top of the list. */
		position: TaskPosition | null;
		/** Extra fields for the new task (e.g. the active category). */
		defaults?: Omit<TaskCreate, 'title'>;
		/** Called once, with the new task or null if cancelled or the save failed. */
		ondone: (task: Task | null) => void;
	} = $props();

	let saving = $state(false);
	let finished = false;

	async function finish(input: HTMLInputElement, save: boolean) {
		if (finished) return;
		finished = true;
		const title = input.value.trim();
		if (!save || !title) return ondone(null);
		saving = true;
		ondone(await store.create({ ...defaults, title, ...(position && { position }) }));
	}

	function onkeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (event.key === 'Enter') finish(event.currentTarget, true);
		else if (event.key === 'Escape') finish(event.currentTarget, false);
	}
</script>

<div class="row">
	<span class="handle" aria-hidden="true"></span>
	<input type="checkbox" class="check" disabled aria-hidden="true" tabindex="-1" />
	<input
		class="title"
		placeholder="New task"
		maxlength="300"
		aria-label="New task title"
		disabled={saving}
		{onkeydown}
		onblur={(e) => finish(e.currentTarget, true)}
		{@attach (input) => input.focus()}
	/>
</div>

<style>
	/* Same box as TaskRow so the list doesn't shift when the task is saved. */
	.row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 11px 14px 11px 6px;
		background: var(--cursor-row);
	}
	.handle {
		flex: none;
		width: 18px;
		height: 21px;
	}
	.check {
		margin-top: 2.5px;
		opacity: 0.6;
	}
	.title {
		flex: 1;
		min-width: 0;
		margin: -1px -5px;
		padding: 0 4px;
		font-weight: 500;
		line-height: 1.5;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		border-radius: 4px;
		outline: none;
	}
	.title::placeholder {
		color: var(--text-3);
		font-weight: 400;
	}
</style>
