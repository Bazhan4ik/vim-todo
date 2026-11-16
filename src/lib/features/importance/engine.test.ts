import { describe, expect, it } from 'vitest';
import { HOUR, zonedToUtc } from '#lib/core/time.ts';
import { computeImportance, latestStart, mergeIntervals, subtractIntervals, type EngineTask } from './engine';

const TZ = 'America/Chicago';
/** Local wall-clock time in November 2026 (the 17th is a Tuesday). */
const at = (day: number, hour: number, minute = 0) => zonedToUtc(2026, 11, day, hour, minute, TZ);
const iso = (ms: number) => new Date(ms).toISOString();

const task = (overrides: Partial<EngineTask> & { id: string }): EngineTask => ({
	dueAt: null,
	dueAllDay: false,
	estimateMinutes: null,
	done: false,
	...overrides
});

describe('interval helpers', () => {
	it('merges overlapping intervals', () => {
		expect(mergeIntervals([{ start: 5, end: 9 }, { start: 0, end: 6 }, { start: 20, end: 30 }])).toEqual([
			{ start: 0, end: 9 },
			{ start: 20, end: 30 }
		]);
	});

	it('subtracts busy time from free time', () => {
		expect(subtractIntervals([{ start: 0, end: 100 }], [{ start: 10, end: 20 }, { start: 90, end: 120 }])).toEqual([
			{ start: 0, end: 10 },
			{ start: 20, end: 90 }
		]);
	});

	it('finds the latest start across separate windows', () => {
		const windows = [{ start: 0, end: 2 * HOUR }, { start: 5 * HOUR, end: 6 * HOUR }];
		expect(latestStart(windows, 6 * HOUR, 90)).toBe(1.5 * HOUR);
		expect(latestStart(windows, 6 * HOUR, 240)).toBeNull();
	});
});

describe('computeImportance', () => {
	it('says "start now" when the rest of the time before the deadline is booked', () => {
		// Tuesday 10 AM, assignment due Wednesday, calendar full from noon onwards.
		const result = computeImportance({
			now: at(17, 10),
			tz: TZ,
			calendarConnected: true,
			tasks: [task({ id: 'essay', dueAt: iso(at(18, 23, 59)), dueAllDay: true, estimateMinutes: 120 })],
			busy: [
				{ start: at(17, 12), end: at(17, 23) },
				{ start: at(18, 8), end: at(18, 23) }
			]
		});
		expect(result.essay.level).toBe('now');
		expect(result.essay.freeMinutes).toBe(120);
		expect(result.essay.note).toBe(
			"Due tomorrow. You're free until 12 PM, then booked until it's due. Start now."
		);
	});

	it('stays quiet when the same deadline has an open calendar', () => {
		const result = computeImportance({
			now: at(17, 10),
			tz: TZ,
			calendarConnected: true,
			tasks: [task({ id: 'essay', dueAt: iso(at(20, 23, 59)), dueAllDay: true, estimateMinutes: 120 })],
			busy: []
		});
		expect(result.essay.level).toBe('later');
		expect(result.essay.note).toBeNull();
	});

	it('flags a deadline within a day as "soon" with a start-by time', () => {
		const result = computeImportance({
			now: at(17, 10),
			tz: TZ,
			calendarConnected: false,
			tasks: [task({ id: 'quiz', dueAt: iso(at(17, 20)), estimateMinutes: 60 })],
			busy: []
		});
		expect(result.quiz.level).toBe('soon');
		expect(result.quiz.note).toContain('Start by today 7 PM');
	});

	it('marks past deadlines as overdue', () => {
		const result = computeImportance({
			now: at(17, 10),
			tz: TZ,
			calendarConnected: false,
			tasks: [task({ id: 'late', dueAt: iso(at(16, 17)) })],
			busy: []
		});
		expect(result.late.level).toBe('overdue');
		expect(result.late.note).toContain('yesterday');
	});

	it('counts earlier deadlines against the time available for later ones', () => {
		// 13 waking hours left today; two tasks due tonight that need 7h + 6h.
		const result = computeImportance({
			now: at(17, 10),
			tz: TZ,
			calendarConnected: true,
			tasks: [
				task({ id: 'first', dueAt: iso(at(17, 22)), estimateMinutes: 7 * 60 }),
				task({ id: 'second', dueAt: iso(at(17, 23)), estimateMinutes: 6 * 60 })
			],
			busy: []
		});
		expect(result.second.level).toBe('now');
		expect(result.second.note).toContain('no slack left');
	});

	it('ignores finished tasks and tasks without a deadline', () => {
		const result = computeImportance({
			now: at(17, 10),
			tz: TZ,
			calendarConnected: false,
			tasks: [task({ id: 'done', dueAt: iso(at(17, 12)), done: true }), task({ id: 'someday' })],
			busy: []
		});
		expect(result).toEqual({});
	});
});
