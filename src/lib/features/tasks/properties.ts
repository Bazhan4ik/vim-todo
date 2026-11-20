// Task properties: extra information about a task or subtask (a note, tags, ...), shown
// in the details pane (`l`). Each property is declared once, in PROPERTIES below; its
// validation, storage, the API, undo, the details pane and Claude's view of a task all
// follow from that. They are stored together in `task.properties` (and
// `subtask.properties`), so adding one needs no change to the database or the task shape.
//
// To add a property: add an entry to PROPERTIES. `for` says whether tasks, subtasks or
// both have it; `kind` picks its editor (ui/details/editors.ts), and a new kind needs a
// new editor there. Pure.
import { z } from 'zod';
import { formatDuration, parseDuration } from '#lib/core/time.ts';
import { formatDateInput, formatDateLong, formatTimeInput, isValidDate, isValidTime, parseDateInput, parseTimeInput } from './due';

/** What a property can belong to. Subtasks get a smaller set. */
export type PropertyOwner = 'task' | 'subtask';

/** Which editor shows a property. */
export type PropertyKind = 'text' | 'tags' | 'date' | 'time' | 'duration';

export interface PropertyDef<S extends z.ZodType = z.ZodType> {
	label: string;
	kind: PropertyKind;
	for: readonly PropertyOwner[];
	/** Validates a value (on the server, and when reading old or odd data). */
	schema: S;
	/** The value of something that never had it set. */
	empty: z.output<S>;
	/** Shown in place of an empty value, e.g. "Add a note". */
	placeholder: string;
	isEmpty: (value: z.output<S>) => boolean;
	/** The value as plain text (e.g. for Claude). */
	describe: (value: z.output<S>) => string;
	/** Also shown at the end of the task's line in the list, when it has a value. */
	inList?: boolean;
	/** The details pane opens with the cursor here. */
	start?: boolean;
	/**
	 * For values typed as short text (a date, a time): `parse` turns the text into
	 * `{ value }` (nothing typed = the empty value) or null if it isn't valid (`today`,
	 * "YYYY-MM-DD", fills in what's left out, e.g. the year of a date); `format` gives
	 * the text to edit; `hint` is the format to type.
	 */
	text?: {
		parse: (input: string, today: string) => { value: z.output<S> } | null;
		format: (value: z.output<S>) => string;
		hint: string;
	};
	/**
	 * Other properties that change with this one, e.g. clearing the date clears the time.
	 * `today` is the user's date ("YYYY-MM-DD"). They are saved and undone together.
	 */
	alsoSet?: (value: z.output<S>, current: Record<string, unknown>, today: string) => Record<string, unknown>;
	/** Claude already gets this some other way (e.g. a "Due:" line), so leave it out of the list. */
	hiddenFromClaude?: boolean;
}

const define = <S extends z.ZodType, const F extends readonly PropertyOwner[]>(
	def: PropertyDef<S> & { for: F }
) => def;

export const MAX_TAGS = 20;
export const ESTIMATE_MINUTES = { min: 5, max: 6000 };

/** In the order the details pane shows them, below the title. */
export const PROPERTIES = {
	tags: define({
		label: 'Tags',
		kind: 'tags',
		for: ['task'],
		schema: z.array(z.string().trim().min(1).max(30)).max(MAX_TAGS),
		empty: [],
		placeholder: 'Add tags',
		isEmpty: (tags) => tags.length === 0,
		describe: (tags) => tags.join(', '),
		inList: true,
		start: true
	}),
	note: define({
		label: 'Note',
		kind: 'text',
		for: ['task', 'subtask'],
		schema: z.string().max(10_000),
		empty: '',
		placeholder: 'Add a note',
		isEmpty: (text) => text.trim() === '',
		describe: (text) => text,
		// Claude gets it on its own line, also when empty (see claude/context.server.ts).
		hiddenFromClaude: true
	}),
	// The due date: a calendar date and an optional time, in the user's timezone (see due.ts).
	dueDate: define({
		label: 'Due date',
		kind: 'date',
		for: ['task'],
		schema: z.string().refine(isValidDate, 'Not a date (YYYY-MM-DD).').nullable(),
		empty: null,
		placeholder: 'Add a due date',
		isEmpty: (date) => date === null,
		describe: (date) => (date ? formatDateLong(date) : ''),
		text: {
			parse: (input, today) => typed(parseDateInput(input, today)),
			format: (date) => (date ? formatDateInput(date) : ''),
			hint: 'dd-mm-yyyy'
		},
		// No date, no time.
		alsoSet: (date) => (date === null ? { dueTime: null } : {}),
		hiddenFromClaude: true
	}),
	dueTime: define({
		label: 'Time',
		kind: 'time',
		for: ['task'],
		schema: z.string().refine(isValidTime, 'Not a time (HH:mm).').nullable(),
		empty: null,
		placeholder: 'Add a time',
		isEmpty: (time) => time === null,
		describe: (time) => time ?? '',
		text: {
			parse: (input) => typed(parseTimeInput(input)),
			format: (time) => (time ? formatTimeInput(time) : ''),
			hint: 'hh-mm'
		},
		// A time on a task without a date means today.
		alsoSet: (time, current, today) => (time !== null && !current.dueDate ? { dueDate: today } : {}),
		hiddenFromClaude: true
	}),
	// How long the task should take, in minutes. Empty = the importance default (importance/config.ts).
	estimate: define({
		label: 'Time estimate',
		kind: 'duration',
		for: ['task'],
		schema: z.number().int().min(ESTIMATE_MINUTES.min).max(ESTIMATE_MINUTES.max).nullable(),
		empty: null,
		placeholder: 'Add a time estimate',
		isEmpty: (minutes) => minutes === null,
		describe: (minutes) => (minutes === null ? '' : formatDuration(minutes)),
		text: {
			parse: (input) => {
				if (!input.trim()) return { value: null };
				const minutes = parseDuration(input);
				return minutes !== null && minutes >= ESTIMATE_MINUTES.min && minutes <= ESTIMATE_MINUTES.max ? { value: minutes } : null;
			},
			format: (minutes) => (minutes === null ? '' : formatDuration(minutes)),
			hint: '1h 30m'
		}
	})
};

