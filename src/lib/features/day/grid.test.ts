import { describe, expect, it } from 'vitest';
import { HOUR, MINUTE } from '#lib/core/time.ts';
import { dateIn, dayGrid, formatLongDate, minutesIn, slotAt } from './grid';

describe('dayGrid', () => {
	it('cuts an ordinary day into 48 half hours from midnight', () => {
		const day = dayGrid('2026-11-30', 'Europe/Prague');
		expect(day.start).toBe(Date.parse('2026-11-29T23:00:00Z'));
		expect(day.end - day.start).toBe(24 * HOUR);
		expect(day.slots).toHaveLength(48);
		expect(day.slots.map((s) => s.label).slice(0, 4)).toEqual(['12 AM', null, '1 AM', null]);
		expect(day.slots[18]).toMatchObject({ hour: true, label: '9 AM', end: day.slots[18].start + 30 * MINUTE });
		expect(day.slots.at(-1)!.end).toBe(day.end);
	});

	it('has 23 hours when the clocks go forward, without the hour that never happens', () => {
		const day = dayGrid('2026-03-08', 'America/New_York');
		expect(day.end - day.start).toBe(23 * HOUR);
		expect(day.slots).toHaveLength(46);
		const labels = day.slots.flatMap((s) => s.label ?? []);
		expect(labels.slice(0, 4)).toEqual(['12 AM', '1 AM', '3 AM', '4 AM']);
	});

	it('has 25 hours when the clocks go back, with the repeated hour twice', () => {
		const day = dayGrid('2026-11-01', 'America/New_York');
		expect(day.end - day.start).toBe(25 * HOUR);
		expect(day.slots).toHaveLength(50);
		const labels = day.slots.flatMap((s) => s.label ?? []);
		expect(labels.slice(0, 4)).toEqual(['12 AM', '1 AM', '1 AM', '2 AM']);
	});

	it('starts after midnight where the clocks jump over it', () => {
		// Santiago: on 2026-09-06 the clocks go from 00:00 straight to 01:00.
		const day = dayGrid('2026-09-06', 'America/Santiago');
		expect(dateIn(day.start, 'America/Santiago')).toBe('2026-09-06');
		expect(dateIn(day.start - 1, 'America/Santiago')).toBe('2026-09-05');
		expect(day.end - day.start).toBe(23 * HOUR);
		expect(day.slots[0].label).toBe('1 AM');
	});

	it('works with offsets that aren’t whole hours', () => {
		const day = dayGrid('2026-11-30', 'Asia/Kathmandu'); // UTC+5:45
		expect(day.start).toBe(Date.parse('2026-11-29T18:15:00Z'));
		expect(day.slots).toHaveLength(48);
		expect(day.slots[0].label).toBe('12 AM');
	});
});

describe('slotAt and minutesIn', () => {
	const day = dayGrid('2026-11-30', 'UTC');

	it('finds the slot an instant is in, and nothing outside the day', () => {
		expect(slotAt(day, Date.parse('2026-11-30T09:45:00Z'))?.label).toBeNull();
		expect(slotAt(day, Date.parse('2026-11-30T09:45:00Z'))?.start).toBe(Date.parse('2026-11-30T09:30:00Z'));
		expect(slotAt(day, Date.parse('2026-11-30T09:00:00Z'))?.label).toBe('9 AM');
		expect(slotAt(day, Date.parse('2026-12-01T00:00:00Z'))).toBeNull();
		expect(slotAt(day, Date.parse('2026-11-29T23:59:00Z'))).toBeNull();
	});

	it('measures real minutes from the top', () => {
		expect(minutesIn(day, Date.parse('2026-11-30T09:45:00Z'))).toBe(585);
	});
});

describe('formatLongDate', () => {
	it('writes the weekday and date', () => {
		expect(formatLongDate('2026-11-30')).toBe('Monday, November 30');
	});
});
