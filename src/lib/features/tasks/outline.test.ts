import { describe, expect, it } from 'vitest';
import {
	droppedFields,
	indentPlan,
	nestedSubtasks,
	outdentPlan,
	taskAbove,
	taskLines,
	taskOf
} from './outline';
import { MAX_SUBTASKS, type Task } from './types';

const task = (id: string, overrides: Partial<Task> = {}): Task => ({
	id,
	title: id,
	description: '',
	categoryId: null,
	done: false,
	doneAt: null,
	dueAt: null,
	dueAllDay: false,
	estimateMinutes: null,
	subtasks: [],
	order: 0,
	createdAt: '2026-11-01T00:00:00.000Z',
	updatedAt: '2026-11-01T00:00:00.000Z',
	deletedAt: null,
	...overrides
});

const sub = (id: string, done = false) => ({ id, title: id, done });

describe('taskLines', () => {
	it('lists each task followed by its subtasks', () => {
		const lines = taskLines([task('a', { subtasks: [sub('a1'), sub('a2')] }), task('b')]);
		expect(lines).toEqual([
			{ id: 'a', taskId: 'a', subtaskId: null },
			{ id: 'a1', taskId: 'a', subtaskId: 'a1' },
			{ id: 'a2', taskId: 'a', subtaskId: 'a2' },
			{ id: 'b', taskId: 'b', subtaskId: null }
		]);
	});

	it('skips the subtasks of finished tasks, which are not shown', () => {
		const lines = taskLines([task('a', { done: true, subtasks: [sub('a1')] })]);
		expect(lines.map((l) => l.id)).toEqual(['a']);
	});
});

describe('taskOf', () => {
	const tasks = [task('a', { subtasks: [sub('a1')] }), task('b')];

	it('finds the task for a task or subtask line', () => {
		expect(taskOf(tasks, 'b')).toBe('b');
		expect(taskOf(tasks, 'a1')).toBe('a');
		expect(taskOf(tasks, 'zzz')).toBeNull();
	});
});

describe('taskAbove', () => {
	const tasks = [task('a'), task('b')];

	it('is the previous task, or null for the first', () => {
		expect(taskAbove(tasks, 'b')?.id).toBe('a');
		expect(taskAbove(tasks, 'a')).toBeNull();
		expect(taskAbove(tasks, 'zzz')).toBeNull();
	});
});

describe('nestedSubtasks', () => {
	it('appends each child, followed by its own subtasks at the same level', () => {
		const parent = task('a', { subtasks: [sub('a1')] });
		const b = task('b', { done: true, subtasks: [sub('b1', true)] });
		expect(nestedSubtasks(parent, [b, task('c')], ['nb', 'nc'])).toEqual([
			sub('a1'),
			{ id: 'nb', title: 'b', done: true },
			sub('b1', true),
			{ id: 'nc', title: 'c', done: false }
		]);
	});

	it('refuses to go over the subtask limit', () => {
		const parent = task('a', {
			subtasks: Array.from({ length: MAX_SUBTASKS }, (_, i) => sub(`s${i}`))
		});
		expect(nestedSubtasks(parent, [task('b')], ['new'])).toBeNull();
	});
});

describe('indentPlan', () => {
	const tasks = [task('a', { subtasks: [sub('a1')] }), task('b', { subtasks: [sub('b1')] }), task('c')];

	it('nests into the task above the topmost selected task', () => {
		expect(indentPlan(tasks, ['b'])).toEqual({ parentId: 'a', ids: ['b'] });
		expect(indentPlan(tasks, ['c', 'b1', 'b'])).toEqual({ parentId: 'a', ids: ['b', 'c'] });
	});

	it('ignores subtask lines', () => {
		expect(indentPlan(tasks, ['a1', 'b'])).toEqual({ parentId: 'a', ids: ['b'] });
		expect(indentPlan(tasks, ['b1'])).toBeNull();
	});

	it('does nothing when the topmost task is the first one', () => {
		expect(indentPlan(tasks, ['a', 'b'])).toBeNull();
	});
});

describe('outdentPlan', () => {
	const lines = taskLines([
		task('a', { subtasks: [sub('a1'), sub('a2'), sub('a3')] }),
		task('b', { subtasks: [sub('b1')] })
	]);

	it('groups subtask lines by parent, in list order', () => {
		expect(outdentPlan(lines, ['b1', 'a3', 'a1', 'b'])).toEqual([
			{ parentId: 'a', subtaskIds: ['a1', 'a3'] },
			{ parentId: 'b', subtaskIds: ['b1'] }
		]);
	});

	it('is empty for task lines only', () => {
		expect(outdentPlan(lines, ['a', 'b'])).toEqual([]);
	});
});

describe('droppedFields', () => {
	it('is null when nothing is lost', () => {
		expect(droppedFields([task('a', { description: '  ' })])).toBeNull();
	});

	it('names what is lost across all the tasks', () => {
		expect(droppedFields([task('a', { dueAt: '2026-11-20T23:59:00.000Z' })])).toBe('due date');
		expect(
			droppedFields([task('a', { description: 'x', categoryId: 'c' }), task('b', { estimateMinutes: 30 })])
		).toBe('first steps, category and time estimate');
	});
});
