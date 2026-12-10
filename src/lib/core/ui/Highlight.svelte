<script lang="ts">
	// Text with what a search found in it marked (see core/match.ts), e.g. a task's title.
	import { matchParts } from '../match';

	let {
		text,
		query = null
	}: {
		text: string;
		/** What to mark wherever it is in `text`; null marks nothing. */
		query?: string | null;
	} = $props();

	const parts = $derived(matchParts(text, query));
</script>

{#each parts as part, i (i)}{#if part.match}<mark>{part.text}</mark>{:else}{part.text}{/if}{/each}

<style>
	/* No padding, so marking text never moves or rewraps it. The text color, not a quieter
	   one (a tag's, a done task's), so what was found reads well on the mark. */
	mark {
		background: var(--search);
		color: var(--text);
		border-radius: 2px;
	}
</style>
