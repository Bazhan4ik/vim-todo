<script lang="ts">
	// One tag, as a chip. With `onremove`, it has a × to remove it (in the editor).
	import Highlight from '#lib/core/ui/Highlight.svelte';

	let {
		tag,
		highlight = null,
		onremove
	}: {
		tag: string;
		/** What a search found, marked in the tag. */
		highlight?: string | null;
		onremove?: () => void;
	} = $props();
</script>

<span class="chip">
	<span><Highlight text={tag} query={highlight} /></span>
	{#if onremove}
		<!-- mousedown is cancelled so the editor keeps the focus (and stays open). -->
		<button
			type="button"
			tabindex="-1"
			aria-label="Remove {tag}"
			onmousedown={(e) => e.preventDefault()}
			onclick={onremove}>×</button
		>
	{/if}
</span>

<style>
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		padding: 0 8px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		font-size: 12px;
		font-weight: 500;
		line-height: 20px;
		color: var(--text-2);
		white-space: nowrap;
	}
	button {
		margin-right: -3px;
		font-size: 13px;
		line-height: 1;
		color: var(--text-3);
	}
	button:hover {
		color: var(--text);
	}
</style>
