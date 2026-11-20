// Confirmation dialogs. `await confirm({...})` from anywhere in the browser resolves to
// true (confirmed) or false (cancelled); <ConfirmDialog /> in the root layout renders it.

export interface ConfirmOptions {
	title: string;
	message?: string;
	/** Label of the confirming button, e.g. "Delete". */
	confirmLabel: string;
	/** Style the confirming button as destructive. */
	danger?: boolean;
}

export interface ConfirmRequest extends ConfirmOptions {
	resolve: (confirmed: boolean) => void;
}

export const confirmation = $state<{ current: ConfirmRequest | null }>({ current: null });

export function confirm(options: ConfirmOptions): Promise<boolean> {
	// A new question replaces one still open, which counts as cancelled.
	answer(false);
	return new Promise((resolve) => {
		confirmation.current = { ...options, resolve };
	});
}

export function answer(confirmed: boolean) {
	const request = confirmation.current;
	confirmation.current = null;
	request?.resolve(confirmed);
}
