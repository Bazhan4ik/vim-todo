// The tasks (or subtasks) to work on, in the order they were added: the first is the one
// being worked on now, the others wait their turn (see queue.ts). Kept as ids, so the
// tasks stay where they are in the list; the Currently lines only point at them.
import { z } from 'zod';

export const entrySchema = z.object({
	taskId: z.string().min(1).max(64),
	/** One of the task's subtasks, or null for the task itself. */
	subtaskId: z.string().min(1).max(64).nullable(),
	/** When work on it started (ISO), set when it becomes the first; null before (or if unknown). */
	startedAt: z.string().datetime().nullable()
});

export type Entry = z.infer<typeof entrySchema>;

export const MAX_ENTRIES = 100;

/** The body of `POST /api/currently` and what `GET` returns: none = nothing to work on. */
export const currentlySchema = z.object({ entries: z.array(entrySchema).max(MAX_ENTRIES) });

export type Currently = z.infer<typeof currentlySchema>;
