import { describe, expect, it } from 'vitest';
import { eventFacts, formatLength } from './format';

const TZ = 'America/New_York';
const event = (start: string, end: string) => ({ id: 'e', title: 'Standup', start, end });

describe('eventFacts', () => {
	it('says the day, the times and how long it is, where the user is', () => {
		// 19:00 to 20:30 UTC is 2 to 3:30 PM in New York.
		expect(eventFacts(event('2026-12-09T19:00:00.000Z', '2026-12-09T20:30:00.000Z'), TZ)).toEqual({
			date: 'Wednesday, December 9',
			time: '2 PM – 3:30 PM',
			length: '1h 30m'
		});
	});

	it('gives both days for an event past midnight, but not for one ending at it', () => {
		const late = eventFacts(event('2026-12-10T04:00:00.000Z', '2026-12-10T06:00:00.000Z'), TZ);
		expect(late.date).toBe('Wednesday, December 9 – Thursday, December 10');
		expect(late.time).toBe('11 PM – 1 AM');
		const evening = eventFacts(event('2026-12-10T03:00:00.000Z', '2026-12-10T05:00:00.000Z'), TZ);
		expect(evening.date).toBe('Wednesday, December 9');
	});
});

describe('formatLength', () => {
	it('writes minutes and hours, and days for long ones', () => {
		expect(formatLength(30)).toBe('30m');
		expect(formatLength(120)).toBe('2h');
		expect(formatLength(26 * 60)).toBe('1d 2h');
		expect(formatLength(48 * 60)).toBe('2d');
	});
});
