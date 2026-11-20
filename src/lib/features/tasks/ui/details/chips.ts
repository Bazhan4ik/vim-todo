// The keyboard rules of the tag editor (TagsProperty.svelte): chips with a text box among
// them. `caret` is the gap the text box sits in (0 = before the first chip), so the
// caret moves over a whole chip at a time. Pure, so the rules can be tested.
import { MAX_TAGS, normalizeTags } from '../../properties';

export interface ChipState {
	tags: string[];
	/** 0..tags.length: the gap between chips where typing happens. */
	caret: number;
	/** What is typed but not yet a chip. */
	text: string;
}

/** Where the text box's own caret is: at the start / end of its text. */
export interface TextCaret {
	atStart: boolean;
	atEnd: boolean;
}

export type ChipResult =
	/** Not ours: let the text box handle the key (typing, moving inside the text). */
	| { handled: false }
	| { handled: true; state: ChipState; finish?: boolean };

export function chipKey(state: ChipState, key: string, caret: TextCaret): ChipResult {
	const { tags, caret: at, text } = state;
	const empty = text === '';
	const next = (patch: Partial<ChipState>, finish = false): ChipResult => ({
		handled: true,
		state: { ...state, ...patch },
		finish
	});

	switch (key) {
		case 'Enter':
		case ',':
			// Text becomes a chip; Enter with nothing typed is done.
			if (!text.trim()) return key === 'Enter' ? next({}, true) : { handled: true, state };
			return next(insert(state));
		case 'Escape':
			return next(empty ? {} : insert(state), true);
		case 'Backspace':
			// Right after a chip (nothing typed before the caret): the whole chip goes.
			if (caret.atStart && at > 0) {
				return next({ tags: [...tags.slice(0, at - 1), ...tags.slice(at)], caret: at - 1 });
			}
			return { handled: false };
		case 'Delete':
			if (empty && at < tags.length) return next({ tags: [...tags.slice(0, at), ...tags.slice(at + 1)] });
			return { handled: false };
		case 'ArrowLeft':
			// Over the chip before: to its start, which is the end of the one before it.
			if (empty && at > 0) return next({ caret: at - 1 });
			return { handled: false };
		case 'ArrowRight':
			if (empty && at < tags.length) return next({ caret: at + 1 });
			return { handled: false };
		case 'Home':
			if (empty) return next({ caret: 0 });
			return { handled: false };
		case 'End':
			if (empty) return next({ caret: tags.length });
			return { handled: false };
		default:
			return { handled: false };
	}
}

/** The typed text as a chip at the caret (a duplicate or a full list just clears the text). */
export function insert({ tags, caret, text }: ChipState): ChipState {
	const tag = normalizeTags([text])[0];
	const duplicate = tag && tags.some((t) => t.toLowerCase() === tag.toLowerCase());
	if (!tag || duplicate || tags.length >= MAX_TAGS) return { tags, caret, text: '' };
	return { tags: [...tags.slice(0, caret), tag, ...tags.slice(caret)], caret: caret + 1, text: '' };
}

/** The tags to save when editing ends: typed text counts as one more. */
export function finalTags(state: ChipState): string[] {
	return normalizeTags(state.text.trim() ? insert(state).tags : state.tags);
}
