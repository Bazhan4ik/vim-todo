// Tunable assumptions of the importance engine.

export const IMPORTANCE_CONFIG = {
	/** Hours of the day that count as usable time (local time, 24h clock). */
	awakeFrom: { hour: 8, minute: 0 },
	awakeUntil: { hour: 23, minute: 0 },
	/** Used when a task has no time estimate. */
	defaultEstimateMinutes: 60,
	/** Free gaps shorter than this are not counted as usable time. */
	minWindowMinutes: 20,
	/** Deadlines further away than this are not analysed (and the calendar is not read that far). */
	horizonDays: 14,
	/** "soon" when free time before the deadline is less than this multiple of the work due by then. */
	tightFactor: 2,
	/** "soon" when the deadline is closer than this, however free the calendar is. */
	soonWithinHours: 24
} as const;

export type ImportanceConfig = typeof IMPORTANCE_CONFIG;
