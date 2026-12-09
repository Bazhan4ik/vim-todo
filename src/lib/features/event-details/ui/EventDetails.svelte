<script lang="ts">
	// The details pane of an event (Enter on the Calendar tab): the title, whether it is
	// displayed with the events coming up on the List tab (a box), then its date, time
	// and length, one line each (see format.ts), drawn like a task's details. A cursor
	// moves over the lines like in the list. The title is typed over in place (`editingId`;
	// Enter saves, Esc cancels); a click on a line puts the cursor there and edits it, as
	// `i` does (the page says what that means for each line, e.g. ticking the box).
	import RenameInput from '#lib/features/tasks/ui/RenameInput.svelte';
	import type { CalendarEvent } from '#lib/features/events/types.ts';
	import { EVENT_LINES, eventFacts, FACT_LABELS, type EventLine } from '../format';

	let {
		event,
		tz,
		cursorId = null,
		editingId = null,
		onpick,
		onedit,
		onrename,
		ondone
	}: {
		event: CalendarEvent;
		tz: string;
		/** The line the cursor is on. */
		cursorId?: EventLine | null;
		/** The line being typed over. */
		editingId?: EventLine | null;
		onpick?: (line: EventLine) => void;
		onedit?: (line: EventLine) => void;
		/** Saves the title typed. */
		onrename?: (title: string) => void;
		/** Called when editing a line ends. */
		ondone?: () => void;
	} = $props();

	const facts = $derived(eventFacts(event, tz));

	// On pointerup, as in the task details: the browser moves focus on mousedown, which
	// would take it straight away from the field that pointerdown opened.
	function pointer(line: EventLine) {
		if (editingId === line) return;
		onpick?.(line);
		onedit?.(line);
	}

	function scrollIntoView(node: HTMLElement) {
		node.scrollIntoView({ block: 'nearest' });
	}
</script>

<aside aria-label="Event details">
	<ul>
		{#each EVENT_LINES as line (line)}
			<li
				class="line {line}"
				class:cursor={cursorId === line}
				onpointerup={() => pointer(line)}
				{@attach cursorId === line && scrollIntoView}
			>
				{#if line === 'title'}
					<h2>
						{#if editingId === 'title'}
							<RenameInput value={event.title} label="Title" onsave={(title) => onrename?.(title)} ondone={() => ondone?.()} />
						{:else}
							{event.title}
						{/if}
					</h2>
				{:else if line === 'display'}
					<!-- The line ticks it (`onedit`), so the box doesn't tick itself. -->
					<input
						type="checkbox"
						class="check"
						checked={event.display}
						tabindex="-1"
						aria-label="Display with the events coming up"
						onclick={(e) => e.preventDefault()}
					/>
					<span>Display</span>
					<span class="hint">with the events coming up on the List tab, however far off</span>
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
		cursor: text;
	}
	h2 {
		font-size: 20px;
		font-weight: 650;
		line-height: 1.35;
		letter-spacing: -0.01em;
		overflow-wrap: anywhere;
	}
	.display {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		column-gap: 10px;
		line-height: 1.6;
		cursor: pointer;
	}
	.hint {
		font-size: 13px;
		color: var(--text-3);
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
