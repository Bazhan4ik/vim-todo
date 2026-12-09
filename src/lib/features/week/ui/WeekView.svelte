<script lang="ts">
	// The Calendar tab: a week as seven timetables side by side (or fewer days, e.g. one
	// beside an event's details), drawn like the day pane (rows of ROW_MINUTES, a line on
	// every hour, events as gray blocks, a red line at the current time), with one set of
	// times down the left (see week.ts). The cursor is one
	// row of one day, or the rows selected; `i` types a new event's title over `draft`.
	// The rows scroll inside `[data-week-scroller]` (screen.ts keeps the cursor in view),
	// opening centred on the cursor.
	import { untrack } from 'svelte';
	import type { DayEvent } from '#lib/features/day/blocks.ts';
	import type { Day } from '#lib/features/day/grid.ts';
	import EventDraft from '#lib/features/day/ui/EventDraft.svelte';
	import { PAD_PX, ROW_PX, weekScreen } from '../screen';
	import { formatDayName, formatWeekRange, minutesOn, ROW_MINUTES, ROWS, weekBlocks, type RowRange, type WeekCursor } from '../week';

	let {
		days,
		events,
		tz,
		now,
		cursor,
		hideCursor = false,
		selection = null,
		draft = null,
		savedraft,
		ondraftdone,
		onpick
	}: {
		/** The days shown, in order: the week's seven (`weekDays`), or fewer. */
		days: Day[];
		events: readonly DayEvent[];
		tz: string;
		/** The time (ms), for the current-time line; null while unknown. */
		now: number | null;
		cursor: WeekCursor;
		/** The cursor is elsewhere (e.g. on the tab bar): not drawn. */
		hideCursor?: boolean;
		/** The rows selected (select mode), drawn instead of the cursor. */
		selection?: RowRange | null;
		/** The rows a new event's title is being typed over. */
		draft?: RowRange | null;
		/** Creates the new event with this title; resolves to its id, or null. */
		savedraft?: (title: string) => Promise<string | null>;
		/** Called when the new event is saved (its id) or cancelled (null). */
		ondraftdone?: (id: string | null) => void;
		onpick?: (cursor: WeekCursor) => void;
	} = $props();

	const px = (minutes: number) => (minutes * ROW_PX) / ROW_MINUTES;

	const columns = $derived(
		days.map((day) => ({
			day,
			name: formatDayName(day.date),
			blocks: weekBlocks(day, events, tz),
			/** Where the current-time line is; null on any day but today. */
			now: now === null ? null : minutesOn(day, now, tz)
		}))
	);

	/** Where the cursor (or selection) is drawn: a day's rows. */
	const mark = $derived<RowRange | null>(
		hideCursor ? null : (selection ?? { date: cursor.date, first: cursor.row, last: cursor.row })
	);

	/** Opens centred on the cursor (where it is when the view appears; it isn't followed). */
	function centre(scroller: HTMLElement) {
		weekScreen(() => scroller).center(untrack(() => cursor.row));
	}
</script>

<section aria-label="Week" style:--days={days.length}>
	{#if days.length}
		<h2>{formatWeekRange(days[0].date, days[days.length - 1].date)}</h2>
	{/if}
	<div class="head">
		<span></span>
		{#each columns as column (column.day.date)}
			<div class="name" class:today={column.now !== null}>{column.name}</div>
		{/each}
	</div>
	<div class="scroller" data-week-scroller {@attach centre}>
		<div class="grid" style:padding="{PAD_PX}px 0">
			<ol class="times" aria-hidden="true">
				{#each ROWS as row (row.minutes)}
					<li style:height="{ROW_PX}px">
						{#if row.label}<span>{row.label}</span>{/if}
					</li>
				{/each}
			</ol>
			{#each columns as column (column.day.date)}
				<div class="column">
					<ol class="rows">
						{#each ROWS as row, index (row.minutes)}
							<li
								class:hour={row.hour}
								style:height="{ROW_PX}px"
								onpointerdown={() => onpick?.({ date: column.day.date, row: index })}
							></li>
						{/each}
					</ol>
					<!-- Over the rows: the events, then the cursor (or selection), the current
					     time and the new event, each above the one before. -->
					<div class="layer">
						{#each column.blocks as block (block.id)}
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
						{#if mark?.date === column.day.date}
							<div
								class="mark"
								class:selected={selection}
								style:top="{mark.first * ROW_PX}px"
								style:height="{(mark.last - mark.first + 1) * ROW_PX}px"
							></div>
						{/if}
						{#if column.now !== null}
							<div class="now" style:top="{px(column.now)}px" aria-hidden="true"></div>
						{/if}
						{#if draft?.date === column.day.date && savedraft}
							<div
								class="event draft"
								style:top="{draft.first * ROW_PX}px"
								style:height="{(draft.last - draft.first + 1) * ROW_PX}px"
							>
								<EventDraft save={savedraft} ondone={(id) => ondraftdone?.(id)} />
							</div>
						{/if}
					</div>
				</div>
			{/each}
		</div>
	</div>
</section>

<style>
	/* The page gives it a height; the rows scroll inside it, under the days' names. */
	section {
		--gutter: 64px;
		height: 100%;
		display: flex;
		flex-direction: column;
	}
	h2 {
		margin-bottom: 12px;
		padding: 0 12px;
		font-size: 15px;
		font-weight: 650;
		line-height: 1.5;
	}
	/* The names and the rows share their columns. Both keep room for the rows' scrollbar,
	   so the names stay over their days. */
	.head,
	.grid {
		display: grid;
		grid-template-columns: var(--gutter) repeat(var(--days), minmax(0, 1fr));
	}
	.head {
		overflow: hidden;
		scrollbar-gutter: stable;
		padding-bottom: 8px;
		border-bottom: 1px solid var(--border);
	}
	.name {
		min-width: 0;
		text-align: center;
		font-size: 13px;
		font-weight: 500;
		font-variant-numeric: tabular-nums;
		color: var(--text-2);
		white-space: nowrap;
	}
	.today {
		color: var(--text);
		text-decoration: underline;
		text-underline-offset: 4px;
	}
	.scroller {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		scrollbar-gutter: stable;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.times li {
		position: relative;
	}
	/* Centred on their lines; the grid's padding leaves room for the first and last. */
	.times span {
		position: absolute;
		top: 0;
		right: 10px;
		transform: translateY(-50%);
		font-size: 11.5px;
		line-height: 1;
		color: var(--text-3);
		white-space: nowrap;
		font-variant-numeric: tabular-nums;
	}
	.column {
		position: relative;
		min-width: 0;
		border-left: 1px solid var(--border);
	}
	.column:last-child {
		border-right: 1px solid var(--border);
	}
	/* Each row's line is drawn along its top. */
	.rows li {
		border-top: 1px dashed var(--border);
	}
	.rows li.hour {
		border-top-style: solid;
	}
	.rows li:last-child {
		border-bottom: 1px solid var(--border);
	}
	/* Lined up with the rows: px from midnight. Clicks go through to them. */
	.layer {
		position: absolute;
		inset: 0;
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
