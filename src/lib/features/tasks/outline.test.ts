import { describe, expect, it } from 'vitest';
import {
	buildView,
	countLabel,
	deletePlan,
	draftSlot,
	droppedFields,
	foldParent,
	indentPlan,
	lineTexts,
	nestedSubtasks,
	outdentPlan,
	pastedSectionOrder,
	pastedSubtasks,
	pastedTaskOrder,
	pastePlan,
	registerFrom,
	registerLines,
	restoreSubtasks,
	sectionName,
	splitPlan,
	togglePlan,
	type Register
} from './outline';
import { MAX_SUBTASKS, type Task } from './types';

const task = (id: string, overrides: Partial<Task> = {}): Task => ({
	id,
	title: id,
	categoryId: null,
	done: false,
	doneAt: null,
	subtasks: [],
	properties: props(),
	order: 0,
	createdAt: '2026-11-01T00:00:00.000Z',
	updatedAt: '2026-11-01T00:00:00.000Z',
	deletedAt: null,
	...overrides
});

const props = (p: Partial<Task['properties']> = {}): Task['properties'] => ({ tags: [], dueDate: null, dueTime: null, note: '', estimate: null, ...p });
const sub = (id: string, done = false) => ({ id, title: id, done, properties: { tags: [], note: '' } });

// u, lost (no category) | School: s1 [s1a, s1b], s2 | Empty: (nothing) | Job: j1
const categories = [
	{ id: 'school', name: 'School' },
	{ id: 'empty', name: 'Empty' },
	{ id: 'job', name: 'Job' }
];
const tasks = [
	task('u'),
	task('s1', { categoryId: 'school', subtasks: [sub('s1a'), sub('s1b')] }),
	task('j1', { categoryId: 'job' }),
	task('s2', { categoryId: 'school' }),
	task('lost', { categoryId: 'deleted-category' })
];
const view = buildView(tasks, categories);
const ids = (v = view) => v.lines.map((l) => l.id);

describe('lineTexts', () => {
	const noted = [
		task('t', {
			title: 'task1',
			categoryId: 'school',
			properties: props({ tags: ['Quick'], note: 'pattern' }),
			subtasks: [{ id: 'st', title: 'Read', done: false, properties: { tags: ['Lab'], note: 'more pattern' } }]
		})
	];

	it('gives a title its name, a task and a subtask their title and tags, never a note', () => {
		const texts = lineTexts(buildView(noted, categories));
		expect(texts.get('school')).toEqual(['School']);
		expect(texts.get('t')).toEqual(['task1', 'Quick']);
		expect(texts.get('st')).toEqual(['Read', 'Lab']);
		expect([...texts.values()].flat()).not.toContain('pattern');
	});

	it('puts the prefix first, as the line shows it', () => {
		const texts = lineTexts(buildView(noted, categories), (t) => (t.categoryId === 'school' ? 'School' : null));
		expect(texts.get('t')).toEqual(['School', 'task1', 'Quick']);
		expect(lineTexts(buildView([task('u')], categories), () => null).get('u')).toEqual(['u']);
	});

	it('has each line of the view it is given (the page gives it one without folds), nothing hidden', () => {
		const folded = buildView(tasks, categories, new Set(['s1b']), new Set(['school']));
		expect([...lineTexts(folded).keys()]).toEqual(ids(folded));
		expect(lineTexts(buildView(tasks, categories, new Set(['s1b']))).has('s1a')).toBe(true);
		expect(lineTexts(buildView(tasks, categories, new Set(['s1b']))).has('s1b')).toBe(false);
	});
});

describe('buildView', () => {
	it('lists tasks without a category first, then each category with its title', () => {
		expect(ids()).toEqual(['u', 'lost', 'school', 's1', 's1a', 's1b', 's2', 'empty', 'job', 'j1']);
		expect(view.sections.map((s) => [s.id, s.tasks.map((t) => t.id)])).toEqual([
			[null, ['u', 'lost']],
			['school', ['s1', 's2']],
			['empty', []],
			['job', ['j1']]
		]);
	});

	it('marks each line with its kind and section', () => {
		const byId = Object.fromEntries(view.lines.map((l) => [l.id, l]));
		expect(byId.school).toMatchObject({ kind: 'section', sectionId: 'school', taskId: null });
		expect(byId.s1a).toMatchObject({ kind: 'subtask', sectionId: 'school', taskId: 's1' });
		expect(byId.u).toMatchObject({ kind: 'task', sectionId: null });
	});

	it('leaves out hidden lines', () => {
		const hidden = buildView(tasks, categories, new Set(['s1a', 'job', 'j1', 'u']));
		expect(ids(hidden)).toEqual(['lost', 'school', 's1', 's1b', 's2', 'empty']);
	});

	it('keeps showing the subtasks of finished tasks', () => {
		const done = buildView([task('d', { done: true, subtasks: [sub('d1')] })], []);
		expect(ids(done)).toEqual(['d', 'd1']);
	});
});

