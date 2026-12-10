// Where a search goes, as in vim: to the next line after where it starts that has a match,
// going round past the end to the top (vim's 'wrapscan'), or past the top to the end
// going up (`N`). Lines are ids; `test` says which have a match. Pure.

/**
 * The `count`th line after (1) or before (-1) line `from` that passes `test`, going round
 * past either end, so `from` itself comes last. From the top (or, going up, the bottom)
 * when `from` is null or not among `ids`. Null when no line passes.
 */
export function nextMatch(
	ids: readonly string[],
	from: string | null,
	test: (id: string) => boolean,
	delta: 1 | -1,
	count = 1
): string | null {
	const hits = ids.flatMap((id, i) => (test(id) ? [i] : []));
	if (!hits.length) return null;
	const found = from === null ? -1 : ids.indexOf(from);
	// Where it starts: just before the top going down, just past the bottom going up.
	const at = found !== -1 ? found : delta === 1 ? -1 : ids.length;
	// The matches in the order the search meets them.
	const order =
		delta === 1
			? [...hits.filter((i) => i > at), ...hits.filter((i) => i <= at)]
			: [...hits.filter((i) => i < at).reverse(), ...hits.filter((i) => i >= at).reverse()];
	return ids[order[(Math.max(1, count) - 1) % order.length]];
}

/**
 * How many lines pass `test`, and which of them (from 1) line `at` is, e.g. "2/5"; null
 * when `at` isn't one.
 */
export function matchCount(
	ids: readonly string[],
	at: string | null,
	test: (id: string) => boolean
): { index: number | null; total: number } {
	const hits = ids.filter(test);
	const index = at === null ? -1 : hits.indexOf(at);
	return { index: index === -1 ? null : index + 1, total: hits.length };
}