/** For `text.parse`: the due.ts parsers give "" for nothing typed (no value) and null for invalid. */
function typed(parsed: string | null): { value: string | null } | null {
	return parsed === null ? null : { value: parsed || null };
}

type Defs = typeof PROPERTIES;
export type PropertyKey = keyof Defs;
type Value<K extends PropertyKey> = z.output<Defs[K]['schema']>;
type KeysFor<O extends PropertyOwner> = {
	[K in PropertyKey]: O extends Defs[K]['for'][number] ? K : never;
}[PropertyKey];

export type TaskProperties = { [K in KeysFor<'task'>]: Value<K> };
export type SubtaskProperties = { [K in KeysFor<'subtask'>]: Value<K> };
export type PropertiesOf<O extends PropertyOwner> = O extends 'task' ? TaskProperties : SubtaskProperties;

export function propertyDef(key: PropertyKey): PropertyDef {
	return PROPERTIES[key] as PropertyDef;
}

/** A new copy of a property's empty value (so no two tasks ever share one array). */
function emptyValue(key: PropertyKey): unknown {
	return structuredClone(propertyDef(key).empty);
}

/** The keys an owner has, in display order. */
export function keysFor(owner: PropertyOwner): PropertyKey[] {
	return (Object.keys(PROPERTIES) as PropertyKey[]).filter((key) => propertyDef(key).for.includes(owner));
}

/** A full set: missing values become empty. (zod can't infer an object built from a list, hence the cast.) */
function fullSchema<O extends PropertyOwner>(owner: O) {
	const shape = Object.fromEntries(keysFor(owner).map((key) => [key, propertyDef(key).schema.default(() => emptyValue(key))]));
	return z.object(shape) as unknown as z.ZodType<PropertiesOf<O>, Partial<PropertiesOf<O>>>;
}

export const taskPropertiesSchema = fullSchema('task');
export const subtaskPropertiesSchema = fullSchema('subtask');

/** Some task properties, for a change: only the ones given are set. */
export const taskPropertiesPatchSchema = z
	.object(Object.fromEntries(keysFor('task').map((key) => [key, propertyDef(key).schema])))
	.partial() as unknown as z.ZodType<Partial<TaskProperties>>;

export function emptyProperties<O extends PropertyOwner>(owner: O): PropertiesOf<O> {
	return Object.fromEntries(keysFor(owner).map((key) => [key, emptyValue(key)])) as PropertiesOf<O>;
}

/** Reads stored properties: unknown keys are dropped, missing or invalid ones become empty. */
export function readProperties<O extends PropertyOwner>(stored: unknown, owner: O): PropertiesOf<O> {
	const raw = (stored && typeof stored === 'object' ? stored : {}) as Record<string, unknown>;
	return Object.fromEntries(
		keysFor(owner).map((key) => {
			const parsed = propertyDef(key).schema.safeParse(raw[key]);
			return [key, parsed.success ? parsed.data : emptyValue(key)];
		})
	) as PropertiesOf<O>;
}

/**
 * The properties for something becoming the other kind (a task nested into a subtask,
 * or back): what both have is kept, the rest starts empty.
 */
export function carryProperties<O extends PropertyOwner>(from: object, to: O): PropertiesOf<O> {
	return readProperties(from, to);
}

/** The keys with a value, in display order. */
export function filledProperties(properties: object, owner: PropertyOwner): PropertyKey[] {
	const values = properties as Record<string, unknown>;
	return keysFor(owner).filter((key) => key in values && !propertyDef(key).isEmpty(values[key]));
}

/** The lines of the details pane, top to bottom: the title, then each property. */
export type DetailLine = 'title' | PropertyKey;

export function detailLines(owner: PropertyOwner): DetailLine[] {
	return ['title', ...keysFor(owner)];
}

/** Where the cursor lands when the details open (the note, if it has one). */
export function detailStart(owner: PropertyOwner): DetailLine {
	const keys = keysFor(owner);
	return keys.find((key) => propertyDef(key).start) ?? keys[0] ?? 'title';
}

/** Cleans up typed tags: trimmed, no empty ones, no duplicates (ignoring case), at most MAX_TAGS. */
export function normalizeTags(tags: readonly string[]): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const raw of tags) {
		const tag = raw.trim().replace(/\s+/g, ' ').slice(0, 30);
		if (!tag || seen.has(tag.toLowerCase())) continue;
		seen.add(tag.toLowerCase());
		out.push(tag);
	}
	return out.slice(0, MAX_TAGS);
}
