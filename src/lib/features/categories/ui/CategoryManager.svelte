<script lang="ts">
	// Add / rename / delete categories (settings page). Read-only: just their names.
	import type { CategoriesStore } from '../categories.store.svelte';

	let { store, readOnly = false }: { store: CategoriesStore; readOnly?: boolean } = $props();

	let name = $state('');
	let confirmingId = $state<string | null>(null);

	async function add(event: SubmitEvent) {
		event.preventDefault();
		const value = name.trim();
		if (!value) return;
		await store.create(value);
		name = '';
	}

	function rename(id: string, input: HTMLInputElement, current: string) {
		const value = input.value.trim();
		if (!value) input.value = current;
		else if (value !== current) store.rename(id, value);
	}
</script>

{#if readOnly}
	<p>{store.categories.map((c) => c.name).join(', ') || 'No categories yet.'}</p>
{:else}
	<ul>
		{#each store.categories as category (category.id)}
			<li>
				<input
					class="field"
					value={category.name}
					aria-label="Category name"
					onchange={(e) => rename(category.id, e.currentTarget, category.name)}
					onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
				/>
				{#if confirmingId === category.id}
					<button type="button" class="button danger" onclick={() => store.remove(category.id)}>
						Delete category
					</button>
					<button type="button" class="button quiet" onclick={() => (confirmingId = null)}>
						Cancel
					</button>
				{:else}
					<button type="button" class="button quiet" onclick={() => (confirmingId = category.id)}>
						Delete
					</button>
				{/if}
			</li>
		{/each}
	</ul>
	<form onsubmit={add}>
		<input class="field" placeholder="New category…" aria-label="New category name" bind:value={name} />
		<button class="button">Add</button>
	</form>
	<p class="muted hint">Deleting a category keeps its tasks; they just lose the label.</p>
{/if}

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 6px;
	}
	li,
	form {
		display: flex;
		gap: 8px;
	}
	form {
		margin-top: 6px;
	}
	.hint {
		margin-top: 8px;
		font-size: 12.5px;
	}
</style>
