// Which keys run which command.
//
// To add a shortcut that changes tasks (delete, mark done, ...): add its name to
// `ACTION_COMMANDS` and its keys to `KEYMAP`, then give the page's VimStore an action of
// that name. Actions get the lines they apply to (the selection in select mode, else
// the cursor's line), so they work in both modes with no extra code.
// Cursor and mode commands are handled in `VimStore.run`. A count typed first (`5j`)
// is passed along with the command; only the moves use it (see `VimStore.run`).

/** Commands that change tasks; implemented by the page, see `VimOptions.actions`. */
export const ACTION_COMMANDS = ['indent', 'outdent', 'delete', 'toggle', 'focus'] as const;
export type ActionCommand = (typeof ACTION_COMMANDS)[number];

export type Command =
	| ActionCommand
	| 'down'
	| 'up'
	| 'next-section'
	| 'previous-section'
	| 'bottom'
	| 'screen-top'
	| 'screen-middle'
	| 'screen-bottom'
	| 'half-page-down'
	| 'half-page-up'
	| 'center'
	| 'edit'
	| 'open-below'
	| 'open-above'
	| 'select'
	| 'cancel'
	| 'yank'
	| 'paste'
	| 'undo'
	| 'left'
	| 'right'
	| 'fold'
	| 'fold-open'
	| 'fold-close'
	| 'next-tab'
	| 'previous-tab'
	| 'to-tabs'
	| 'search'
	| 'search-next'
	| 'search-previous';

/**
 * The list commands that change something (`y` too: it only leads to `p`). A device that
 * can only view doesn't run them, see `VimOptions.readOnly`.
 */
export const CHANGING_COMMANDS: ReadonlySet<Command> = new Set<Command>([
	...ACTION_COMMANDS,
	'edit',
	'open-below',
	'open-above',
	'yank',
	'paste'
]);

/**
 * Keys in vim notation: a character is itself (case matters, so "O" is Shift+o and ">"
 * is Shift+.), a named key is written `<Name>` using its `KeyboardEvent.key`, and Ctrl
 * with a key is `<C-key>`. Several keys in a row make a sequence, like ">>".
 */
export const KEYMAP: Record<string, Command> = {
	j: 'down',
	k: 'up',
	'}': 'next-section',
	'{': 'previous-section',
	G: 'bottom',
	H: 'screen-top',
	M: 'screen-middle',
	L: 'screen-bottom',
	'<C-d>': 'half-page-down',
	'<C-u>': 'half-page-up',
	h: 'left',
	l: 'right',
	i: 'edit',
	o: 'open-below',
	O: 'open-above',
	v: 'select',
	'<Escape>': 'cancel',
	'>>': 'indent',
	'<<': 'outdent',
	dd: 'delete',
	'<Enter>': 'toggle',
	// "Focus": the task you are working on now (the Currently line above the list).
	f: 'focus',
	y: 'yank',
	p: 'paste',
	u: 'undo',
	za: 'fold',
	zo: 'fold-open',
	zc: 'fold-close',
	zz: 'center',
	gt: 'next-tab',
	gT: 'previous-tab',
	gg: 'to-tabs',
	// Search: `/` types what to look for, `n` / `N` go to its next / previous match.
	'/': 'search',
	n: 'search-next',
	N: 'search-previous'
};

/**
 * A count typed before a command, as in `5j` or `12G`: the digits typed so far plus `key`,
 * or null if `key` doesn't add to them (a count can't start with 0). Pure.
 */
export function addToCount(count: string, key: string): string | null {
	return /^[0-9]$/.test(key) && (count !== '' || key !== '0') ? count + key : null;
}

/** How long to wait for the rest of a sequence like `>>` (vim's 'timeoutlen'). */
export const SEQUENCE_TIMEOUT_MS = 1000;

/** Yanked lines that are not pasted within this time go back where they were. */
export const REGISTER_TIMEOUT_MS = 15_000;

/**
 * When the page scrolls to the cursor, the room kept between its line and the top or
 * bottom of the window (vim's 'scrolloff'), so the next line shows too.
 */
export const SCROLL_MARGIN_PX = 48;

const BINDINGS = Object.entries(KEYMAP).map(([keys, command]) => ({ keys: tokens(keys), command }));

const MODIFIER_KEYS = new Set(['Shift', 'Control', 'Alt', 'Meta', 'CapsLock']);

/**
 * Whether a keydown is one we should look at: not typing in a field, not a browser/OS
 * shortcut (Cmd or Alt), not an IME composition, and not a modifier pressed on its own
 * (Shift on its way to ">" must not break a `>>` sequence). Ctrl is let through for
 * `<C-…>` keys; one that isn't bound keeps doing what the browser does with it.
 */
export function isShortcutEvent(event: KeyboardEvent): boolean {
	if (event.defaultPrevented || event.isComposing) return false;
	if (event.metaKey || event.altKey) return false;
	if (MODIFIER_KEYS.has(event.key)) return false;
	return !isTypingTarget(event.target) && !document.querySelector('dialog[open]');
}

/** A `KeyboardEvent.key` (with Ctrl held, or not) in the notation used by `KEYMAP`. */
export function keyName(key: string, ctrl = false): string {
	if (ctrl) return `<C-${key}>`;
	return [...key].length === 1 ? key : `<${key}>`;
}

/**
 * Feeds one key (see `keyName`) after the keys already `pending`. Returns the command
 * if a sequence is complete, and what is still pending (non-empty while a sequence
 * could still finish). Pure.
 */
export function match(
	pending: readonly string[],
	key: string
): { command: Command | null; pending: string[] } {
	const sequence = [...pending, key];
	const exact = BINDINGS.find((b) => sameKeys(b.keys, sequence));
	if (exact) return { command: exact.command, pending: [] };
	const prefix = BINDINGS.some(
		(b) => b.keys.length > sequence.length && sameKeys(b.keys.slice(0, sequence.length), sequence)
	);
	if (prefix) return { command: null, pending: sequence };
	// Not a sequence we know: drop what was pending and try the key on its own.
	return pending.length ? match([], key) : { command: null, pending: [] };
}

/** Splits "<Escape>>" into ["<Escape>", ">"]; a lone "<" stays a character. */
function tokens(keys: string): string[] {
	return keys.match(/<[A-Za-z][^<>]*>|./gu) ?? [];
}

function sameKeys(a: readonly string[], b: readonly string[]) {
	return a.length === b.length && a.every((key, i) => key === b[i]);
}

/** Input types that take no typing: a focused checkbox must not swallow `j`/`k`. */
const NON_TEXT_INPUTS = new Set(['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file']);

/** Typing in a field, or anywhere inside an open dialog (it handles its own keys). */
function isTypingTarget(target: EventTarget | null) {
	if (!(target instanceof HTMLElement)) return false;
	if (target.closest('dialog')) return true;
	if (target instanceof HTMLInputElement) return !NON_TEXT_INPUTS.has(target.type);
	return target.isContentEditable || target.closest('textarea, select') !== null;
}
