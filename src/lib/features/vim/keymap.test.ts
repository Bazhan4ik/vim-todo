import { describe, expect, it } from 'vitest';
import { addToCount, keyName, match } from './keymap';

describe('match', () => {
	it('runs single keys at once', () => {
		expect(match([], 'j')).toEqual({ command: 'down', pending: [] });
	});

	it('waits for the rest of a sequence', () => {
		const first = match([], '>');
		expect(first).toEqual({ command: null, pending: ['>'] });
		expect(match(first.pending, '>')).toEqual({ command: 'indent', pending: [] });
	});

	it('ignores unbound keys', () => {
		expect(match([], 'q')).toEqual({ command: null, pending: [] });
	});

	it('drops a broken sequence and tries the key on its own', () => {
		expect(match(['>'], 'j')).toEqual({ command: 'down', pending: [] });
		expect(match(['>'], '<')).toEqual({ command: null, pending: ['<'] });
		expect(match(['>'], 'q')).toEqual({ command: null, pending: [] });
		// "z" starts "za"; "zj" is not a sequence, but "j" still moves.
		expect(match(['z'], 'j')).toEqual({ command: 'down', pending: [] });
		expect(match(['z'], 'a')).toEqual({ command: 'fold', pending: [] });
		expect(match(['z'], 'o')).toEqual({ command: 'fold-open', pending: [] });
		expect(match(['z'], 'c')).toEqual({ command: 'fold-close', pending: [] });
		expect(match(['z'], 'z')).toEqual({ command: 'center', pending: [] });
	});

	it('jumps between sections with } and {', () => {
		expect(match([], '}')).toEqual({ command: 'next-section', pending: [] });
		expect(match([], '{')).toEqual({ command: 'previous-section', pending: [] });
	});

	it('tells H and L from h and l', () => {
		expect(match([], 'H')).toEqual({ command: 'screen-top', pending: [] });
		expect(match([], 'L')).toEqual({ command: 'screen-bottom', pending: [] });
		expect(match([], 'M')).toEqual({ command: 'screen-middle', pending: [] });
		expect(match([], 'l')).toEqual({ command: 'right', pending: [] });
	});

	it('goes to the bottom with G, half a page with Ctrl+D / Ctrl+U', () => {
		expect(match([], 'G')).toEqual({ command: 'bottom', pending: [] });
		expect(match(['g'], 'G')).toEqual({ command: 'bottom', pending: [] });
		expect(match([], keyName('d', true))).toEqual({ command: 'half-page-down', pending: [] });
		expect(match([], keyName('u', true))).toEqual({ command: 'half-page-up', pending: [] });
		// Ctrl+d is not d (delete starts with d), and other Ctrl keys stay the browser's.
		expect(match([], keyName('d', true)).pending).toEqual([]);
		expect(match([], keyName('c', true))).toEqual({ command: null, pending: [] });
	});

	it('tells gt from gT and gg', () => {
		expect(match(['g'], 't')).toEqual({ command: 'next-tab', pending: [] });
		expect(match(['g'], 'T')).toEqual({ command: 'previous-tab', pending: [] });
		expect(match(['g'], 'g')).toEqual({ command: 'to-tabs', pending: [] });
	});

	it('treats named keys as one key', () => {
		expect(match([], keyName('Escape'))).toEqual({ command: 'cancel', pending: [] });
		expect(match(['<'], keyName('Escape'))).toEqual({ command: 'cancel', pending: [] });
		// "E" is not the start of "<Escape>".
		expect(match([], 'E')).toEqual({ command: null, pending: [] });
	});
});

describe('keyName', () => {
	it('keeps characters and wraps named keys', () => {
		expect(keyName('j')).toBe('j');
		expect(keyName('<')).toBe('<');
		expect(keyName('Escape')).toBe('<Escape>');
		expect(keyName('d', true)).toBe('<C-d>');
	});
});

describe('addToCount', () => {
	it('reads digits typed before a command, not starting with 0', () => {
		expect(addToCount('', '5')).toBe('5');
		expect(addToCount('1', '0')).toBe('10');
		expect(addToCount('', '0')).toBeNull();
		expect(addToCount('3', 'j')).toBeNull();
	});
});
