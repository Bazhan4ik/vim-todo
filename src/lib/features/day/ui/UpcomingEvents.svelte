<script lang="ts">
	// The events coming up, small, one per line, soonest first: "Standup: in 25 min". The
	// page places it (left of the list while the day pane is closed).
	import type { DayEvent } from '../blocks';
	import { formatUntil } from '../next';

	let { events, now }: { events: readonly DayEvent[]; now: number } = $props();
</script>

<ul aria-label="Coming up">
	{#each events as event (event.id)}
		<li>
			<span class="title">{event.title}</span><span class="when">: {formatUntil(Date.parse(event.start), now)}</span>
		</li>
	{/each}
</ul>

<style>
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 2px;
		font-size: 12px;
		line-height: 1.5;
		color: var(--text-2);
	}
	/* A long title gives way; when it is stays whole. */
	li {
		display: flex;
		min-width: 0;
	}
	.title {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.when {
		flex: none;
		white-space: pre;
		color: var(--text-3);
	}
</style>
