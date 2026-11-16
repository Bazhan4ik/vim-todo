import { z } from 'zod';

export interface Category {
	id: string;
	name: string;
	order: number;
}

export const categoryInputSchema = z.object({
	name: z.string().trim().min(1, 'Name is required.').max(40)
});

/** Created the first time the app runs against an empty database. */
export const DEFAULT_CATEGORIES = ['School', 'Personal', 'Job search'];