describe('folds', () => {
	it('can fold titles with tasks and tasks with subtasks', () => {
		expect([...view.foldable]).toEqual(['school', 'job', 's1']);
		// Not with only yanked subtasks under it.
		expect(buildView(tasks, categories, new Set(['s1a', 's1b'])).foldable.has('s1')).toBe(false);
	});

	it('keeps the folded line and leaves out what is under it, but not from the sections', () => {
		const folded = buildView(tasks, categories, new Set(), new Set(['s1', 'job']));
		expect(ids(folded)).toEqual(['u', 'lost', 'school', 's1', 's2', 'empty', 'job']);
		expect(folded.sections.find((s) => s.id === 'job')!.tasks.map((t) => t.id)).toEqual(['j1']);
		expect([...folded.folded]).toEqual(['s1', 'job']);
		const school = buildView(tasks, categories, new Set(), new Set(['school', 's1']));
		expect(ids(school)).toEqual(['u', 'lost', 'school', 'empty', 'job', 'j1']);
	});

	it('ignores folds on lines with nothing under them', () => {
		const folded = buildView(tasks, categories, new Set(), new Set(['empty', 'u', 'gone']));
		expect(ids(folded)).toEqual(ids());
		expect(folded.folded.size).toBe(0);
	});

	it('knows which line each line folds under', () => {
		const byId = Object.fromEntries(view.lines.map((l) => [l.id, l]));
		expect(foldParent(byId.s1a)).toBe('s1');
		expect(foldParent(byId.s1)).toBe('school');
		expect(foldParent(byId.u)).toBeNull();
		expect(foldParent(byId.school)).toBeNull();
	});
});

describe('draftSlot', () => {
	it('puts the task next to a task, or next to the parent of a subtask', () => {
		expect(draftSlot(view, 's1', 'below')).toEqual({ sectionId: 'school', position: { anchorId: 's1', side: 'below' } });
		expect(draftSlot(view, 's1b', 'above')).toEqual({ sectionId: 'school', position: { anchorId: 's1', side: 'above' } });
	});

	it('puts it first in a section when opened below its title', () => {
		expect(draftSlot(view, 'school', 'below')).toEqual({ sectionId: 'school', position: { anchorId: 's1', side: 'above' } });
		expect(draftSlot(view, 'empty', 'below')).toEqual({ sectionId: 'empty', position: null });
	});

	it('puts it last in the section above when opened above a title', () => {
		expect(draftSlot(view, 'school', 'above')).toEqual({ sectionId: null, position: { anchorId: 'lost', side: 'below' } });
		expect(draftSlot(view, 'job', 'above')).toEqual({ sectionId: 'empty', position: null });
	});

	it('goes to the top of an empty list', () => {
		expect(draftSlot(buildView([], []), null, 'below')).toEqual({ sectionId: null, position: null });
	});
});

describe('splitPlan', () => {
	it('moves the tasks below the new title into the new category', () => {
		expect(splitPlan(view, draftSlot(view, 's1', 'below'))).toEqual({ afterSectionId: 'school', taskIds: ['s2'] });
		expect(splitPlan(view, draftSlot(view, 's1', 'above'))).toEqual({ afterSectionId: 'school', taskIds: ['s1', 's2'] });
		expect(splitPlan(view, draftSlot(view, 'u', 'below'))).toEqual({ afterSectionId: null, taskIds: ['lost'] });
	});

	it('takes no tasks at the end of a section', () => {
		expect(splitPlan(view, draftSlot(view, 'job', 'above'))).toEqual({ afterSectionId: 'empty', taskIds: [] });
	});
});

describe('indentPlan', () => {
	it('nests into the task above the topmost selected task, within its section', () => {
		expect(indentPlan(view, ['s2'])).toEqual({ parentId: 's1', ids: ['s2'] });
		expect(indentPlan(view, ['lost'])).toEqual({ parentId: 'u', ids: ['lost'] });
	});

	it('does not cross a title', () => {
		expect(indentPlan(view, ['s1'])).toBeNull();
		expect(indentPlan(view, ['j1'])).toBeNull();
	});

	it('ignores subtask and title lines', () => {
		expect(indentPlan(view, ['school', 's1a'])).toBeNull();
	});
});

describe('outdentPlan', () => {
	it('groups subtask lines by parent, skipping other lines', () => {
		expect(outdentPlan(view.lines, ['s1b', 'school', 's1a', 'u'])).toEqual([
			{ parentId: 's1', subtaskIds: ['s1a', 's1b'] }
		]);
	});
});

