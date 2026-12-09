import { describe, expect, it } from 'vitest';
import type { CalendarEvent } from '#lib/features/events/types.ts';
import { EventDetailsStore } from './event-details.store.svelte';

function event(id: string): CalendarEvent {
	const at = '2026-12-09T19:00:00.000Z';
	return { id, title: id, start: at, end: '2026-12-09T20:00:00.000Z', display: false, createdAt: at, updatedAt: at };
}

function setup() {
	let events = $state([event('a'), event('b')]);
	const details = new EventDetailsStore(() => events);
	return { details, remove: (id: string) => void (events = events.filter((e) => e.id !== id)) };
}

describe('EventDetailsStore', () => {
	it('opens on the title and closes', () => {
		const { details } = setup();
		expect(details.event).toBeNull();
		expect(details.cursor).toBeNull();
		details.open('a');
		expect(details.event?.id).toBe('a');
		expect(details.cursor).toBe('title');
		details.close();
		expect(details.event).toBeNull();
	});

	it('moves over the lines, stopping at either end', () => {
		const { details } = setup();
		details.open('a');
		details.move(3);
		expect(details.cursor).toBe('time');
		details.move(5);
		expect(details.cursor).toBe('length');
		details.move(-9);
		expect(details.cursor).toBe('title');
		details.toLine(2);
		expect(details.cursor).toBe('display');
		details.toLine(99);
		expect(details.cursor).toBe('length');
		details.pick('time');
		expect(details.cursor).toBe('time');
	});

	it('starts on the title for another event, keeps its line for the same one', () => {
		const { details } = setup();
		details.open('a');
		details.move(1);
		details.open('a');
		expect(details.cursor).toBe('display');
		details.open('b');
		expect(details.cursor).toBe('title');
	});

	it('edits a line until done, or until it closes or shows another event', () => {
		const { details } = setup();
		details.open('a');
		details.move(2);
		details.edit('title');
		expect(details.cursor).toBe('title');
		expect(details.editing).toBe('title');
		details.stopEditing();
		expect(details.editing).toBeNull();
		details.edit('title');
		details.open('b');
		expect(details.editing).toBeNull();
		details.edit('title');
		details.close();
		expect(details.editing).toBeNull();
	});

	it('closes by itself when its event goes away', () => {
		const { details, remove } = setup();
		details.open('a');
		remove('a');
		expect(details.event).toBeNull();
		expect(details.cursor).toBeNull();
	});
});
