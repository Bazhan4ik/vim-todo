// Gathers the engine's inputs (tasks + calendar) and runs it.
import { DAY } from '#lib/core/time.ts';
import { getBusyEvents } from '#lib/features/calendar/calendar.server.ts';
import type { Task } from '#lib/features/tasks/types.ts';
import { IMPORTANCE_CONFIG } from './config';
import { computeImportance } from './engine';
import type { ImportanceReport } from './types';

export async function buildImportanceReport(
	tasks: Task[],
	tz: string,
	now = Date.now()
): Promise<ImportanceReport> {
	const horizon = now + IMPORTANCE_CONFIG.horizonDays * DAY;
	const calendar = await getBusyEvents(new Date(now), new Date(horizon));
	const busy = calendar.events.map((e) => ({ start: Date.parse(e.start), end: Date.parse(e.end) }));
	return {
		calendarConnected: calendar.connected,
		items: computeImportance({ now, tz, tasks, busy, calendarConnected: calendar.connected })
	};
}
