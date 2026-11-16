/**
 * overdue – deadline has passed
 * now     – waiting any longer means it likely won't get done in time
 * soon    – time is getting tight, or it is due within a day
 * later   – comfortable; nothing to say
 */
export type ImportanceLevel = 'overdue' | 'now' | 'soon' | 'later';

export interface Importance {
	taskId: string;
	level: ImportanceLevel;
	/** One-sentence explanation shown next to the task. Null when there is nothing to flag. */
	note: string | null;
	/** Usable minutes between now and the deadline (null if not analysed). */
	freeMinutes: number | null;
	/** Estimated minutes this task needs. */
	neededMinutes: number;
}

export interface ImportanceReport {
	calendarConnected: boolean;
	items: Record<string, Importance>;
}

export const LEVEL_RANK: Record<ImportanceLevel, number> = { overdue: 0, now: 1, soon: 2, later: 3 };
