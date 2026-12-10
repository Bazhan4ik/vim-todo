// Finding the text a search (`/`) looks for in a line's text: plain text, not a pattern,
// and case matters only when the search has a capital letter (vim's 'smartcase'). Pure.

/** Where `query` is in `text`: each match's start and end, in order, none overlapping. */
export function matchRanges(text: string, query: string): [number, number][] {
	if (!query) return [];
	const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	// A regular expression rather than toLowerCase(), which can change a string's length
	// (and so where a match is).
	const pattern = new RegExp(escaped, query === query.toLowerCase() ? 'giu' : 'gu');
	return [...text.matchAll(pattern)].map((m) => [m.index, m.index + m[0].length]);
}

/** Whether `query` is in any of `texts`. */
export function hasMatch(texts: readonly string[], query: string): boolean {
	return texts.some((text) => matchRanges(text, query).length > 0);
}

/** `text` cut into the parts that match `query` and the parts between them, in order. */
export function matchParts(text: string, query: string | null): { text: string; match: boolean }[] {
	const parts: { text: string; match: boolean }[] = [];
	let at = 0;
	for (const [start, end] of query ? matchRanges(text, query) : []) {
		if (start > at) parts.push({ text: text.slice(at, start), match: false });
		parts.push({ text: text.slice(start, end), match: true });
		at = end;
	}
	if (at < text.length || parts.length === 0) parts.push({ text: text.slice(at), match: false });
	return parts;
}
