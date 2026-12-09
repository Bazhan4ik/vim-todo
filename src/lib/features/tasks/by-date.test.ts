import { describe, expect, it } from 'vitest';
import { buildDateView, DATE_LAYOUT, dateDraftSlot, datePastePlan } from './by-date';
import type { Task } from './types';

const task = (id: string, due: [string | null, string | null] = [null, null], overrides: Partial<Task> = {}): Task => ({
	id,
	title: id,
	categoryId: null,
	done: false,
	doneAt: null,
	subtasks: [],
	properties: { tags: [], note: '', dueDate: due[0], dueTime: due[1], estimate: null },
	order: 0,
	createdAt: '2026-11-01T00:00:00.000Z',
	updatedAt: '2026-11-01T00:00:00.000Z',
	deletedAt: null,
	...overrides
});
const sub = (id: string) => ({ id, title: id, done: false, properties: { tags: [], note: '' } });

// In list order.
const tasks = [
	task('none1'),
	task('fri-evening', ['2026-11-20', '18:00'], { categoryId: 'work', subtasks: [sub('fe1')] }),
	task('fri', ['2026-11-20', null], { categoryId: 'home' }),
	task('overdue', ['2026-11-01', null]),
	task('fri-morning', ['2026-11-20', '09:00']),
	task('none2', [null, null], { categoryId: 'work' }),
	task('fri-too', ['2026-11-20', null])
];
const categories = [
	{ id: 'work', name: 'Work' },
	{ id: 'home', name: 'Home' }
];
const view = buildDateView(tasks, categories);
const ids = (v = view) => v.lines.map((l) => l.id);

describe('buildDateView', () => {
	it('sorts by due date and time, a date alone at the end of its day, no date last, ties in list order', () => {
		expect(ids()).toEqual(['overdue', 'fri-morning', 'fri-evening', 'fe1', 'fri', 'fri-too', 'none1', 'none2']);
	});

	it('leaves out done tasks, but not done subtasks of open ones', () => {
		const done = { ...sub('fe1'), done: true };
		const mixed = [
			task('open', ['2026-11-20', null], { subtasks: [done] }),
			task('finished', ['2026-11-19', null], { done: true, subtasks: [sub('f1')] })
		];
		expect(ids(buildDateView(mixed, categories))).toEqual(['open', 'fe1']);
	});

	it('is one section without a title, every line in it', () => {
		expect(view.sections).toHaveLength(1);
		expect(view.sections[0].id).toBeNull();
		expect(view.lines.every((l) => l.sectionId === null && l.kind !== 'section')).toBe(true);
	});

	it('hides and folds like the list', () => {
		expect(ids(buildDateView(tasks, categories, new Set(['overdue', 'fe1'])))).not.toContain('overdue');
		const folded = buildDateView(tasks, categories, new Set(), new Set(['fri-evening', 'work']));
		expect(ids(folded)).toEqual(['overdue', 'fri-morning', 'fri-evening', 'fri', 'fri-too', 'none1', 'none2']);
		expect([...folded.folded]).toEqual(['fri-evening']);
	});

	it('folds a subtask under its task only: no titles here', () => {
		const line = (id: string) => view.lines.find((l) => l.id === id)!;
		expect(DATE_LAYOUT.foldParent(line('fe1'))).toBe('fri-evening');
		expect(DATE_LAYOUT.foldParent({ ...line('fri-evening'), sectionId: 'work' })).toBeNull();
	});
});

describe('dateDraftSlot', () => {
	it('gives the new task the category and due date of the task it is opened next to', () => {
		expect(dateDraftSlot(view, 'fe1', 'below')).toEqual({
			sectionId: null,
			position: { anchorId: 'fri-evening', side: 'below' },
			fields: { categoryId: 'work', properties: { dueDate: '2026-11-20', dueTime: '18:00' } }
		});
		expect(dateDraftSlot(view, 'none2', 'above').fields).toEqual({
			categoryId: 'work',
			properties: { dueDate: null, dueTime: null }
		});
	});

	it('goes to the top of an empty list', () => {
		expect(dateDraftSlot(buildDateView([], []), null, 'below')).toEqual({ sectionId: null, position: null });
	});
});

describe('datePastePlan', () => {
	it('puts tasks under the cursor’s task, with its due date', () => {
		expect(datePastePlan(view, { kind: 'tasks', taskIds: ['none1'] }, 'fe1')).toEqual({
			kind: 'tasks',
			sectionId: null,
			at: { after: 'fri-evening' },
			markerId: 'fri-evening',
			due: { dueDate: '2026-11-20', dueTime: '18:00' }
		});
		expect(datePastePlan(view, { kind: 'tasks', taskIds: ['fri'] }, 'none2')).toMatchObject({
			due: { dueDate: null, dueTime: null }
		});
	});

	it('moves subtasks as on the list, and has no place for a category', () => {
		const subs = { kind: 'subtasks' as const, items: [{ parentId: 'fri-evening', subtaskId: 'fe1' }] };
		expect(datePastePlan(view, subs, 'fri')).toEqual({ kind: 'subtasks', targetId: 'fri', markerId: 'fri' });
		expect(datePastePlan(view, { kind: 'section', sectionId: 'work' }, 'fri')).toBeNull();
	});
});
