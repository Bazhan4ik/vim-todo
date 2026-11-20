import { beforeEach, describe, expect, it } from 'vitest';
import { canUndo, clearUndo, remember, undo, UNDO_LIMIT } from './undo.svelte';

describe('undo', () => {
	beforeEach(() => clearUndo());

	it('undoes the newest step first', async () => {
		const done: string[] = [];
		remember('first', () => done.push('first'));
		remember('second', () => done.push('second'));
		await undo();
		await undo();
		expect(done).toEqual(['second', 'first']);
		expect(canUndo()).toBe(false);
	});

	it('keeps only the last steps', async () => {
		const done: number[] = [];
		for (let i = 0; i < UNDO_LIMIT + 3; i++) remember(`step ${i}`, () => done.push(i));
		while (await undo());
		expect(done).toEqual(Array.from({ length: UNDO_LIMIT }, (_, i) => UNDO_LIMIT + 2 - i));
	});

	it('undoes a specific step (a toast’s Undo button) and only once', async () => {
		const done: string[] = [];
		const a = remember('a', () => done.push('a'));
		remember('b', () => done.push('b'));
		expect(await undo(a)).toBe(true);
		expect(await undo(a)).toBe(false);
		await undo();
		expect(done).toEqual(['a', 'b']);
	});

	it('says when there is nothing to undo', async () => {
		expect(await undo()).toBe(false);
	});

	it('waits for an async reverse before the next undo', async () => {
		const done: string[] = [];
		remember('slow', () => new Promise((r) => setTimeout(() => r(done.push('slow')), 10)));
		await undo();
		expect(done).toEqual(['slow']);
	});
});
