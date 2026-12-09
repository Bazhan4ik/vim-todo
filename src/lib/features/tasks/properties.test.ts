import { describe, expect, it } from 'vitest';
import {
	carryProperties,
	detailLines,
	detailStart,
	emptyProperties,
	filledProperties,
	keysFor,
	normalizeTags,
	PROPERTIES,
	readProperties,
	subtaskPropertiesSchema,
	taskPropertiesPatchSchema,
	taskPropertiesSchema
} from './properties';
import { taskCreateSchema, taskPatchSchema } from './types';

const EMPTY = { tags: [], dueDate: null, dueTime: null, note: '', estimate: null };

describe('properties', () => {
	it('gives tasks tags, a note, a due date and time and a time estimate; subtasks tags and a note', () => {
		expect(keysFor('task')).toEqual(['tags', 'note', 'dueDate', 'dueTime', 'estimate']);
		expect(keysFor('subtask')).toEqual(['tags', 'note']);
	});

	it('fills in empty values for properties never set', () => {
		expect(taskPropertiesSchema.parse({})).toEqual(EMPTY);
		expect(subtaskPropertiesSchema.parse({})).toEqual({ tags: [], note: '' });
		expect(readProperties(undefined, 'task')).toEqual(EMPTY);
	});

	it('never shares one empty value between tasks', () => {
		const a = emptyProperties('task');
		const b = emptyProperties('task');
		expect(a.tags).not.toBe(b.tags);
		expect(taskPropertiesSchema.parse({}).tags).not.toBe(taskPropertiesSchema.parse({}).tags);
	});

	it('drops unknown keys and replaces invalid values when reading', () => {
		expect(readProperties({ note: 'hi', old: 1 }, 'task')).toEqual({ ...EMPTY, note: 'hi' });
		expect(readProperties({ note: 42, tags: 'x', dueDate: '2026-02-31' }, 'task')).toEqual(EMPTY);
		expect(readProperties({ note: 'n', tags: ['a'], dueDate: '2026-11-20' }, 'subtask')).toEqual({ tags: ['a'], note: 'n' });
	});

	it('validates a change without filling in the rest', () => {
		expect(taskPropertiesPatchSchema.parse({ note: 'x' })).toEqual({ note: 'x' });
		expect(taskPropertiesPatchSchema.parse({ tags: [' Quick '] })).toEqual({ tags: ['Quick'] });
		expect(taskPropertiesPatchSchema.safeParse({ note: 'x'.repeat(10_001) }).success).toBe(false);
		expect(taskPropertiesPatchSchema.safeParse({ tags: ['x'.repeat(31)] }).success).toBe(false);
	});

	it('keeps what both have when a task becomes a subtask or back', () => {
		expect(carryProperties({ ...EMPTY, tags: ['Quick'], note: 'n', estimate: 30 }, 'subtask')).toEqual({ tags: ['Quick'], note: 'n' });
		expect(carryProperties({ tags: ['Quick'], note: 'n' }, 'task')).toEqual({ ...EMPTY, tags: ['Quick'], note: 'n' });
	});

	it('lists the properties that have a value', () => {
		expect(filledProperties({ ...EMPTY, note: '  ' }, 'task')).toEqual([]);
		expect(filledProperties({ ...EMPTY, tags: ['Quick'], dueDate: '2026-11-20', note: 'call' }, 'task')).toEqual([
			'tags',
			'note',
			'dueDate'
		]);
	});

	it('lays out the details pane: title, then the properties; the cursor starts on the tags', () => {
		expect(detailLines('task')).toEqual(['title', 'tags', 'note', 'dueDate', 'dueTime', 'estimate']);
		expect(detailLines('subtask')).toEqual(['title', 'tags', 'note']);
		expect(detailStart('task')).toBe('tags');
		expect(detailStart('subtask')).toBe('tags');
	});
});

