import { describe, expect, it } from 'vitest';
import { eventBlocks, type DayEvent } from './blocks';
import { dayGrid } from './grid';

const day = dayGrid('2026-11-30', 'UTC');
const event = (id: string, start: string, end: string): DayEvent => ({
	id,
	title: id,
	start: `2026-11-30T${start}:00.000Z`,
	end: `2026-11-30T${end}:00.000Z`
});
const shape = (blocks: ReturnType<typeof eventBlocks>) =>
	Object.fromEntries(blocks.map((b) => [b.id, [b.top, b.height, b.column, b.columns]]));

describe('eventBlocks', () => {
	it('is as tall as the event, from where it starts', () => {
		expect(shape(eventBlocks(day, [event('a', '09:00', '10:30')]))).toEqual({ a: [540, 90, 0, 1] });
	});

	it('cuts events off at the day’s start and end, and leaves out those on other days', () => {
		const blocks = eventBlocks(day, [
			{ id: 'night', title: '', start: '2026-11-29T22:00:00.000Z', end: '2026-11-30T01:00:00.000Z' },
			{ id: 'late', title: '', start: '2026-11-30T23:00:00.000Z', end: '2026-12-01T02:00:00.000Z' },
			{ id: 'yesterday', title: '', start: '2026-11-29T10:00:00.000Z', end: '2026-11-29T11:00:00.000Z' },
			{ id: 'until midnight', title: '', start: '2026-11-29T23:00:00.000Z', end: '2026-11-30T00:00:00.000Z' }
		]);
		expect(shape(blocks)).toEqual({ night: [0, 60, 0, 1], late: [1380, 60, 0, 1] });
	});

	it('puts overlapping events side by side, the same width across a run', () => {
		const blocks = eventBlocks(day, [
			event('a', '09:00', '11:00'),
			event('b', '09:30', '10:00'),
			event('c', '10:00', '10:30'), // b's column is free again
			event('d', '10:15', '12:00'),
			event('e', '13:00', '14:00') // overlaps nothing
		]);
		expect(shape(blocks)).toEqual({
			a: [540, 120, 0, 3],
			b: [570, 30, 1, 3],
			c: [600, 30, 1, 3],
			d: [615, 105, 2, 3],
			e: [780, 60, 0, 1]
		});
	});

	it('doesn’t count events that only touch as overlapping', () => {
		const blocks = eventBlocks(day, [event('a', '09:00', '10:00'), event('b', '10:00', '11:00')]);
		expect(shape(blocks)).toEqual({ a: [540, 60, 0, 1], b: [600, 60, 0, 1] });
	});

	it('gives the longer of two events starting together the left column', () => {
		const blocks = eventBlocks(day, [event('short', '09:00', '09:30'), event('long', '09:00', '11:00')]);
		expect(shape(blocks)).toEqual({ long: [540, 120, 0, 2], short: [540, 30, 1, 2] });
	});

	it('is right on a day with 25 hours: a block is as tall as the real time', () => {
		const fall = dayGrid('2026-11-01', 'America/New_York');
		// 1:30 EDT to 1:30 EST is one real hour, past the first 1:00–2:00.
		const blocks = eventBlocks(fall, [
			{ id: 'a', title: '', start: '2026-11-01T05:30:00.000Z', end: '2026-11-01T06:30:00.000Z' }
		]);
		expect(shape(blocks)).toEqual({ a: [90, 60, 0, 1] });
	});
});
