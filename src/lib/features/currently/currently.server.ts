// Where the task being worked on is kept: one setting (see core/settings.server.ts).
import { deleteSetting, getSetting, setSetting } from '#lib/core/settings.server.ts';
import type { Current } from './types';

const SETTING_KEY = 'currently';

/** The task being worked on, or null. It may since have been deleted or done. */
export async function getCurrent(): Promise<Current | null> {
	const stored = await getSetting<Current | string>(SETTING_KEY);
	// At first only the task id was kept.
	return typeof stored === 'string' ? { taskId: stored, startedAt: null } : stored;
}

export async function setCurrent(current: Current | null): Promise<void> {
	if (current === null) await deleteSetting(SETTING_KEY);
	else await setSetting(SETTING_KEY, current);
}