describe('deletePlan', () => {
	it('deletes whole tasks and lone subtasks', () => {
		expect(deletePlan(view.lines, ['s1b', 's2'])).toEqual({
			sectionIds: [],
			taskIds: ['s2'],
			subtasks: [{ parentId: 's1', subtaskIds: ['s1b'] }]
		});
	});

	it('does not list subtasks separately when their task goes too', () => {
		expect(deletePlan(view.lines, ['s1', 's1a'])).toEqual({ sectionIds: [], taskIds: ['s1'], subtasks: [] });
	});

	it('deletes a category with everything in it, listed once', () => {
		expect(deletePlan(view.lines, ['school', 's1', 's1a'])).toEqual({
			sectionIds: ['school'],
			taskIds: [],
			subtasks: []
		});
	});
});

describe('register', () => {
	it('holds a whole category when its title is yanked', () => {
		expect(registerFrom(view.lines, ['school', 's1'])).toEqual({ kind: 'section', sectionId: 'school' });
		expect(registerLines(view.lines, { kind: 'section', sectionId: 'school' })).toEqual(
			new Set(['school', 's1', 's1a', 's1b', 's2'])
		);
	});

	it('holds tasks if any task line was yanked, ignoring lone subtasks', () => {
		expect(registerFrom(view.lines, ['s1b', 's2'])).toEqual({ kind: 'tasks', taskIds: ['s2'] });
		expect(registerLines(view.lines, { kind: 'tasks', taskIds: ['s1'] })).toEqual(new Set(['s1', 's1a', 's1b']));
	});

	it('holds subtasks when only subtask lines were yanked', () => {
		expect(registerFrom(view.lines, ['s1b'])).toEqual({ kind: 'subtasks', items: [{ parentId: 's1', subtaskId: 's1b' }] });
		expect(registerFrom(view.lines, [])).toBeNull();
	});
});

describe('pastePlan', () => {
	const tasksReg: Register = { kind: 'tasks', taskIds: ['u'] };
	const subsReg: Register = { kind: 'subtasks', items: [{ parentId: 's1', subtaskId: 's1a' }] };
	const sectionReg: Register = { kind: 'section', sectionId: 'job' };

	it('pastes tasks below the cursor’s task, into its section', () => {
		expect(pastePlan(view, tasksReg, 's1a')).toEqual({ kind: 'tasks', sectionId: 'school', at: { after: 's1' }, markerId: 's1' });
	});

	it('pastes tasks first in a section when on its title', () => {
		expect(pastePlan(view, tasksReg, 'school')).toEqual({ kind: 'tasks', sectionId: 'school', at: { before: 's1' }, markerId: 'school' });
		expect(pastePlan(view, tasksReg, 'empty')).toEqual({ kind: 'tasks', sectionId: 'empty', at: null, markerId: 'empty' });
	});

	it('pastes subtasks below a subtask or task, never on a title', () => {
		expect(pastePlan(view, subsReg, 's2')).toEqual({ kind: 'subtasks', targetId: 's2', markerId: 's2' });
		expect(pastePlan(view, subsReg, 'school')).toBeNull();
	});

	it('pastes a category after the cursor’s whole section', () => {
		expect(pastePlan(view, sectionReg, 's1a')).toEqual({ kind: 'section', afterSectionId: 'school', markerId: 's2' });
		expect(pastePlan(view, sectionReg, 'empty')).toEqual({ kind: 'section', afterSectionId: 'empty', markerId: 'empty' });
		expect(pastePlan(view, sectionReg, 'u')).toEqual({ kind: 'section', afterSectionId: null, markerId: 'lost' });
	});

	it('marks a folded section under its title', () => {
		const folded = buildView(tasks, categories, new Set(), new Set(['school']));
		expect(pastePlan(folded, sectionReg, 'school')).toEqual({ kind: 'section', afterSectionId: 'school', markerId: 'school' });
	});
});

describe('pastedTaskOrder', () => {
	const all = ['a', 'b', 'c', 'd'];

	it('moves the tasks after or before a task, in register order', () => {
		expect(pastedTaskOrder(all, ['a', 'b'], { after: 'c' })).toEqual(['c', 'a', 'b', 'd']);
		expect(pastedTaskOrder(all, ['d'], { before: 'b' })).toEqual(['a', 'd', 'b', 'c']);
	});

	it('moves them to the end without a neighbour, skipping unknown ids', () => {
		expect(pastedTaskOrder(all, ['a', 'zzz'], null)).toEqual(['b', 'c', 'd', 'a']);
	});
});

describe('pastedSectionOrder', () => {
	it('moves a category after another, or first', () => {
		expect(pastedSectionOrder(['a', 'b', 'c'], 'a', 'b')).toEqual(['b', 'a', 'c']);
		expect(pastedSectionOrder(['a', 'b', 'c'], 'c', null)).toEqual(['c', 'a', 'b']);
	});
});

