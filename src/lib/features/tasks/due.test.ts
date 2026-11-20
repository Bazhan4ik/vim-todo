import { describe, expect, it } from 'vitest';
import {
	dueFromInstant,
	dueInstant,
	formatDateInput,
	formatDateLong,
	formatTimeInput,
	isValidDate,
	parseDateInput,
	parseTimeInput,
	todayIn
} from './due';

describe('typed dates (dd-mm-yyyy)', () => {
	const today = '2026-11-19';

	it('reads day-month-year', () => {
		expect(parseDateInput('20-11-2026', today)).toBe('2026-11-20');
		expect(parseDateInput('20-11-26', today)).toBe('2026-11-20');
		expect(parseDateInput('5/3/27', today)).toBe('2027-03-05');
		expect(parseDateInput('01.01.2030', today)).toBe('2030-01-01');
		expect(parseDateInput('  ', today)).toBe('');
	});

	it('takes this year without a year, and this month too without a month', () => {
		expect(parseDateInput('20-11', today)).toBe('2026-11-20');
		expect(parseDateInput('5/3', today)).toBe('2026-03-05');
		expect(parseDateInput('20', today)).toBe('2026-11-20');
		expect(parseDateInput('3', today)).toBe('2026-11-03');
	});

	it('rejects what is not a date', () => {
		expect(parseDateInput('31-02-26', today)).toBeNull();
		// November has no 31st.
		expect(parseDateInput('31', today)).toBeNull();
		expect(parseDateInput('20-13', today)).toBeNull();
		expect(parseDateInput('2026-11-20', today)).toBeNull();
		expect(parseDateInput('tomorrow', today)).toBeNull();
		expect(isValidDate('2028-02-29')).toBe(true);
		expect(isValidDate('2027-02-29')).toBe(false);
	});

	it('shows a stored date for editing and for reading', () => {
		expect(formatDateInput('2026-11-20')).toBe('20-11-2026');
		expect(formatDateLong('2026-11-20')).toBe('Fri 20 Nov 2026');
	});
});

describe('typed times (hh-mm, 24-hour)', () => {
	it('reads an hour, or hours and minutes', () => {
		expect(parseTimeInput('10')).toBe('10:00');
		expect(parseTimeInput('18')).toBe('18:00');
		expect(parseTimeInput('9-30')).toBe('09:30');
		expect(parseTimeInput('09:30')).toBe('09:30');
		expect(parseTimeInput('0930')).toBe('09:30');
		expect(parseTimeInput('')).toBe('');
	});

	it('rejects what is not a time', () => {
		expect(parseTimeInput('24')).toBeNull();
		expect(parseTimeInput('10-60')).toBeNull();
		expect(parseTimeInput('6pm')).toBeNull();
	});

	it('shows a stored time for editing', () => {
		expect(formatTimeInput('09:30')).toBe('09-30');
	});
});

describe('instants', () => {
	it('is due at the time, in the timezone', () => {
		expect(new Date(dueInstant('2026-11-20', '18:00', 'Europe/Berlin')).toISOString()).toBe('2026-11-20T17:00:00.000Z');
		expect(new Date(dueInstant('2026-07-01', '09:00', 'America/New_York')).toISOString()).toBe('2026-07-01T13:00:00.000Z');
	});

	it('is due at the end of the day without a time', () => {
		expect(new Date(dueInstant('2026-11-20', null, 'UTC')).toISOString()).toBe('2026-11-20T23:59:00.000Z');
	});

	it('goes back from an instant to the date and time there', () => {
		const ms = Date.parse('2026-11-20T23:30:00Z');
		expect(dueFromInstant(ms, false, 'UTC')).toEqual({ date: '2026-11-20', time: '23:30' });
		// Already the next day in Tokyo.
		expect(dueFromInstant(ms, false, 'Asia/Tokyo')).toEqual({ date: '2026-11-21', time: '08:30' });
		expect(dueFromInstant(ms, true, 'UTC')).toEqual({ date: '2026-11-20', time: null });
		expect(todayIn('UTC', ms)).toBe('2026-11-20');
	});
});
