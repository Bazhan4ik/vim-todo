// Loads everything the Claude connector needs to talk about tasks, and renders
// tasks as plain text for the model. Used by tools.server.ts and prompts.server.ts.
import { formatClock, formatDay, formatDuration, parseLocalDateTime } from '#lib/core/time.ts';
import { resolveTimeZone } from '#lib/core/timezone.server.ts';
import { listCategories } from '#lib/features/categories/categories.repo.server.ts';
import type { Category } from '#lib/features/categories/types.ts';
import { buildImportanceReport } from '#lib/features/importance/importance.server.ts';
import { LEVEL_RANK, type ImportanceReport } from '#lib/features/importance/types.ts';
import { pickBestMatch, searchTasks } from '#lib/features/tasks/search.ts';
import { listTasks } from '#lib/features/tasks/tasks.repo.server.ts';
import type { Task } from '#lib/features/tasks/types.ts';

export interface ClaudeContext {
	now: number;
	tz: string;
	tasks: Task[];
	categories: Category[];
	categoryNames: Record<string, string>;
	importance: ImportanceReport;
}

export async function loadContext(): Promise<ClaudeContext> {
	const now = Date.now();
	const tz = resolveTimeZone();
	const [tasks, categories] = await Promise.all([listTasks(), listCategories()]);
	const importance = await buildImportanceReport(tasks, tz, now);
	const categoryNames = Object.fromEntries(categories.map((c) => [c.id, c.name]));
	return { now, tz, tasks, categories, categoryNames, importance };
}

export function findCategory(categories: Category[], name: string): Category | undefined {
	const wanted = name.trim().toLowerCase();
	return categories.find((c) => c.name.toLowerCase() === wanted);
}

/** Resolves a task by id, or by a loose phrase. Returns candidates when the phrase is ambiguous. */
export function resolveTask(
	ctx: ClaudeContext,
	reference: string
): { task: Task } | { task: null; candidates: Task[] } {
	const byId = ctx.tasks.find((t) => t.id === reference.trim());
	if (byId) return { task: byId };
	const matches = searchTasks(ctx.tasks, reference, ctx.categoryNames);
	const best = pickBestMatch(matches);
	return best ? { task: best } : { task: null, candidates: matches.map((m) => m.task) };
}

/** "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" in the user's timezone -> stored fields. */
export function parseDue(due: string, tz: string): { dueAt: string; dueAllDay: boolean } | null {
	const parsed = parseLocalDateTime(due, tz);
	return parsed ? { dueAt: new Date(parsed.ms).toISOString(), dueAllDay: parsed.allDay } : null;
}

export function describeNow(ctx: ClaudeContext): string {
	const date = new Intl.DateTimeFormat('en-US', {
		timeZone: ctx.tz,
		weekday: 'long',
		month: 'long',
		day: 'numeric',
		year: 'numeric'
	}).format(ctx.now);
	return `${date}, ${formatClock(ctx.now, ctx.tz)} (${ctx.tz})`;
}

function describeDue(task: Task, ctx: ClaudeContext): string {
	if (!task.dueAt) return 'none';
	const ms = Date.parse(task.dueAt);
	const date = new Intl.DateTimeFormat('en-US', {
		timeZone: ctx.tz,
		weekday: 'short',
		month: 'short',
		day: 'numeric'
	}).format(ms);
	const time = task.dueAllDay ? 'end of day' : formatClock(ms, ctx.tz);
	return `${formatDay(ms, ctx.now, ctx.tz)} (${date}, ${time})`;
}

/** One line per task, for lists. */
export function summarizeTask(task: Task, ctx: ClaudeContext): string {
	const parts = [`${task.done ? '[x]' : '[ ]'} ${task.title}`];
	if (task.categoryId && ctx.categoryNames[task.categoryId]) parts.push(`category: ${ctx.categoryNames[task.categoryId]}`);
	if (task.dueAt) parts.push(`due: ${describeDue(task, ctx)}`);
	if (task.subtasks.length) {
		parts.push(`subtasks: ${task.subtasks.filter((s) => s.done).length}/${task.subtasks.length} done`);
	}
	const importance = ctx.importance.items[task.id];
	if (importance?.note) parts.push(`importance: ${importance.level} (${importance.note})`);
	parts.push(`id: ${task.id}`);
	return `- ${parts.join(' | ')}`;
}

/** Full detail for a single task. */
export function describeTask(task: Task, ctx: ClaudeContext): string {
	const importance = ctx.importance.items[task.id];
	const lines = [
		`Title: ${task.title}`,
		`Id: ${task.id}`,
		`Status: ${task.done ? 'done' : 'open'}`,
		`Category: ${(task.categoryId && ctx.categoryNames[task.categoryId]) || 'none'}`,
		`Due: ${describeDue(task, ctx)}`,
		`Time estimate: ${task.estimateMinutes ? formatDuration(task.estimateMinutes) : 'not set'}`
	];
	if (importance?.note) lines.push(`Importance: ${importance.level}. ${importance.note}`);
	lines.push(
		`First steps (the user's own note on how to begin): ${task.description.trim() || '(empty)'}`
	);
	if (task.subtasks.length) {
		lines.push('Subtasks:');
		for (const sub of task.subtasks) lines.push(`  ${sub.done ? '[x]' : '[ ]'} ${sub.title} (subtask id: ${sub.id})`);
	} else {
		lines.push('Subtasks: none');
	}
	return lines.join('\n');
}

/** Open tasks first, most urgent on top; then finished ones. */
export function sortForClaude(tasks: Task[], ctx: ClaudeContext): Task[] {
	const rank = (t: Task) => {
		if (t.done) return 10;
		const level = ctx.importance.items[t.id]?.level;
		return level ? LEVEL_RANK[level] : 5;
	};
	return [...tasks].sort((a, b) => rank(a) - rank(b) || a.order - b.order);
}
