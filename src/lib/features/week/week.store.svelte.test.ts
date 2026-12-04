import { describe, expect, it } from 'vitest';
import type { WeekScreen } from './screen';
import { WeekStore } from './week.store.svelte';

// Rows 10 to 30 in view; records what scrolled.
function setup() {
	const scrolled: string[] = [];
	const screen: WeekScreen = {
		inView: () => ({ first: 10, last: 30 }),
		reveal: (row) => void scrolled.push(`reveal ${row}`),
		center: (row) => void scrolled.push(`center ${row}`)
	};
	const week = new WeekStore({ screen });
	week.pick({ date: '2026-12-04', row: 20 });
	return { week, scrolled };
}

describe('WeekStore', () => {
	it('moves by rows and days, keeping the cursor in view', () => {
		const { week, scrolled } = setup();
		week.move({ rows: 2 });
		week.move({ days: 2 });
		expect(week.cursor).toEqual({ date: '2026-12-06', row: 22 });
		expect(week.first).toBe('2026-12-06');
		expect(scrolled).toEqual(['reveal 22', 'reveal 22']);
	});

	it('goes to the highest, middle and lowest rows in view without scrolling, and centres', () => {
		const { week, scrolled } = setup();
		week.toScreenEdge('top');
		expect(week.cursor?.row).toBe(10);
		week.toScreenEdge('middle');
		expect(week.cursor?.row).toBe(20);
		week.toScreenEdge('bottom');
		expect(week.cursor?.row).toBe(30);
		week.center();
		expect(scrolled).toEqual(['center 30']);
	});

	it('selects rows up and down one day, never sideways', () => {
		const { week } = setup();
		week.toggleSelect();
		week.move({ rows: -3 });
		week.move({ days: 1 });
		expect(week.cursor).toEqual({ date: '2026-12-04', row: 17 });
		expect(week.selection).toEqual({ date: '2026-12-04', first: 17, last: 20 });
		week.toggleSelect();
		expect(week.selection).toBeNull();
		week.move({ days: 1 });
		expect(week.cursor?.date).toBe('2026-12-05');
	});

	it('applies commands to the selection, or the cursor’s row', () => {
		const { week } = setup();
		expect(week.range).toEqual({ date: '2026-12-04', first: 20, last: 20 });
		week.toggleSelect();
		week.move({ rows: -2 });
		expect(week.range).toEqual({ date: '2026-12-04', first: 18, last: 20 });
	});

	it('starts a new event over the selection, or the cursor’s row, ending select mode', () => {
		const { week } = setup();
		week.startDraft();
		expect(week.draft).toEqual({ date: '2026-12-04', first: 20, last: 20 });
		week.stopDraft();
		week.toggleSelect();
		week.move({ rows: 2 });
		week.startDraft();
		expect(week.draft).toEqual({ date: '2026-12-04', first: 20, last: 22 });
		expect(week.selecting).toBe(false);
		week.reset();
		expect(week.draft).toBeNull();
	});

	it('ends select mode for a click on another day only', () => {
		const { week } = setup();
		week.toggleSelect();
		week.pick({ date: '2026-12-04', row: 25 });
		expect(week.selection).toEqual({ date: '2026-12-04', first: 20, last: 25 });
		week.pick({ date: '2026-12-05', row: 25 });
		expect(week.selecting).toBe(false);
	});
});
