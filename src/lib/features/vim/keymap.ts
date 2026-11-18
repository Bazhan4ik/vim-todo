// Which key runs which command. To add a shortcut: add the command name to `Command`,
// a key here, and a case in `VimStore.run`.

export type Command = 'down' | 'up' | 'edit' | 'open-below' | 'open-above';

/** Keys are `KeyboardEvent.key`, so "O" means Shift+o. */
export const KEYMAP: Record<string, Command> = {
	j: 'down',
	k: 'up',
	i: 'edit',
	o: 'open-below',
	O: 'open-above'
};

/**
 * The command for a keydown, or null if the key isn't bound or the event belongs to
 * something else (typing in a field, a browser/OS shortcut, an IME composition).
 */
export function commandFor(event: KeyboardEvent): Command | null {
	if (event.defaultPrevented || event.isComposing) return null;
	if (event.ctrlKey || event.metaKey || event.altKey) return null;
	if (isTypingTarget(event.target)) return null;
	return KEYMAP[event.key] ?? null;
}

function isTypingTarget(target: EventTarget | null) {
	if (!(target instanceof HTMLElement)) return false;
	return target.isContentEditable || target.closest('input, textarea, select') !== null;
}
