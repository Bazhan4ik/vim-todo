<script lang="ts">
	// A row of tag chips (the end of a task's line, and the tags in the details pane).
	import TagChip from './TagChip.svelte';

	let { value }: { value: unknown } = $props();

	const tags = $derived(Array.isArray(value) ? (value as string[]) : []);
</script>

<span class="chips">
	{#each tags as tag (tag)}<TagChip {tag} />{/each}
</span>

<style>
	.chips {
		display: inline-flex;
		flex-wrap: wrap;
		gap: 4px;
	}
</style>
