// The task being worked on now (one at a time, or none), and since when. Kept as a task
// id, so the task itself stays where it is in the list; the Currently line only points at it.
import { z } from 'zod';

export const currentSchema = z.object({
	taskId: z.string().min(1).max(64),
	/** When work on it started (ISO); null if unknown (kept before this was stored). */
	startedAt: z.string().datetime().nullable()
});

export type Current = z.infer<typeof currentSchema>;

/** The body of `POST /api/currently` and what `GET` returns: null = none. */
export const currentlySchema = z.object({ current: currentSchema.nullable() });

export type Currently = z.infer<typeof currentlySchema>;
