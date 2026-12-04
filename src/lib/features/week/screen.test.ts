import { describe, expect, it } from 'vitest';
import { weekScreen } from './screen';

// A scroller 240px tall (10 rows of 24px), scrolled `scrollTop` down; the rows start 8px down.
function area(scrollTop: number) {
	const element = { scrollTop, clientHeight: 240 } as HTMLElement;
	return { element, screen: weekScreen(() => element) };
}

describe('weekScreen', () => {
	it('knows the rows wholly in view', () => {
		// Row 9 is 224–248px, past the bottom.
		expect(area(0).screen.inView()).toEqual({ first: 0, last: 8 });
		// Row 0 is 8–32px, row 1 32–56px: from 20px, row 1 is the first whole one.
		expect(area(20).screen.inView()).toEqual({ first: 1, last: 9 });
		expect(area(32).screen.inView()).toEqual({ first: 1, last: 10 });
		expect(weekScreen(() => null).inView()).toBeNull();
	});

	it('scrolls as little as it takes to show a row with room to spare', () => {
		const { element, screen } = area(240);
		screen.reveal(12); // 296–320px: in view
		expect(element.scrollTop).toBe(240);
		screen.reveal(20); // 488–512px, plus 48: the bottom at 560
		expect(element.scrollTop).toBe(320);
		screen.reveal(5); // 128px, less 48
		expect(element.scrollTop).toBe(80);
	});

	it('centres a row', () => {
		const { element, screen } = area(0);
		screen.center(20); // 488px down, 108px above it
		expect(element.scrollTop).toBe(380);
	});
});
