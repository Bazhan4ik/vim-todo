import { z } from 'zod';

export interface Category {
	id: string;
	name: string;
	order: number;
}

const name = z.string().trim().min(1, 'Name is required.').max(40);
const id = z.string().min(1).max(64);

export const categoryInputSchema = z.object({ name });

/**
 * Create a category. Without `after` it goes last (settings page). With `after` it goes
 * right after that category (null = first), and `taskIds` move into it: that is how a
 * "#Name" line in the list splits a section.
 */
export const categoryCreateSchema = z.object({
	name,
	after: id.nullable().optional(),
	taskIds: z.array(id).max(5000).default([])
});

export const categoryReorderSchema = z.object({ ids: z.array(id).max(500) });

/** Put back a category deleted moments ago (Undo), with its old id and position. */
export const categoryRestoreSchema = z.object({ id, name, order: z.number().int() });

/** Created the first time the app runs against an empty database. */
export const DEFAULT_CATEGORIES = ['School', 'Personal', 'Job search'];
