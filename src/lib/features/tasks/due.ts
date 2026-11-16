// Conversions between a task's stored deadline and the <input type="date|time"> values
// in the editor. Browser-local time.

const pad = (n: number) => String(n).padStart(2, '0');

export function dueToInputs(dueAt: string | null, allDay: boolean): { date: string; time: string } {
	if (!dueAt) return { date: '', time: '' };
	const d = new Date(dueAt);
	return {
		date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
		time: allDay ? '' : `${pad(d.getHours())}:${pad(d.getMinutes())}`
	};
}

/** No time means "due that day": stored as 23:59 with dueAllDay = true. */
export function inputsToDue(date: string, time: string): { dueAt: string | null; dueAllDay: boolean } {
	if (!date) return { dueAt: null, dueAllDay: true };
	const parsed = new Date(`${date}T${time || '23:59'}:00`);
	if (Number.isNaN(parsed.getTime())) return { dueAt: null, dueAllDay: true };
	return { dueAt: parsed.toISOString(), dueAllDay: !time };
}

export const ESTIMATE_OPTIONS = [
	{ minutes: 15, label: '15 min' },
	{ minutes: 30, label: '30 min' },
	{ minutes: 60, label: '1 hour' },
	{ minutes: 120, label: '2 hours' },
	{ minutes: 180, label: '3 hours' },
	{ minutes: 300, label: '5 hours' },
	{ minutes: 480, label: '8 hours' },
	{ minutes: 960, label: '16 hours' }
];
