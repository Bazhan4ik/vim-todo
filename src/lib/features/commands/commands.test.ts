import { describe, expect, it } from 'vitest';
import { findCommand, suggest } from './commands';

const NAMES = ['list', 'upcoming', 'jobs', 'notes', 'calendar'];

describe('suggest', () => {
	it('completes the name typed so far', () => {
		expect(suggest(NAMES, 'l')).toBe('list');
		expect(suggest(NAMES, 'up')).toBe('upcoming');
		expect(suggest(NAMES, 'cale')).toBe('calendar');
	});

	it('ignores case', () => {
		expect(suggest(NAMES, 'No')).toBe('notes');
	});

	it('suggests nothing for nothing typed, a whole name or no match', () => {
		expect(suggest(NAMES, '')).toBeNull();
		expect(suggest(NAMES, 'list')).toBeNull();
		expect(suggest(NAMES, 'lists')).toBeNull();
		expect(suggest(NAMES, 'x')).toBeNull();
		expect(suggest(NAMES, ' l')).toBeNull();
	});

	it('picks the shortest match, then the first given', () => {
		expect(suggest(['notebook', 'notes', 'note'], 'no')).toBe('note');
		expect(suggest(['next', 'news'], 'ne')).toBe('next');
		expect(suggest(['note', 'notes'], 'note')).toBe('notes');
	});
});

describe('findCommand', () => {
	const commands = NAMES.map((name) => ({ name, run: () => {} }));

	it('finds the command named exactly', () => {
		expect(findCommand(commands, 'jobs')?.name).toBe('jobs');
		expect(findCommand(commands, '  Notes ')?.name).toBe('notes');
	});

	it('finds a command by an alias too', () => {
		const noh = { name: 'nohlsearch', aliases: ['noh'], run: () => {} };
		expect(findCommand([...commands, noh], 'noh')).toBe(noh);
		expect(findCommand([...commands, noh], 'nohlsearch')).toBe(noh);
		expect(findCommand([...commands, noh], 'no')).toBeNull();
	});

	it('runs nothing for part of a name', () => {
		expect(findCommand(commands, 'li')).toBeNull();
		expect(findCommand(commands, '')).toBeNull();
	});
});
