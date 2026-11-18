<script lang="ts">
	// vim's "-- VISUAL --" line: a small badge while select mode is on.
	import type { VimStore } from '../vim.store.svelte';

	let { vim }: { vim: VimStore } = $props();

	const count = $derived(vim.selectedIds.length);
</script>

{#if vim.selecting}
	<div class="status" role="status">
		<strong>Select</strong>
		<span>{count} {count === 1 ? 'line' : 'lines'}</span>
		<span class="hint">Esc to exit</span>
	</div>
{/if}

<style>
	.status {
		position: fixed;
		left: 16px;
		bottom: 16px;
		display: flex;
		gap: 10px;
		align-items: baseline;
		padding: 6px 12px;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		border-radius: 6px;
		font-size: 12.5px;
		color: var(--text-2);
	}
	strong {
		color: var(--text);
		font-weight: 600;
	}
	.hint {
		color: var(--text-3);
	}
</style>
