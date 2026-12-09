import { describe, expect, it } from 'vitest';
import { pickBestMatch, searchTasks } from './search';
import type { Task } from './types';

const task = (id: string, title: string, overrides: Partial<Task> = {}): Task => ({
	id,
	title,
	categoryId: null,
	done: false,
	doneAt: null,
	subtasks: [],
	properties: { tags: [], dueDate: null, dueTime: null, note: '', estimate: null },
	order: 0,
	createdAt: '2026-11-01T00:00:00.000Z',
	updatedAt: '2026-11-01T00:00:00.000Z',
	deletedAt: null,
	...overrides
});

const tasks = [
	task('journal', 'COMMST journal assignment about culture in communication', {
		properties: { tags: ['School'], dueDate: null, dueTime: null, note: 'research definition of culture, pick one point to discuss in the journal', estimate: null }
	}),
	task('resume', 'Update resume', { subtasks: [{ id: 's1', title: 'Add internship', done: false, properties: { tags: [], note: '' } }] }),
	task('laundry', 'Do laundry')
];

describe('task search', () => {
	it('finds a task from a loose phrase', () => {
		const matches = searchTasks(tasks, 'journal assignment');
		expect(pickBestMatch(matches)?.id).toBe('journal');
	});

	it('looks inside notes, tags and subtasks', () => {
		expect(searchTasks(tasks, 'internship')[0].task.id).toBe('resume');
		expect(searchTasks(tasks, 'definition of culture')[0].task.id).toBe('journal');
		expect(searchTasks(tasks, 'school')[0].task.id).toBe('journal');
	});

	it('returns nothing for an unrelated query', () => {
		expect(searchTasks(tasks, 'dentist')).toEqual([]);
	});

	it('refuses to guess between equally good matches', () => {
		const twins = [task('a', 'Math homework 1'), task('b', 'Math homework 2')];
		expect(pickBestMatch(searchTasks(twins, 'math homework'))).toBeNull();
	});

	it('prefers open tasks over finished ones', () => {
		const pair = [task('old', 'Lab report', { done: true }), task('new', 'Lab report')];
		expect(pickBestMatch(searchTasks(pair, 'lab report'))?.id).toBe('new');
	});
});
