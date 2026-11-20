import { describe, expect, it } from 'vitest';
import { dayDiff, formatClock, formatDuration, formatWhen, parseDuration, parseLocalDateTime, zonedParts, zonedToUtc } from './time';

const TZ = 'America/New_York';

describe('time helpers', () => {
	it('converts local wall-clock time to an instant, across DST', () => {
		expect(new Date(zonedToUtc(2026, 1, 15, 9, 0, TZ)).toISOString()).toBe('2026-01-15T14:00:00.000Z');
		expect(new Date(zonedToUtc(2026, 7, 15, 9, 0, TZ)).toISOString()).toBe('2026-07-15T13:00:00.000Z');
	});

	it('round-trips through zonedParts', () => {
		const parts = zonedParts(zonedToUtc(2026, 11, 17, 22, 30, TZ), TZ);
		expect(parts).toMatchObject({ year: 2026, month: 11, day: 17, hour: 22, minute: 30 });
	});

	it('counts calendar days in the given zone, not in UTC', () => {
		// 11 PM Tuesday -> 1 AM Wednesday local is "tomorrow" although only 2h apart.
		expect(dayDiff(zonedToUtc(2026, 11, 17, 23, 0, TZ), zonedToUtc(2026, 11, 18, 1, 0, TZ), TZ)).toBe(1);
	});

	it('parses date-only input as an all-day deadline at the end of that day', () => {
		const parsed = parseLocalDateTime('2026-11-18', TZ);
		expect(parsed?.allDay).toBe(true);
		expect(zonedParts(parsed!.ms, TZ)).toMatchObject({ day: 18, hour: 23, minute: 59 });
		expect(parseLocalDateTime('2026-11-18T14:30', TZ)?.allDay).toBe(false);
		expect(parseLocalDateTime('next week', TZ)).toBeNull();
	});

	it('formats times and durations for people', () => {
		const now = zonedToUtc(2026, 11, 17, 10, 0, TZ);
		expect(formatClock(zonedToUtc(2026, 11, 17, 12, 0, TZ), TZ)).toBe('12 PM');
		expect(formatClock(zonedToUtc(2026, 11, 17, 9, 5, TZ), TZ)).toBe('9:05 AM');
		expect(formatWhen(zonedToUtc(2026, 11, 18, 23, 59, TZ), now, TZ, true)).toBe('tomorrow');
		expect(formatWhen(zonedToUtc(2026, 11, 17, 16, 0, TZ), now, TZ, false)).toBe('today 4 PM');
		expect(formatDuration(45)).toBe('45m');
		expect(formatDuration(150)).toBe('2h 30m');
	});

	it('reads typed durations', () => {
		for (const [input, minutes] of [
			['1h 30m', 90],
			['1h30', 90],
			['1.5h', 90],
			['1,5 h', 90],
			['90m', 90],
			['90 min', 90],
			['90', 90],
			['1:30', 90],
			['2 hours', 120],
			['45 minutes', 45],
			[' 2h ', 120]
		] as const) {
			expect(parseDuration(input), input).toBe(minutes);
		}
		for (const input of ['', 'h', 'soon', '1:75', '1h 30x', '-5']) expect(parseDuration(input), input).toBeNull();
		// What formatDuration writes reads back.
		for (const minutes of [45, 60, 150]) expect(parseDuration(formatDuration(minutes))).toBe(minutes);
	});
});
