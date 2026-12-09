<script lang="ts">
	import type { Category } from '../types';

	let {
		categories,
		counts,
		total,
		selected = $bindable()
	}: {
		categories: Category[];
		/** Open-task count per category id. */
		counts: Record<string, number>;
		total: number;
		/** Selected category id; null = all. */
		selected: string | null;
	} = $props();
</script>

<div class="filter" role="group" aria-label="Filter by category">
	<button type="button" class:active={selected === null} onclick={() => (selected = null)}>
		All <span class="count">{total}</span>
	</button>
	{#each categories as category (category.id)}
		<button
			type="button"
			class:active={selected === category.id}
			onclick={() => (selected = selected === category.id ? null : category.id)}
		>
			{category.name} <span class="count">{counts[category.id] ?? 0}</span>
		</button>
	{/each}
</div>

<style>
	.filter {
		display: flex;
		flex-wrap: wrap;
		gap: 6px;
	}
	button {
		padding: 4px 11px;
		border: 1px solid var(--border);
		border-radius: 999px;
		background: var(--surface);
		font-size: 13px;
		color: var(--text-2);
	}
	button:hover {
		border-color: var(--border-strong);
		color: var(--text);
	}
	button.active {
		background: var(--text);
		border-color: var(--text);
		color: var(--on-text);
	}
	.count {
		margin-left: 2px;
		font-size: 11.5px;
		opacity: 0.6;
		font-variant-numeric: tabular-nums;
	}
</style>
