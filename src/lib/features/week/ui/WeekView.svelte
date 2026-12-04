<script lang="ts">
	// The Calendar tab: a week as seven timetables side by side, drawn like the day pane
	// (rows of ROW_MINUTES, a line on every hour, events as gray blocks, a red line at the
	// current time), with one set of times down the left (see week.ts). The cursor is one
	// row of one day; the rows scroll inside the view, which keeps the cursor in sight and
	// opens centred on it.
	import type { DayEvent } from '#lib/features/day/blocks.ts';
	import type { Day } from '#lib/features/day/grid.ts';
	import { dayHeading, formatWeekRange, minutesOn, ROW_MINUTES, ROWS, weekBlocks, type WeekCursor } from '../week';

	let {
		days,
		events,
		tz,
		now,
		cursor = null,
		onpick
	}: {
		/** The seven days shown (`weekDays`). */
		days: Day[];
		events: readonly DayEvent[];
		tz: string;
		/** The time (ms), for the current-time line; null while unknown. */
		now: number | null;
		/** Where the cursor is; null hides it (e.g. while it is on the tab bar). */
		cursor?: WeekCursor | null;
		onpick?: (cursor: WeekCursor) => void;
	} = $props();

	/** How tall a row is; anything on the grid is its minutes × this / ROW_MINUTES. */
	const ROW_PX = 24;
	/** Room above the first row, for its time label. */
	const PAD_PX = 8;
	/** Kept between the cursor and the top or bottom of the view, as the list does. */
	const MARGIN_PX = 48;
	const px = (minutes: number) => (minutes * ROW_PX) / ROW_MINUTES;

	const columns = $derived(
		days.map((day) => ({
			day,
			heading: dayHeading(day.date),
			blocks: weekBlocks(day, events, tz),
			/** Where the current-time line is; null on any day but today. */
			now: now === null ? null : minutesOn(day, now, tz)
		}))
	);

	let centred = false;
	/** Whenever the cursor moves, the rows scroll to keep it in view (the first time, to centre it). */
	function reveal(scroller: HTMLElement) {
		const row = cursor?.row;
		if (row === undefined) return;
		const top = PAD_PX + row * ROW_PX;
		const bottom = top + ROW_PX;
		const { scrollTop, clientHeight } = scroller;
		if (!centred) {
			centred = true;
			scroller.scrollTop = top - (clientHeight - ROW_PX) / 2;
		} else if (top - MARGIN_PX < scrollTop) {
			scroller.scrollTop = top - MARGIN_PX;
		} else if (bottom + MARGIN_PX > scrollTop + clientHeight) {
			scroller.scrollTop = bottom + MARGIN_PX - clientHeight;
		}
	}
</script>

<section aria-label="Week">
	{#if days.length}
		<h2>{formatWeekRange(days[0].date, days[days.length - 1].date)}</h2>
	{/if}
	<div class="head">
		<span></span>
		{#each columns as column (column.day.date)}
			<div class="name" class:today={column.now !== null}>
				<span class="weekday">{column.heading.weekday}</span>
				<span class="number">{column.heading.day}</span>
			</div>
		{/each}
	</div>
	<div class="scroller" {@attach reveal}>
		<div class="grid">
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
					<!-- Over the rows: the events, then the cursor, then the current time. -->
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
						{#if cursor?.date === column.day.date}
							<div class="mark" style:top="{cursor.row * ROW_PX}px" style:height="{ROW_PX}px"></div>
						{/if}
						{#if column.now !== null}
							<div class="now" style:top="{px(column.now)}px" aria-hidden="true"></div>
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
		grid-template-columns: var(--gutter) repeat(7, minmax(0, 1fr));
	}
	.head {
		overflow: hidden;
		scrollbar-gutter: stable;
		padding-bottom: 8px;
		border-bottom: 1px solid var(--border);
	}
	.name {
		display: flex;
		align-items: baseline;
		justify-content: center;
		gap: 6px;
		min-width: 0;
		color: var(--text-2);
	}
	.weekday {
		font-size: 12px;
	}
	.number {
		font-size: 15px;
		font-weight: 600;
		font-variant-numeric: tabular-nums;
	}
	.today {
		color: var(--text);
	}
	.today .number {
		padding: 0 7px;
		border-radius: 999px;
		background: var(--text);
		color: var(--bg);
	}
	.scroller {
		flex: 1;
		min-height: 0;
		overflow-y: auto;
		scrollbar-gutter: stable;
	}
	/* The padding leaves room for the first and last time labels, which sit centred on
	   their lines. */
	.grid {
		padding: 8px 0;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.times li {
		position: relative;
	}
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
		border: 1px solid #fff;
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
	/* Multiplied, so the cursor still shows over an event's gray. */
	.mark {
		position: absolute;
		left: 0;
		right: 0;
		background: var(--cursor-row);
		mix-blend-mode: multiply;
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
</style>
