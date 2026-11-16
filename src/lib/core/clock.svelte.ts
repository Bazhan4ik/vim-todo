// "What time is it for the person looking at the screen?" `now` stays null during
// server rendering (the server doesn't know the browser's timezone) and starts
// ticking once the page is mounted, so time-dependent labels render client-side only.
import { browserTimeZone, MINUTE } from './time';

export class Clock {
	now = $state<number | null>(null);
	tz = $state('UTC');

	/** Call from onMount; returns the cleanup function. */
	start(): () => void {
		this.tz = browserTimeZone();
		this.now = Date.now();
		const timer = setInterval(() => (this.now = Date.now()), MINUTE);
		return () => clearInterval(timer);
	}
}
