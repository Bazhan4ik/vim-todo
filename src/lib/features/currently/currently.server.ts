// Where the Currently list is kept: one setting (see core/settings.server.ts).
import { deleteSetting, getSetting, setSetting } from '#lib/core/settings.server.ts';
import type { Entry } from './types';

const SETTING_KEY = 'currently';

/** The Currently list, in order. Its tasks may since have been deleted or done. */
export async function getEntries(): Promise<Entry[]> {
	return (await getSetting<Entry[]>(SETTING_KEY)) ?? [];
}

export async function setEntries(entries: Entry[]): Promise<void> {
	if (entries.length === 0) await deleteSetting(SETTING_KEY);
	else await setSetting(SETTING_KEY, entries);
}
