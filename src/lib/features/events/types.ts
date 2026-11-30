// Event data shapes and validation, shared by server and browser. An event is a span of
// real time (two instants), unlike a task's due date, which is a calendar value.
import { z } from 'zod';
import { DAY } from '#lib/core/time.ts';

export interface CalendarEvent {
	id: string;
	title: string;
	/** ISO instants; `end` is after `start`. */
	start: string;
	end: string;
	createdAt: string;
	updatedAt: string;
}

/** The longest an event can be. */
export const MAX_EVENT_DAYS = 7;

export const eventCreateSchema = z
	.object({
		title: z.string().trim().min(1).max(300),
		start: z.iso.datetime({ offset: true }),
		end: z.iso.datetime({ offset: true })
	})
	.refine(({ start, end }) => Date.parse(end) > Date.parse(start), { message: 'An event must end after it starts.', path: ['end'] })
	.refine(({ start, end }) => Date.parse(end) - Date.parse(start) <= MAX_EVENT_DAYS * DAY, {
		message: `An event can be at most ${MAX_EVENT_DAYS} days long.`,
		path: ['end']
	});

export type EventCreate = z.infer<typeof eventCreateSchema>;

/** `GET /api/events?from=&to=`: the events overlapping that span. */
export const eventRangeSchema = z
	.object({ from: z.iso.datetime({ offset: true }), to: z.iso.datetime({ offset: true }) })
	.refine(({ from, to }) => Date.parse(to) > Date.parse(from), { message: '`to` must be after `from`.', path: ['to'] });

/** `POST /api/events/delete` and `/restore`: events to move to the trash, or out of it. */
export const eventIdsSchema = z.object({ ids: z.array(z.string().min(1).max(64)).min(1).max(500) });
