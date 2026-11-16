<script lang="ts">
	import type { TasksStore } from '../tasks.store.svelte';

	let {
		store,
		categories,
		defaultCategoryId
	}: {
		store: TasksStore;
		categories: { id: string; name: string }[];
		/** Pre-selected category, normally the active filter. */
		defaultCategoryId: string | null;
	} = $props();

	let title = $state('');
	let categoryId = $state('');
	let saving = $state(false);

	$effect(() => {
		categoryId = defaultCategoryId ?? '';
	});

	async function submit(event: SubmitEvent) {
		event.preventDefault();
		const value = title.trim();
		if (!value || saving) return;
		saving = true;
		const created = await store.create({ title: value, categoryId: categoryId || null });
		saving = false;
		if (created) title = '';
	}
</script>

<form class="quick-add" onsubmit={submit}>
	<input class="field" placeholder="Add a task…" aria-label="New task title" bind:value={title} />
	<select class="field category" aria-label="Category for the new task" bind:value={categoryId}>
		<option value="">No category</option>
		{#each categories as category (category.id)}
			<option value={category.id}>{category.name}</option>
		{/each}
	</select>
	<button class="button primary" disabled={saving}>Add</button>
</form>

<style>
	.quick-add {
		display: flex;
		gap: 8px;
	}
	.category {
		width: auto;
		flex: none;
		max-width: 140px;
	}
	.button {
		padding-inline: 16px;
	}
	@media (max-width: 520px) {
		.quick-add {
			flex-wrap: wrap;
		}
		.quick-add input {
			flex-basis: 100%;
		}
		.category {
			flex: 1;
			max-width: none;
		}
	}
</style>
