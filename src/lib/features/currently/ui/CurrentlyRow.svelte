<script lang="ts">
	// The Currently line above the list: the task being worked on (just its own line,
	// never its subtasks), how long ago it was started and, with a time estimate, how long
	// is left. Its keys are the page's: Enter ticks it, dd takes it off this line, l / h
	// open / close its details.
	import Highlight from '#lib/core/ui/Highlight.svelte';
	import { currentlyTimes } from '../format';

	let {
		lineId,
		title,
		startedAt,
		estimate,
		now,
		cursor = false,
		highlight = null,
		onpick
	}: {
		/** Its `data-line`, the id the vim cursor knows it by. */
		lineId: string;
		/** The task's title. */
		title: string;
		/** When work on it started (ISO), null if unknown. */
		startedAt: string | null;
		/** The task's time estimate in minutes, if any. */
		estimate: number | null;
		/** The time (ms) for the labels; null while rendering on the server. */
		now: number | null;
		/** The cursor is on it. */
		cursor?: boolean;
		/** What a search found (`/`): marked wherever it is in the title. */
		highlight?: string | null;
		onpick?: () => void;
	} = $props();

	const times = $derived(startedAt && now !== null ? currentlyTimes(startedAt, estimate, now) : null);
</script>

<!-- A click puts the vim cursor here; the keyboard gets here with the vim keys. -->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="currently" class:cursor data-line={lineId} onpointerdown={() => onpick?.()}>
	<span class="label">CURRENTLY:</span>
	<span class="title"><Highlight text={title} query={highlight} /></span>
	{#if times}
		<span class="meta">
			<span>{times.started}</span>
			{#if times.finish}<span class:over={times.over}>{times.finish}</span>{/if}
		</span>
	{/if}
</div>

<style>
	/* As a task's line (padding, text), the label where a task has its box; all of it on
	   one baseline. */
	.currently {
		display: flex;
		align-items: baseline;
		gap: 10px;
		margin-bottom: 14px;
		padding: calc((var(--line) - 1.5em) / 2) 12px;
		border-radius: var(--line-radius);
	}
	.cursor {
		background: var(--cursor-row);
	}
	.label {
		flex: none;
		font-size: 12px;
		font-weight: 650;
		letter-spacing: 0.04em;
		color: var(--text-2);
	}
	.title {
		flex: 1;
		min-width: 0;
		font-weight: 500;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	.meta {
		flex: none;
		display: flex;
		gap: 10px;
		font-size: 12px;
		color: var(--text-2);
		white-space: nowrap;
	}
	.over {
		color: var(--warn);
	}
	@media (max-width: 520px) {
		.currently {
			flex-wrap: wrap;
		}
	}
</style>
