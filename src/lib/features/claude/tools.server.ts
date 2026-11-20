// MCP tools exposed to Claude. One `server.registerTool` call per tool; to add a
// capability, add a block here. There is deliberately no delete tool.
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { emptyProperties, ESTIMATE_MINUTES, MAX_TAGS, normalizeTags, type TaskProperties } from '#lib/features/tasks/properties.ts';
import { createTask, updateTask } from '#lib/features/tasks/tasks.repo.server.ts';
import { newId, type TaskPatch } from '#lib/features/tasks/types.ts';
import { buildGetStartedBrief } from './brief.server';
import {
	describeNow,
	describeTask,
	findCategory,
	knownTags,
	loadContext,
	parseDue,
	resolveTask,
	sortForClaude,
	summarizeTask,
	type ClaudeContext
} from './context.server';

const text = (value: string) => ({ content: [{ type: 'text' as const, text: value }] });
const failure = (value: string) => ({ ...text(value), isError: true });

const taskRef = z
	.string()
	.min(1)
	.describe('Task id, or a few words from its title (e.g. "journal assignment").');
const dueField = z
	.string()
	.describe(
		'Deadline in the user\'s local time: "YYYY-MM-DD" (due that day) or "YYYY-MM-DDTHH:mm". Empty string clears it.'
	);
const noteField = z
	.string()
	.max(10_000)
	.describe("The task's note, shown in its details: e.g. how to begin, links, context. Replaces the whole note.");
const tagsField = z
	.array(z.string().max(30))
	.max(MAX_TAGS)
	.describe('Short labels like "Quick" or "Important". Replaces all tags; reuse tags already in use where they fit.');
const estimateField = z
	.number()
	.int()
	.min(ESTIMATE_MINUTES.min)
	.max(ESTIMATE_MINUTES.max)
	.describe('How long the task should take, in minutes. Importance notes use it.');

/** Tags spelled like the ones already in use ("quick" becomes "Quick"). */
function matchTags(tags: string[], ctx: ClaudeContext): string[] {
	const known = new Map(knownTags(ctx).map((tag) => [tag.toLowerCase(), tag]));
	return normalizeTags(tags.map((tag) => known.get(tag.trim().toLowerCase()) ?? tag));
}

/** The task properties given to create_task / update_task; a string when `due` doesn't read. */
function propertiesFrom(
	input: { note?: string; tags?: string[]; due?: string; estimate_minutes?: number | null },
	ctx: ClaudeContext
): Partial<TaskProperties> | string {
	const properties: Partial<TaskProperties> = {};
	if (input.note !== undefined) properties.note = input.note;
	if (input.tags !== undefined) properties.tags = matchTags(input.tags, ctx);
	if (input.estimate_minutes !== undefined) properties.estimate = input.estimate_minutes;
	if (input.due !== undefined) {
		const due = input.due ? parseDue(input.due) : { dueDate: null, dueTime: null };
		if (!due) return 'Could not read `due`. Use "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm".';
		Object.assign(properties, due);
	}
	return properties;
}

const noCategory = (name: string, ctx: ClaudeContext) =>
	failure(`No category "${name}". Use one of: ${ctx.categories.map((c) => c.name).join(', ') || '(there are none; leave category out)'}.`);

function unresolved(reference: string, candidates: { id: string }[], ctx: ClaudeContext) {
	if (candidates.length === 0) return failure(`No task matches "${reference}". Use list_tasks to see what exists.`);
	const lines = ctx.tasks.filter((t) => candidates.some((c) => c.id === t.id)).map((t) => summarizeTask(t, ctx));
	return failure(`Several tasks match "${reference}". Ask the user which one, then retry with its id:\n${lines.join('\n')}`);
}

