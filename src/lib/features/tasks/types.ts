// Task data shapes and validation, shared by server and browser.
import { z } from 'zod';

export interface Subtask {
	id: string;
	title: string;
	done: boolean;
}

export interface Task {
	id: string;
	title: string;
	/** "First steps": a short note on how to begin. Also read by Claude. */
	description: string;
	categoryId: string | null;
	done: boolean;
	doneAt: string | null;
	/** ISO instant. For all-day deadlines this is 23:59 local time on the due day. */
	dueAt: string | null;
	dueAllDay: boolean;
	/** How long the task should take; null = use the importance default. */
	estimateMinutes: number | null;
	subtasks: Subtask[];
	/** Manual list position; lower comes first. */
	order: number;
	createdAt: string;
	updatedAt: string;
	deletedAt: string | null;
}

const fields = {
	title: z.string().trim().min(1, 'Title is required.').max(300),
	description: z.string().max(5000),
	categoryId: z.string().max(64).nullable(),
	dueAt: z.iso.datetime().nullable(),
	dueAllDay: z.boolean(),
	estimateMinutes: z.number().int().min(5).max(6000).nullable(),
	subtasks: z
		.array(
			z.object({
				id: z.string().min(1).max(64),
				title: z.string().trim().min(1).max(300),
				done: z.boolean()
			})
		)
		.max(100)
};

export const taskCreateSchema = z.object({
	title: fields.title,
	description: fields.description.default(''),
	categoryId: fields.categoryId.default(null),
	dueAt: fields.dueAt.default(null),
	dueAllDay: fields.dueAllDay.default(true),
	estimateMinutes: fields.estimateMinutes.default(null),
	subtasks: fields.subtasks.default([]),
	/** Where to insert the task; omitted = top of the list. */
	position: z
		.object({ anchorId: z.string().max(64), side: z.enum(['above', 'below']) })
		.optional()
});

export const taskPatchSchema = z.object({ ...fields, done: z.boolean() }).partial();

export const reorderSchema = z.object({ ids: z.array(z.string().max(64)).max(5000) });

export type TaskCreate = z.input<typeof taskCreateSchema>;
export type TaskPatch = z.output<typeof taskPatchSchema>;
export type TaskPosition = NonNullable<TaskCreate['position']>;

export function newId(): string {
	return crypto.randomUUID();
}
