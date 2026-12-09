<script lang="ts">
	// The details pane of an event (Enter on the Calendar tab): the title, then its date,
	// time and length, one line each (see format.ts), drawn like a task's details. A cursor
	// moves over the lines like in the list; clicking a line puts it there. Nothing is
	// edited here yet.
	import type { DayEvent } from '#lib/features/day/blocks.ts';
	import { EVENT_LINES, eventFacts, FACT_LABELS, type EventLine } from '../format';

	let {
		event,
		tz,
		cursorId = null,
		onpick
	}: {
		event: DayEvent;
		tz: string;
		/** The line the cursor is on. */
		cursorId?: EventLine | null;
		onpick?: (line: EventLine) => void;
	} = $props();

	const facts = $derived(eventFacts(event, tz));

	function scrollIntoView(node: HTMLElement) {
		node.scrollIntoView({ block: 'nearest' });
	}
</script>

<aside aria-label="Event details">
	<ul>
		{#each EVENT_LINES as line (line)}
			<li
				class="line"
				class:title={line === 'title'}
				class:cursor={cursorId === line}
				onpointerup={() => onpick?.(line)}
				{@attach cursorId === line && scrollIntoView}
			>
				{#if line === 'title'}
					<h2>{event.title}</h2>
				{:else}
					<span class="label">{FACT_LABELS[line]}</span>
					<p>{facts[line]}</p>
				{/if}
			</li>
		{/each}
	</ul>
</aside>

<style>
	/* As the task details (tasks/ui/details/TaskDetails.svelte), with a label per line as
	   the job details. */
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 4px;
	}
	.line {
		padding: 9px 12px;
		border-radius: var(--radius);
	}
	.line.cursor {
		background: var(--cursor-row);
	}
	.title {
		margin-bottom: 6px;
	}
	h2 {
		font-size: 20px;
		font-weight: 650;
		line-height: 1.35;
		letter-spacing: -0.01em;
		overflow-wrap: anywhere;
	}
	.label {
		display: block;
		margin-bottom: 2px;
		font-size: 12px;
		color: var(--text-3);
	}
	p {
		margin: 0;
		line-height: 1.6;
		overflow-wrap: anywhere;
	}
</style>
