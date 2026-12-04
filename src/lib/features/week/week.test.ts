import { describe, expect, it } from 'vitest';
import type { DayEvent } from '#lib/features/day/blocks.ts';
import {
	addDays,
	cursorAt,
	formatDayName,
	formatWeekRange,
	minutesOn,
	moveCursor,
	rangeInstants,
	ROWS,
	weekBlocks,
	weekDays,
	weekStart
} from './week';

describe('dates', () => {
	it('adds days across months and years', () => {
		expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
		expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
		expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
	});

	it('starts a week on Sunday', () => {
		expect(weekStart('2026-12-04')).toBe('2026-11-29'); // a Friday
		expect(weekStart('2026-11-29')).toBe('2026-11-29'); // the Sunday itself
		expect(weekStart('2026-12-05')).toBe('2026-11-29'); // the Saturday after
	});

	it('names a day and a week', () => {
		expect(formatDayName('2026-11-30')).toBe('Mon 30');
		expect(formatWeekRange('2026-11-29', '2026-12-05').replace(/\s/g, ' ')).toBe('Nov 29 – Dec 5, 2026');
	});
});

describe('rows', () => {
	it('cut a day into 48 half hours, labelled on the hour', () => {
		expect(ROWS).toHaveLength(48);
		expect(ROWS.slice(0, 3)).toEqual([
			{ minutes: 0, hour: true, label: '12 AM' },
			{ minutes: 30, hour: false, label: null },
			{ minutes: 60, hour: true, label: '1 AM' }
		]);
		expect(ROWS[26].label).toBe('1 PM');
	});
});

describe('the cursor', () => {
	it('moves by days into other weeks, and by rows within the day', () => {
		const cursor = { date: '2026-11-30', row: 20 };
		expect(moveCursor(cursor, { days: -1 })).toEqual({ date: '2026-11-29', row: 20 });
		expect(moveCursor(cursor, { days: 7, rows: 3 })).toEqual({ date: '2026-12-07', row: 23 });
		expect(moveCursor(cursor, { rows: -50 }).row).toBe(0);
		expect(moveCursor(cursor, { rows: 50 }).row).toBe(47);
	});

	it('starts on the row it is now, where the user is', () => {
		// 23:40 UTC is 00:40 the next day in Prague.
		expect(cursorAt(Date.parse('2026-11-30T23:40:00Z'), 'Europe/Prague')).toEqual({ date: '2026-12-01', row: 1 });
	});
});

describe('rangeInstants', () => {
	it('is the time some rows cover, by the wall clock where the user is', () => {
		const { start, end } = rangeInstants({ date: '2026-12-04', first: 18, last: 20 }, 'Europe/Prague');
		expect(new Date(start).toISOString()).toBe('2026-12-04T08:00:00.000Z'); // 9:00
		expect(new Date(end).toISOString()).toBe('2026-12-04T09:30:00.000Z'); // 10:30
	});

	it('ends at the next midnight after the last row', () => {
		const { end } = rangeInstants({ date: '2026-12-04', first: 47, last: 47 }, 'UTC');
		expect(new Date(end).toISOString()).toBe('2026-12-05T00:00:00.000Z');
	});
});

describe('weekBlocks', () => {
	const event = (id: string, start: string, end: string): DayEvent => ({ id, title: id, start, end });

	it('places events by the wall clock, on the days they take', () => {
		const days = weekDays('2026-11-30', 'Europe/Prague');
		expect(days.map((d) => d.date)).toEqual([
			'2026-11-30',
			'2026-12-01',
			'2026-12-02',
			'2026-12-03',
			'2026-12-04',
			'2026-12-05',
			'2026-12-06'
		]);
		// 22:00–01:00 Prague time, over midnight.
		const late = event('late', '2026-11-30T21:00:00Z', '2026-12-01T00:00:00Z');
		expect(weekBlocks(days[0], [late], 'Europe/Prague')).toMatchObject([{ top: 22 * 60, height: 120 }]);
		expect(weekBlocks(days[1], [late], 'Europe/Prague')).toMatchObject([{ top: 0, height: 60 }]);
		expect(weekBlocks(days[2], [late], 'Europe/Prague')).toEqual([]);
	});

	it('keeps the times after the clocks go forward in line with other days', () => {
		const [day] = weekDays('2026-03-08', 'America/New_York');
		// 3–4 AM EDT: three hours after midnight on the wall clock, two in real time.
		const blocks = weekBlocks(day, [event('a', '2026-03-08T07:00:00Z', '2026-03-08T08:00:00Z')], 'America/New_York');
		expect(blocks).toMatchObject([{ top: 180, height: 60 }]);
	});

	it('keeps the real length of an event the clocks went back during', () => {
		const [day] = weekDays('2026-11-01', 'America/New_York');
		// 1:30 EDT to 1:15 EST: 45 minutes, ending above where it starts on the wall clock.
		const blocks = weekBlocks(day, [event('a', '2026-11-01T05:30:00Z', '2026-11-01T06:15:00Z')], 'America/New_York');
		expect(blocks).toMatchObject([{ top: 90, height: 45 }]);
	});

	it('knows where an instant is on a day', () => {
		const [day] = weekDays('2026-11-30', 'UTC');
		expect(minutesOn(day, Date.parse('2026-11-30T09:15:00Z'), 'UTC')).toBe(555);
		expect(minutesOn(day, Date.parse('2026-12-01T00:00:00Z'), 'UTC')).toBeNull();
	});
});