describe('pastedSubtasks', () => {
	const two = [task('a', { subtasks: [sub('a1'), sub('a2')] }), task('b', { subtasks: [sub('b1')] })];

	it('moves subtasks below a subtask, across tasks', () => {
		expect(Object.fromEntries(pastedSubtasks(two, [{ parentId: 'b', subtaskId: 'b1' }], 'a1')!)).toEqual({
			a: [sub('a1'), sub('b1'), sub('a2')],
			b: []
		});
	});

	it('appends to a task’s subtasks when the target is a task line', () => {
		expect(Object.fromEntries(pastedSubtasks(two, [{ parentId: 'a', subtaskId: 'a1' }], 'b')!)).toEqual({
			a: [sub('a2')],
			b: [sub('b1'), sub('a1')]
		});
	});

	it('is null for an unknown target', () => {
		expect(pastedSubtasks(two, [{ parentId: 'a', subtaskId: 'a1' }], 'zzz')).toBeNull();
	});
});

describe('nestedSubtasks', () => {
	it('appends each child, followed by its own subtasks at the same level', () => {
		const parent = task('a', { subtasks: [sub('a1')] });
		const b = task('b', { done: true, subtasks: [sub('b1', true)] });
		expect(nestedSubtasks(parent, [b, task('c')], ['nb', 'nc'])).toEqual([
			sub('a1'),
			{ id: 'nb', title: 'b', done: true, properties: { tags: [], note: '' } },
			sub('b1', true),
			{ id: 'nc', title: 'c', done: false, properties: { tags: [], note: '' } }
		]);
	});

	it('keeps the tags and note of a task that becomes a subtask, not its due date', () => {
		const child = task('b', { properties: props({ tags: ['Quick'], note: 'remember', dueDate: '2026-11-20' }) });
		expect(nestedSubtasks(task('a'), [child], ['nb'])).toEqual([
			{ id: 'nb', title: 'b', done: false, properties: { tags: ['Quick'], note: 'remember' } }
		]);
	});

	it('refuses to go over the subtask limit', () => {
		const parent = task('a', { subtasks: Array.from({ length: MAX_SUBTASKS }, (_, i) => sub(`s${i}`)) });
		expect(nestedSubtasks(parent, [task('b')], ['new'])).toBeNull();
	});
});

describe('countLabel', () => {
	it('names both kinds, singular or plural', () => {
		expect(countLabel(1, 0)).toBe('1 task');
		expect(countLabel(0, 3)).toBe('3 subtasks');
		expect(countLabel(2, 1)).toBe('2 tasks and 1 subtask');
	});
});

describe('restoreSubtasks', () => {
	it('puts deleted subtasks back where they were, keeping later changes', () => {
		const before = [sub('a'), sub('b'), sub('c')];
		const current = [sub('a', true), sub('c'), sub('new')];
		expect(restoreSubtasks(before, current, new Set(['b']))).toEqual([sub('a', true), sub('b'), sub('c'), sub('new')]);
	});
});

describe('droppedFields', () => {
	it('is null when nothing is lost, else names it', () => {
		expect(droppedFields([task('a')])).toBeNull();
		expect(
			droppedFields([task('a', { categoryId: 'c', properties: props({ tags: ['Quick'] }) }), task('b', { properties: props({ estimate: 30 }) })])
		).toBe('category and time estimate');
		// The tags and note move along into the subtask; a due date can't.
		expect(droppedFields([task('a', { properties: props({ tags: ['Quick'], note: 'call first' }) })])).toBeNull();
		expect(droppedFields([task('a', { properties: props({ tags: ['Quick'], dueDate: '2026-11-20' }) })])).toBe('due date');
	});
});

describe('sectionName', () => {
	it('reads a # title as a category name', () => {
		expect(sectionName('#Exams')).toBe('Exams');
		expect(sectionName('# Job search ')).toBe('Job search');
		expect(sectionName('#')).toBe('');
		expect(sectionName('Buy #milk')).toBeNull();
	});
});

describe('togglePlan', () => {
	const v = buildView(
		[task('a', { subtasks: [sub('a1', true), sub('a2')] }), task('b', { done: true })],
		[]
	);

	it('marks everything done unless all of it already is', () => {
		expect(togglePlan(v, ['a'])).toEqual({ taskIds: ['a'], subtasks: [], done: true });
		expect(togglePlan(v, ['b'])).toEqual({ taskIds: ['b'], subtasks: [], done: false });
		expect(togglePlan(v, ['a1', 'b'])).toEqual({
			taskIds: ['b'],
			subtasks: [{ parentId: 'a', subtaskIds: ['a1'] }],
			done: false
		});
		expect(togglePlan(v, ['a1', 'a2'])).toMatchObject({ done: true });
	});
});
