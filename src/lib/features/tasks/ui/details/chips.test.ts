import { describe, expect, it } from 'vitest';
import { chipKey, finalTags, type ChipState } from './chips';

const state = (tags: string[], caret = tags.length, text = ''): ChipState => ({ tags, caret, text });
const atStart = { atStart: true, atEnd: true };
const inText = { atStart: false, atEnd: true };
const run = (s: ChipState, key: string, caret = atStart) => {
	const result = chipKey(s, key, caret);
	return result.handled ? { ...result.state, finish: result.finish ?? false } : 'not handled';
};

describe('chip editor keys', () => {
	it('turns typed text into a chip with Enter (or a comma)', () => {
		expect(run(state(['A'], 1, 'Quick'), 'Enter', inText)).toEqual({ tags: ['A', 'Quick'], caret: 2, text: '', finish: false });
		expect(run(state([], 0, 'Big '), ',', inText)).toEqual({ tags: ['Big'], caret: 1, text: '', finish: false });
	});

	it('adds the chip where the caret is', () => {
		expect(run(state(['A', 'C'], 1, 'B'), 'Enter', inText)).toMatchObject({ tags: ['A', 'B', 'C'], caret: 2 });
	});

	it('does not add duplicates (ignoring case)', () => {
		expect(run(state(['Quick'], 1, 'quick'), 'Enter', inText)).toMatchObject({ tags: ['Quick'], text: '' });
	});

	it('finishes with Enter on nothing typed, or Esc', () => {
		expect(run(state(['A']), 'Enter')).toMatchObject({ finish: true });
		expect(run(state(['A'], 1, 'B'), 'Escape', inText)).toMatchObject({ tags: ['A', 'B'], finish: true });
	});

	it('removes the whole chip before the caret with Backspace', () => {
		expect(run(state(['A', 'B']), 'Backspace')).toMatchObject({ tags: ['A'], caret: 1 });
		expect(run(state(['A', 'B'], 1), 'Backspace')).toMatchObject({ tags: ['B'], caret: 0 });
		// Nothing before the caret: nothing to remove, the text box gets the key.
		expect(run(state(['A', 'B'], 0), 'Backspace')).toBe('not handled');
	});

	it('leaves Backspace inside typed text to the text box', () => {
		expect(run(state(['A'], 1, 'Qu'), 'Backspace', inText)).toBe('not handled');
		// With the text caret at the very start of the typed text, the chip before goes.
		expect(run(state(['A'], 1, 'Qu'), 'Backspace', { atStart: true, atEnd: false })).toMatchObject({ tags: [], text: 'Qu' });
	});

	it('moves over a whole chip with the arrows', () => {
		expect(run(state(['A', 'B']), 'ArrowLeft')).toMatchObject({ caret: 1 });
		expect(run(state(['A', 'B'], 1), 'ArrowLeft')).toMatchObject({ caret: 0 });
		expect(run(state(['A', 'B'], 0), 'ArrowLeft')).toBe('not handled');
		expect(run(state(['A', 'B'], 0), 'ArrowRight')).toMatchObject({ caret: 1 });
		expect(run(state(['A', 'B']), 'ArrowRight')).toBe('not handled');
		expect(run(state(['A', 'B'], 1), 'Home')).toMatchObject({ caret: 0 });
		expect(run(state(['A', 'B'], 0), 'End')).toMatchObject({ caret: 2 });
	});

	it('leaves the arrows to the text box while something is typed', () => {
		expect(run(state(['A'], 1, 'Qu'), 'ArrowLeft', inText)).toBe('not handled');
	});

	it('removes the chip after the caret with Delete', () => {
		expect(run(state(['A', 'B'], 0), 'Delete')).toMatchObject({ tags: ['B'], caret: 0 });
	});

	it('saves typed text as one more tag when editing ends', () => {
		expect(finalTags(state(['A'], 1, ' B '))).toEqual(['A', 'B']);
		expect(finalTags(state(['A'], 1, ''))).toEqual(['A']);
	});
});
