// Toast notifications. Call `notify()` from anywhere in the browser;
// <Toasts /> in the root layout renders them.

export interface Toast {
	id: number;
	message: string;
	kind: 'info' | 'error';
	action?: { label: string; run: () => void };
}

let nextId = 1;
export const toasts = $state<Toast[]>([]);

export function notify(
	message: string,
	options: { kind?: Toast['kind']; action?: Toast['action']; durationMs?: number } = {}
) {
	const toast: Toast = { id: nextId++, message, kind: options.kind ?? 'info', action: options.action };
	toasts.push(toast);
	setTimeout(() => dismiss(toast.id), options.durationMs ?? (options.action ? 7000 : 4500));
}

export function notifyError(err: unknown) {
	notify(err instanceof Error ? err.message : 'Something went wrong.', { kind: 'error' });
}

export function dismiss(id: number) {
	const index = toasts.findIndex((t) => t.id === id);
	if (index !== -1) toasts.splice(index, 1);
}