describe('due date and time', () => {
	// Both have `text` and `alsoSet` (optional on properties in general).
	const dueDate = { ...PROPERTIES.dueDate, text: PROPERTIES.dueDate.text!, alsoSet: PROPERTIES.dueDate.alsoSet! };
	const dueTime = { ...PROPERTIES.dueTime, text: PROPERTIES.dueTime.text!, alsoSet: PROPERTIES.dueTime.alsoSet! };

	it('are typed as dd-mm-yyyy and hh-mm, stored as ISO date and 24-hour time', () => {
		expect(dueDate.text.parse('20-11-2026', '2026-11-19')).toEqual({ value: '2026-11-20' });
		expect(dueDate.text.parse('20', '2026-11-19')).toEqual({ value: '2026-11-20' });
		expect(dueDate.text.parse('', '2026-11-19')).toEqual({ value: null });
		expect(dueDate.text.parse('nope', '2026-11-19')).toBeNull();
		expect(dueDate.text.format('2026-11-20')).toBe('20-11-2026');
		expect(dueDate.text.hint).toBe('dd-mm-yyyy');
		expect(dueTime.text.hint).toBe('hh-mm');
		expect(dueTime.text.parse('10', '2026-11-19')).toEqual({ value: '10:00' });
		expect(dueTime.text.parse('18', '2026-11-19')).toEqual({ value: '18:00' });
		expect(dueTime.text.format('09:30')).toBe('09-30');
		expect(dueDate.describe('2026-11-20')).toBe('Fri 20 Nov 2026');
	});

	it('clearing the date clears the time; a time without a date means today', () => {
		expect(dueDate.alsoSet(null, {}, '2026-11-19')).toEqual({ dueTime: null });
		expect(dueDate.alsoSet('2026-11-20', {}, '2026-11-19')).toEqual({});
		expect(dueTime.alsoSet('10:00', { dueDate: null }, '2026-11-19')).toEqual({ dueDate: '2026-11-19' });
		expect(dueTime.alsoSet('10:00', { dueDate: '2026-12-01' }, '2026-11-19')).toEqual({});
	});

	it('rejects stored values that are not real dates or times', () => {
		expect(taskPropertiesPatchSchema.safeParse({ dueDate: '2026-13-01' }).success).toBe(false);
		expect(taskPropertiesPatchSchema.safeParse({ dueTime: '25:00' }).success).toBe(false);
		expect(taskPropertiesPatchSchema.safeParse({ dueDate: null, dueTime: null }).success).toBe(true);
	});
});

describe('time estimate', () => {
	const estimate = { ...PROPERTIES.estimate, text: PROPERTIES.estimate.text! };

	it('is typed like 1h 30m and stored in minutes', () => {
		expect(estimate.text.parse('1h 30m', '2026-11-19')).toEqual({ value: 90 });
		expect(estimate.text.parse('45m', '2026-11-19')).toEqual({ value: 45 });
		expect(estimate.text.parse('', '2026-11-19')).toEqual({ value: null });
		expect(estimate.text.format(90)).toBe('1h 30m');
		expect(estimate.describe(120)).toBe('2h');
		expect(estimate.text.hint).toBe('1h 30m');
	});

	it('refuses what does not read or is out of range', () => {
		expect(estimate.text.parse('soon', '2026-11-19')).toBeNull();
		expect(estimate.text.parse('2m', '2026-11-19')).toBeNull();
		expect(estimate.text.parse('200h', '2026-11-19')).toBeNull();
		expect(taskPropertiesPatchSchema.safeParse({ estimate: 3 }).success).toBe(false);
		expect(taskPropertiesPatchSchema.safeParse({ estimate: null }).success).toBe(true);
	});
});

describe('normalizeTags', () => {
	it('trims, drops empty ones and duplicates ignoring case', () => {
		expect(normalizeTags([' Quick ', '', 'quick', 'Big  one'])).toEqual(['Quick', 'Big one']);
	});

	it('caps length and count', () => {
		expect(normalizeTags(['x'.repeat(40)])).toEqual(['x'.repeat(30)]);
		expect(normalizeTags(Array.from({ length: 25 }, (_, i) => `t${i}`))).toHaveLength(20);
	});
});

describe('task schemas', () => {
	it('gives a new task and its subtasks every property, empty', () => {
		const task = taskCreateSchema.parse({ title: 'x', subtasks: [{ id: 's', title: 's', done: false }] });
		expect(task.properties).toEqual(EMPTY);
		expect(task.subtasks[0].properties).toEqual({ tags: [], note: '' });
	});

	it('leaves properties out of a change unless given', () => {
		expect(taskPatchSchema.parse({ title: 'x' })).toEqual({ title: 'x' });
		expect(taskPatchSchema.parse({ properties: { note: 'n' } })).toEqual({ properties: { note: 'n' } });
	});
});