export function registerTools(server: McpServer) {
	server.registerTool(
		'get_me_started',
		{
			title: 'Get me started on a task',
			description:
				'Use when the user writes "/get-me-started <task>" or asks for help starting or continuing a task from their todo list. Returns the task, its subtasks, the user\'s own note (often their plan for how to begin), deadline pressure, and guidance on how to help.',
			inputSchema: { task: taskRef },
			annotations: { readOnlyHint: true }
		},
		async ({ task }) => text(await buildGetStartedBrief(task))
	);

	server.registerTool(
		'list_tasks',
		{
			title: 'List tasks',
			description:
				"Lists the user's todo list, most urgent first, with importance notes computed from their Google Calendar. Use for questions like \"what should I work on?\".",
			inputSchema: {
				category: z.string().optional().describe('Only this category (by name).'),
				include_done: z.boolean().optional().describe('Also list finished tasks. Default false.'),
				search: z.string().optional().describe('Only tasks containing this text.')
			},
			annotations: { readOnlyHint: true }
		},
		async ({ category, include_done, search }) => {
			const ctx = await loadContext();
			let tasks = ctx.tasks;
			if (category) {
				const found = findCategory(ctx.categories, category);
				if (!found) return noCategory(category, ctx);
				tasks = tasks.filter((t) => t.categoryId === found.id);
			}
			if (!include_done) tasks = tasks.filter((t) => !t.done);
			if (search) {
				const needle = search.toLowerCase();
				tasks = tasks.filter((t) =>
					[t.title, t.properties.note, ...t.properties.tags, ...t.subtasks.map((s) => s.title)].some((s) =>
						s.toLowerCase().includes(needle)
					)
				);
			}
			const lines = sortForClaude(tasks, ctx).map((t) => summarizeTask(t, ctx));
			return text(
				[
					`Current time for the user: ${describeNow(ctx)}`,
					`Calendar connected: ${ctx.importance.calendarConnected ? 'yes' : 'no (importance is based on deadlines only)'}`,
					`Categories: ${ctx.categories.map((c) => c.name).join(', ') || 'none'}`,
					`Tags in use: ${knownTags(ctx).join(', ') || 'none'}`,
					'',
					lines.length ? lines.join('\n') : 'No tasks.'
				].join('\n')
			);
		}
	);

	server.registerTool(
		'get_task',
		{
			title: 'Get task details',
			description: 'Full details of one task: note, tags, deadline, time estimate, importance, subtasks.',
			inputSchema: { task: taskRef },
			annotations: { readOnlyHint: true }
		},
		async ({ task }) => {
			const ctx = await loadContext();
			const resolved = resolveTask(ctx, task);
			return resolved.task ? text(describeTask(resolved.task, ctx)) : unresolved(task, resolved.candidates, ctx);
		}
	);

	server.registerTool(
		'create_task',
		{
			title: 'Create task',
			description:
				"Adds a task to the user's todo list, at the top of its category. The category must already exist (see list_tasks); leave it out if none fits.",
			inputSchema: {
				title: z.string().min(1).max(300),
				note: noteField.optional(),
				tags: tagsField.optional(),
				category: z.string().optional().describe('Existing category name.'),
				due: dueField.optional(),
				estimate_minutes: estimateField.optional(),
				subtasks: z.array(z.string().min(1).max(300)).max(50).optional()
			}
		},
		async ({ title, note, tags, category, due, estimate_minutes, subtasks }) => {
			const ctx = await loadContext();
			const found = category ? findCategory(ctx.categories, category) : undefined;
			if (category && !found) return noCategory(category, ctx);
			const properties = propertiesFrom({ note, tags, due, estimate_minutes }, ctx);
			if (typeof properties === 'string') return failure(properties);
			const task = await createTask({
				title,
				categoryId: found?.id ?? null,
				properties,
				subtasks: (subtasks ?? []).map((t) => ({ id: newId(), title: t, done: false, properties: emptyProperties('subtask') }))
			});
			return text(`Created.\n${describeTask(task, await loadContext())}`);
		}
	);

	server.registerTool(
		'update_task',
		{
			title: 'Update task',
			description: 'Changes fields of a task, or marks it done / not done. Only pass the fields to change.',
			inputSchema: {
				task: taskRef,
				title: z.string().min(1).max(300).optional(),
				note: noteField.optional(),
				tags: tagsField.optional(),
				category: z.string().optional().describe('Existing category name. Empty string removes the category.'),
				due: dueField.optional(),
				estimate_minutes: estimateField.nullable().optional().describe('In minutes; null clears it.'),
				done: z.boolean().optional()
			}
		},
		async ({ task, title, note, tags, category, due, estimate_minutes, done }) => {
			const ctx = await loadContext();
			const resolved = resolveTask(ctx, task);
			if (!resolved.task) return unresolved(task, resolved.candidates, ctx);

			const patch: TaskPatch = {};
			if (title !== undefined) patch.title = title;
			if (done !== undefined) patch.done = done;
			if (category !== undefined) {
				const found = category ? findCategory(ctx.categories, category) : null;
				if (category && !found) return noCategory(category, ctx);
				patch.categoryId = found?.id ?? null;
			}
			const properties = propertiesFrom({ note, tags, due, estimate_minutes }, ctx);
			if (typeof properties === 'string') return failure(properties);
			if (Object.keys(properties).length) patch.properties = properties;
			await updateTask(resolved.task.id, patch);
			const fresh = await loadContext();
			const updated = fresh.tasks.find((t) => t.id === resolved.task.id);
			return text(`Updated.\n${updated ? describeTask(updated, fresh) : ''}`);
		}
	);

	server.registerTool(
		'add_subtasks',
		{
			title: 'Add subtasks',
			description: 'Appends checkbox subtasks to a task. Ask the user before saving a breakdown they have not seen.',
			inputSchema: {
				task: taskRef,
				subtasks: z.array(z.string().min(1).max(300)).min(1).max(30)
			}
		},
		async ({ task, subtasks }) => {
			const ctx = await loadContext();
			const resolved = resolveTask(ctx, task);
			if (!resolved.task) return unresolved(task, resolved.candidates, ctx);
			const updated = await updateTask(resolved.task.id, {
				subtasks: [
					...resolved.task.subtasks,
					...subtasks.map((t) => ({ id: newId(), title: t, done: false, properties: emptyProperties('subtask') }))
				]
			});
			return text(`Added ${subtasks.length} subtask(s).\n${updated ? describeTask(updated, ctx) : ''}`);
		}
	);

	server.registerTool(
		'set_subtask_done',
		{
			title: 'Check or uncheck a subtask',
			description: 'Marks one subtask done or not done.',
			inputSchema: {
				task: taskRef,
				subtask: z.string().min(1).describe('Subtask id, or a few words from its title.'),
				done: z.boolean()
			}
		},
		async ({ task, subtask, done }) => {
			const ctx = await loadContext();
			const resolved = resolveTask(ctx, task);
			if (!resolved.task) return unresolved(task, resolved.candidates, ctx);
			const needle = subtask.trim().toLowerCase();
			const matches = resolved.task.subtasks.filter(
				(s) => s.id === subtask.trim() || s.title.toLowerCase().includes(needle)
			);
			if (matches.length !== 1) {
				return failure(
					`${matches.length === 0 ? 'No subtask matches' : 'Several subtasks match'} "${subtask}".\n${describeTask(resolved.task, ctx)}`
				);
			}
			const updated = await updateTask(resolved.task.id, {
				subtasks: resolved.task.subtasks.map((s) => (s.id === matches[0].id ? { ...s, done } : s))
			});
			return text(`Done.\n${updated ? describeTask(updated, ctx) : ''}`);
		}
	);
}
