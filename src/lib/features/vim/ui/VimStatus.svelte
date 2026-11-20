<script lang="ts">
	// vim's "-- VISUAL --" line: a small badge while select mode is on, or while
	// something is yanked and waiting to be pasted.
	import type { VimStore } from '../vim.store.svelte';

	let { vim }: { vim: VimStore } = $props();

	const count = $derived(vim.selectedIds.length);

	// Seconds until yanked lines go back by themselves.
	let now = $state(Date.now());
	$effect(() => {
		if (!vim.registerExpiresAt) return;
		now = Date.now();
		const timer = setInterval(() => (now = Date.now()), 250);
		return () => clearInterval(timer);
	});
	const secondsLeft = $derived(
		vim.registerExpiresAt ? Math.max(0, Math.ceil((vim.registerExpiresAt - now) / 1000)) : 0
	);
</script>

{#if vim.selecting}
	<div class="status" role="status">
		<strong>Select</strong>
		<span>{count} {count === 1 ? 'line' : 'lines'}</span>
		<span class="hint">Esc to exit</span>
	</div>
{:else if vim.register}
	<div class="status" role="status">
		<strong>Yanked</strong>
		<span><kbd>p</kbd> pastes below the blue line</span>
		<span class="hint">back in {secondsLeft}s · Esc to put back now</span>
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
	kbd {
		font: inherit;
		font-weight: 600;
		color: var(--marker);
	}
	.hint {
		color: var(--text-3);
	}
</style>
