// Commands typed after `:` (as in vim's command line), e.g. `:notes`. The page says which
// there are and what each does; this file only matches what is typed against their names. Pure.

export interface Command {
	/** What is typed after the colon, lowercase: "list". */
	name: string;
	/** Other names it runs by, never suggested: e.g. vim's short forms ("noh"). */
	aliases?: readonly string[];
	run: () => void;
}

/**
 * The command `typed` is the start of, shown after it as its continuation (Tab takes it):
 * the shortest such name, the first of those given on a tie. Null when nothing is typed,
 * when no name starts with it, or when it is a whole name already. Case doesn't matter.
 */
export function suggest(names: readonly string[], typed: string): string | null {
	const start = typed.toLowerCase();
	if (!start) return null;
	let best: string | null = null;
	for (const name of names) {
		if (name.length > start.length && name.startsWith(start) && (!best || name.length < best.length)) best = name;
	}
	return best;
}

/** The command whose name (or an alias) is exactly what was typed, spaces around it and case aside. */
export function findCommand<C extends Command>(commands: readonly C[], typed: string): C | null {
	const name = typed.trim().toLowerCase();
	return commands.find((c) => c.name === name || c.aliases?.includes(name)) ?? null;
}
