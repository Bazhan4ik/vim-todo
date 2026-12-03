import { describe, expect, it } from 'vitest';
import { bodyWithTitle, noteTitle, plain, splitNote, withContent, withHead, withTitle } from './format';
import { sortNotes, type Note } from './types';

describe('noteTitle', () => {
	it('is the first line without its heading marks', () => {
		expect(noteTitle('# Reading list\n\nBooks to get.')).toBe('Reading list');
		expect(noteTitle('\n\n  Just text  \nmore')).toBe('Just text');
	});
	it('is "Untitled" for an empty note', () => {
		expect(noteTitle('')).toBe('Untitled');
		expect(noteTitle('#  \n')).toBe('Untitled');
	});
});

describe('splitNote', () => {
	it('is the first line as written and the rest, without blank lines around it', () => {
		expect(splitNote('\n# Ideas\n\n\n  indented\n- item\n\n')).toEqual({ head: '# Ideas', content: '  indented\n- item' });
	});
	it('is empty for an empty note', () => {
		expect(splitNote(' \n')).toEqual({ head: '', content: '' });
	});
});

describe('changing one part', () => {
	const body = '# Ideas\n\nSome **bold** text.\n';
	it('withTitle keeps the content', () => {
		expect(withTitle(body, ' Plans ')).toBe('# Plans\n\nSome **bold** text.\n');
	});
	it('withHead puts back a first line as written', () => {
		expect(withHead(withTitle(body, 'Plans'), '## *Ideas*')).toBe('## *Ideas*\n\nSome **bold** text.\n');
	});
	it('withContent keeps the title', () => {
		expect(withContent(body, '\n\nNew text\n\n')).toBe('# Ideas\n\nNew text\n');
		expect(withContent(body, '  ')).toBe('# Ideas\n');
		expect(withContent('', 'Text')).toBe('# Untitled\n\nText\n');
	});
});

describe('plain', () => {
	it('drops inline Markdown', () => {
		expect(plain('> *a* __b__ `c` ~~d~~ ![e](f.png)')).toBe('a b c d e');
		expect(plain('1. first')).toBe('first');
	});
});

it('bodyWithTitle makes a heading', () => {
	expect(bodyWithTitle(' Ideas ')).toBe('# Ideas\n');
});

it('sortNotes puts the newest first', () => {
	const note = (id: string, createdAt: string): Note => ({ id, body: '', createdAt, updatedAt: createdAt });
	const sorted = sortNotes([note('a', '2026-11-01T00:00:00Z'), note('b', '2026-12-01T00:00:00Z')]);
	expect(sorted.map((n) => n.id)).toEqual(['b', 'a']);
});
