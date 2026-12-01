// Where events go on the day pane's grid. Pure, so it can be unit-tested.
//
// Each event becomes a block as tall as the real time it takes that day (cut off at the
// day's start and end). Events that overlap share the width side by side, in columns, so
// none hides another; a run of events overlapping one another all get the same number of
// columns.
import { minutesIn, type Day } from './grid';

/** What the pane needs of an event (instants as ISO strings). */
export interface DayEvent {
	id: string;
	title: string;
	start: string;
	end: string;
}

export interface Block {
	id: string;
	title: string;
	/** Minutes from the top of the day, and how many minutes it takes on it. */
	top: number;
	height: number;
	/** Its column (from 0) of `columns`. */
	column: number;
	columns: number;
}

export function eventBlocks(day: Day, events: readonly DayEvent[]): Block[] {
	const spans = events
		.map((event) => ({
			event,
			start: Math.max(Date.parse(event.start), day.start),
			end: Math.min(Date.parse(event.end), day.end)
		}))
		.filter((s) => s.end > s.start)
		// Earlier first; of two starting together, the longer first (it takes the left).
		.sort((a, b) => a.start - b.start || b.end - a.end);

	const blocks: Block[] = [];
	let run: Block[] = [];
	let runEnd = -Infinity;
	// When each column of the current run is free again.
	let columnEnds: number[] = [];
	const closeRun = () => {
		for (const block of run) block.columns = columnEnds.length;
		run = [];
		columnEnds = [];
	};
	for (const { event, start, end } of spans) {
		if (start >= runEnd) closeRun();
		let column = columnEnds.findIndex((free) => free <= start);
		if (column === -1) column = columnEnds.push(end) - 1;
		else columnEnds[column] = end;
		const block = {
			id: event.id,
			title: event.title,
			top: minutesIn(day, start),
			height: (end - start) / 60_000,
			column,
			columns: 1
		};
		run.push(block);
		blocks.push(block);
		runEnd = Math.max(runEnd, end);
	}
	closeRun();
	return blocks;
}

/** The events that take some of the time [from, to) (ms); one ending at `from` doesn't. */
export function eventsBetween<E extends DayEvent>(events: readonly E[], from: number, to: number): E[] {
	return events.filter((e) => Date.parse(e.start) < to && Date.parse(e.end) > from);
}
