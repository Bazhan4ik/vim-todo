import { describe, expect, it } from 'vitest';
import { MINUTE } from '#lib/core/time.ts';
import { eventsBetween } from './blocks';
import { formatUntil, upcomingEvents } from './next';

const at = (time: string) => Date.parse(`2026-11-30T${time}:00.000Z`);
const event = (id: string, start: string, end: string) => ({
	id,
	title: id,
	start: `2026-11-30T${start}:00.000Z`,
	end: `2026-11-30T${end}:00.000Z`
});

describe('upcomingEvents', () => {
	const events = [
		event('now', '09:00', '11:00'),
		event('later', '14:00', '15:00'),
		event('soon', '10:30', '10:45'),
		event('evening', '18:00', '19:00')
	];
	const ids = (list: { id: string }[]) => list.map((e) => e.id);

	it('lists the next ones to start after now, soonest first, whatever the order given', () => {
		expect(ids(upcomingEvents(events, at('10:00')))).toEqual(['soon', 'later', 'evening']);
		expect(ids(upcomingEvents(events, at('10:30')))).toEqual(['later', 'evening']); // "soon" has started
		expect(ids(upcomingEvents(events, at('08:00')))).toEqual(['now', 'soon', 'later']); // only UPCOMING_SHOWN
		expect(ids(upcomingEvents(events, at('08:00'), 1))).toEqual(['now']);
	});

	it('also lists every one to display, however far down', () => {
		const far = { ...event('far', '23:00', '23:30'), display: true };
		const soonDisplayed = { ...event('soon', '10:30', '10:45'), display: true };
		expect(ids(upcomingEvents([...events, far], at('08:00')))).toEqual(['now', 'soon', 'later', 'far']);
		expect(ids(upcomingEvents([events[0], events[1], soonDisplayed, far], at('08:00'), 1))).toEqual(['now', 'soon', 'far']);
	});

	it('is empty when nothing is coming up', () => {
		expect(upcomingEvents(events, at('18:00'))).toEqual([]);
		expect(upcomingEvents([], at('08:00'))).toEqual([]);
	});
});

describe('formatUntil', () => {
	const now = at('10:00');

	it('says minutes, then hours, then days', () => {
		expect(formatUntil(now + 25 * MINUTE, now)).toBe('in 25 min');
		expect(formatUntil(now + 60 * MINUTE, now)).toBe('in 1 h');
		expect(formatUntil(now + 65 * MINUTE, now)).toBe('in 1 h 5 min');
		expect(formatUntil(now + 24 * 60 * MINUTE, now)).toBe('in 1 day');
		expect(formatUntil(now + (51 * 60 + 10) * MINUTE, now)).toBe('in 2 days 3 h');
	});

	it('rounds up to the minute, never below 1', () => {
		expect(formatUntil(now + 10_000, now)).toBe('in 1 min');
		expect(formatUntil(now + 24 * MINUTE + 1, now)).toBe('in 25 min');
	});
});

describe('eventsBetween', () => {
	const events = [event('a', '09:00', '10:00'), event('b', '09:30', '11:00'), event('c', '11:00', '12:00')];

	it('finds the events taking some of the time, not those only touching it', () => {
		expect(eventsBetween(events, at('10:00'), at('11:00')).map((e) => e.id)).toEqual(['b']);
		expect(eventsBetween(events, at('09:45'), at('10:15')).map((e) => e.id)).toEqual(['a', 'b']);
		expect(eventsBetween(events, at('12:00'), at('13:00'))).toEqual([]);
	});
});
