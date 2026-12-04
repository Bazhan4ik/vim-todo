// Where the week's rows are in its scrolling area (`[data-week-scroller]`, see WeekView):
// all ROW_PX tall, one under another below PAD_PX of room, so which are in view follows
// from how far it is scrolled. Keeps the cursor in view, and finds the rows for `H` / `L`.
import { ROWS } from './week';

/** How tall a row is. */
export const ROW_PX = 24;
/** Room above the first row and below the last, for their time labels. */
export const PAD_PX = 8;
/** Kept between the cursor and the top or bottom of the view, as the list does. */
const MARGIN_PX = 48;

export interface WeekScreen {
	/** The first and the last row wholly in view; null while the week isn't drawn. */
	inView(): { first: number; last: number } | null;
	/** Scrolls as little as it takes to show `row` with MARGIN_PX to spare. */
	reveal(row: number): void;
	/** Scrolls so `row` is in the middle. */
	center(row: number): void;
}

/** The rows in scrolling element `element` (null while it isn't drawn). */
export function weekScreen(element: () => HTMLElement | null): WeekScreen {
	const top = (row: number) => PAD_PX + row * ROW_PX;
	return {
		inView() {
			const area = element();
			if (!area) return null;
			const first = Math.ceil((area.scrollTop - PAD_PX) / ROW_PX);
			const last = Math.floor((area.scrollTop + area.clientHeight - PAD_PX) / ROW_PX) - 1;
			return { first: Math.max(0, first), last: Math.min(ROWS.length - 1, last) };
		},
		reveal(row) {
			const area = element();
			if (!area) return;
			const { scrollTop, clientHeight } = area;
			if (top(row) - MARGIN_PX < scrollTop) area.scrollTop = top(row) - MARGIN_PX;
			else if (top(row + 1) + MARGIN_PX > scrollTop + clientHeight) area.scrollTop = top(row + 1) + MARGIN_PX - clientHeight;
		},
		center(row) {
			const area = element();
			if (area) area.scrollTop = top(row) - (area.clientHeight - ROW_PX) / 2;
		}
	};
}
