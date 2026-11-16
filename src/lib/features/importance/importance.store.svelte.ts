// Browser-side importance state: fetches /api/importance and keeps it fresh.
import { api } from '#lib/core/api.ts';
import { browserTimeZone } from '#lib/core/time.ts';
import type { Importance, ImportanceReport } from './types';

const REFRESH_DELAY_MS = 400;

export class ImportanceStore {
	items = $state<Record<string, Importance>>({});
	calendarConnected = $state(false);
	#timer: ReturnType<typeof setTimeout> | undefined;

	for(taskId: string): Importance | undefined {
		return this.items[taskId];
	}

	/** Debounced: safe to call on every task change. */
	refresh() {
		clearTimeout(this.#timer);
		this.#timer = setTimeout(() => this.#load(), REFRESH_DELAY_MS);
	}

	async #load() {
		try {
			const report = await api.get<ImportanceReport>(
				`/api/importance?tz=${encodeURIComponent(browserTimeZone())}`
			);
			this.items = report.items;
			this.calendarConnected = report.calendarConnected;
		} catch {
			// Importance is advisory; the list works without it.
		}
	}
}
