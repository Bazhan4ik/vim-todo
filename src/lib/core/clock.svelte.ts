// "What time is it for the person looking at the screen?" `now` stays null during
// server rendering (the server doesn't know the browser's timezone) and starts
// ticking once the page is mounted, so time-dependent labels render client-side only.
import { browserTimeZone, MINUTE } from './time';

export class Clock {
	now = $state<number | null>(null);
	tz = $state('UTC');

	/**
	 * Call from onMount; returns the cleanup function. Ticks as each minute begins, so
	 * labels like "in 5 min" change when the time does.
	 */
	start(): () => void {
		this.tz = browserTimeZone();
		this.now = Date.now();
		let timer: ReturnType<typeof setTimeout>;
		// A little past the minute: a timer may fire a few ms early.
		const wait = () => MINUTE - (Date.now() % MINUTE) + 20;
		const tick = () => {
			this.now = Date.now();
			timer = setTimeout(tick, wait());
		};
		timer = setTimeout(tick, wait());
		return () => clearTimeout(timer);
	}
}
