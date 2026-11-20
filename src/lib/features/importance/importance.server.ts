// Gathers the engine's inputs (tasks + calendar) and runs it.
import { DAY } from '#lib/core/time.ts';
import { getBusyEvents } from '#lib/features/calendar/calendar.server.ts';
import { dueInstant } from '#lib/features/tasks/due.ts';
import type { Task } from '#lib/features/tasks/types.ts';
import { IMPORTANCE_CONFIG } from './config';
import { computeImportance, type EngineTask } from './engine';
import type { ImportanceReport } from './types';

/** The engine works with the instant a task is due (see tasks/due.ts). */
function engineTask(task: Task, tz: string): EngineTask {
	const { dueDate, dueTime } = task.properties;
	return {
		id: task.id,
		done: task.done,
		estimateMinutes: task.properties.estimate,
		dueAt: dueDate ? new Date(dueInstant(dueDate, dueTime, tz)).toISOString() : null,
		dueAllDay: !dueTime
	};
}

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
		items: computeImportance({ now, tz, tasks: tasks.map((t) => engineTask(t, tz)), busy, calendarConnected: calendar.connected })
	};
}
