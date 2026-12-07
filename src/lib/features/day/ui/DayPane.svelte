<script lang="ts">
	// The day pane: today as a timetable, like a calendar's day view. One row per slot
	// (SLOT_MINUTES of real time, see grid.ts) with a line on every hour and its time,
	// events as gray blocks as tall as the time they take (blocks.ts), and a red line at
	// the current time. The page's vim cursor moves over the slots by their `data-line`
	// (and scrolls `[data-day-scroller]`, see vim/screen.ts `elementScreen`); `i` types a
	// new event's title over the selected slots (`draftIds`).
	import { MINUTE } from '#lib/core/time.ts';
	import type { Block } from '../blocks';
	import { formatLongDate, minutesIn, SLOT_MINUTES, type Day } from '../grid';
	import EventDraft from './EventDraft.svelte';

	let {
		day,
		now,
		blocks,
		cursorId = null,
		selectedIds = [],
		draftIds = null,
		savedraft,
		ondraftdone,
		onpick
	}: {
		day: Day;
		/** The time (ms), for the current-time line; null while unknown. */
		now: number | null;
		/** The day's events, laid out (`eventBlocks`). */
		blocks: Block[];
		/** The slot the cursor is on. */
		cursorId?: string | null;
		/** The selected slots, in order (select mode). */
		selectedIds?: readonly string[];
		/** The slots a new event's title is being typed over, in order. */
		draftIds?: readonly string[] | null;
		/** Creates the new event with this title; resolves to its id, or null. */
		savedraft?: (title: string) => Promise<string | null>;
		/** Called when the new event is saved (its id) or cancelled (null). */
		ondraftdone?: (id: string | null) => void;
		onpick?: (slotId: string) => void;
	} = $props();

	/** How tall a slot is; anything on the grid is its minutes × this / SLOT_MINUTES. */
	const SLOT_PX = 24;
	const px = (minutes: number) => (minutes * SLOT_PX) / SLOT_MINUTES;

	/** Where some consecutive slots are on the grid, in px. */
	function span(ids: readonly string[]) {
		const slots = day.slots.filter((s) => ids.includes(s.id));
		if (!slots.length) return null;
		const first = slots[0];
		const last = slots[slots.length - 1];
		return { top: px(minutesIn(day, first.start)), height: px((last.end - first.start) / MINUTE) };
	}

	const mark = $derived(selectedIds.length ? span(selectedIds) : cursorId ? span([cursorId]) : null);
	const draft = $derived(draftIds ? span(draftIds) : null);
	const nowTop = $derived(now !== null && now >= day.start && now < day.end ? px(minutesIn(day, now)) : null);
</script>

<aside aria-label="Today">
	<h2>Today <span class="date">{formatLongDate(day.date)}</span></h2>
	<div class="scroller" data-day-scroller>
		<div class="grid">
			<ol class="slots">
				{#each day.slots as slot (slot.id)}
					<li
						class:hour={slot.hour}
						style:height="{px((slot.end - slot.start) / MINUTE)}px"
						data-line={slot.id}
						onpointerdown={() => onpick?.(slot.id)}
					>
						{#if slot.label}<span class="time">{slot.label}</span>{/if}
					</li>
				{/each}
			</ol>
			<!-- Over the slots, below the times: the events, then the cursor (or selection),
			     the current time and the new event, each above the one before. -->
			<div class="layer">
				{#each blocks as block (block.id)}
					<div
						class="event"
						style:top="{px(block.top)}px"
						style:height="{px(block.height)}px"
						style:left="{(block.column / block.columns) * 100}%"
						style:width="{100 / block.columns}%"
					>
						<span class="title">{block.title}</span>
					</div>
				{/each}
				{#if mark}
					<div class="mark" class:selected={selectedIds.length} style:top="{mark.top}px" style:height="{mark.height}px"></div>
				{/if}
				{#if nowTop !== null}
					<div class="now" style:top="{nowTop}px" aria-hidden="true"></div>
				{/if}
				{#if draft && savedraft}
					<div class="event draft" style:top="{draft.top}px" style:height="{draft.height}px">
						<EventDraft save={savedraft} ondone={(id) => ondraftdone?.(id)} />
					</div>
				{/if}
			</div>
		</div>
	</div>
</aside>

<style>
	/* The page gives it a height; the slots scroll inside it, under the title. */
	aside {
		height: 100%;
		display: flex;
		flex-direction: column;
	}
	h2 {
		display: flex;
		align-items: baseline;
		gap: 8px;
		margin-bottom: 12px;
		padding: 0 12px;
		font-size: 15px;
		font-weight: 650;
		line-height: 1.5;
	}
	.date {
		font-size: 13px;
		font-weight: 400;
		color: var(--text-2);
	}
	.scroller {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
	}
	/* A gutter for the times on the left; the padding leaves room for the first and last
	   time labels, which sit centred on their lines. */
	.grid {
		--gutter: 64px;
		--pad: 8px;
		position: relative;
		padding: var(--pad) 0;
	}
	.slots {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	/* Each slot's line is drawn along its top. */
	.slots li {
		position: relative;
		margin-left: var(--gutter);
		border-top: 1px dashed var(--border);
	}
	.slots li.hour {
		border-top-style: solid;
	}
	.slots li:last-child {
		border-bottom: 1px solid var(--border);
	}
	.time {
		position: absolute;
		top: 0;
		right: calc(100% + 10px);
		transform: translateY(-50%);
		font-size: 11.5px;
		line-height: 1;
		color: var(--text-3);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	/* Lined up with the slots: px from the day's first instant. Clicks go through to them. */
	.layer {
		position: absolute;
		top: var(--pad);
		bottom: var(--pad);
		left: var(--gutter);
		right: 0;
		pointer-events: none;
	}
	/* A little gap all round, so blocks side by side and one after another stay apart. */
	.event {
		position: absolute;
		padding: 3px 6px;
		border: 1px solid var(--bg);
		border-radius: 5px;
		background: var(--event);
		overflow: hidden;
		font-size: 12px;
		font-weight: 500;
		line-height: 16px;
	}
	.title {
		display: block;
		overflow-wrap: anywhere;
	}
	/* Blended (darker on light, lighter on dark), so the cursor or selection still shows
	   over an event's gray. */
	.mark {
		position: absolute;
		left: 0;
		right: 0;
		background: var(--cursor-row);
		mix-blend-mode: var(--mark-blend);
	}
	.mark.selected {
		background: var(--selected-row);
	}
	.now {
		position: absolute;
		left: -4px;
		right: 0;
		height: 2px;
		margin-top: -1px;
		background: var(--danger);
	}
	/* A dot where the line starts, as calendars draw it. */
	.now::before {
		content: '';
		position: absolute;
		left: 0;
		top: -3px;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--danger);
	}
	.draft {
		left: 0;
		right: 0;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		pointer-events: auto;
	}
</style>
