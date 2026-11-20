// Fuzzy lookup of tasks by a loose human phrase ("journal assignment").
// Pure; used by the Claude connector.
import type { Task } from './types';

const STOP_WORDS = new Set(['the', 'a', 'an', 'my', 'for', 'on', 'of', 'to', 'in', 'and', 'task']);

function normalize(text: string): string {
	return text
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^\p{L}\p{N}\s]/gu, ' ')
		.replace(/\s+/g, ' ')
		.trim();
}

export interface TaskMatch {
	task: Task;
	score: number;
}

/** 0 = no match. Title hits weigh most; open tasks beat finished ones. */
export function scoreTask(task: Task, query: string, categoryName = ''): number {
	const q = normalize(query);
	if (!q) return 0;
	const words = q.split(' ');
	const tokens = words.filter((w) => !STOP_WORDS.has(w));
	const terms = tokens.length ? tokens : words;

	const title = normalize(task.title);
	const body = normalize(
		[task.properties.note, ...task.properties.tags, categoryName, ...task.subtasks.map((s) => s.title)].join(' ')
	);

	let score = 0;
	for (const term of terms) {
		if (title.includes(term)) score += 3;
		else if (body.includes(term)) score += 1;
	}
	if (score === 0) return 0;
	score /= terms.length;
	if (title.includes(q)) score += 2;
	if (title === q) score += 2;
	return task.done ? score * 0.5 : score;
}

export function searchTasks(
	tasks: Task[],
	query: string,
	categoryNames: Record<string, string> = {},
	limit = 5
): TaskMatch[] {
	return tasks
		.map((task) => ({
			task,
			score: scoreTask(task, query, task.categoryId ? categoryNames[task.categoryId] : '')
		}))
		.filter((match) => match.score > 0)
		.sort((a, b) => b.score - a.score)
		.slice(0, limit);
}

/**
 * The single task a query clearly refers to, or null when nothing matches or
 * several tasks match about equally well.
 */
export function pickBestMatch(matches: TaskMatch[]): Task | null {
	if (matches.length === 0) return null;
	if (matches.length === 1) return matches[0].task;
	return matches[0].score >= matches[1].score * 1.3 ? matches[0].task : null;
}
