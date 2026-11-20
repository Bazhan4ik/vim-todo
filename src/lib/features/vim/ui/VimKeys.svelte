<script lang="ts">
	// Listens for shortcut keys on the whole page. Renders nothing.
	import { isShortcutEvent, keyName, match, SEQUENCE_TIMEOUT_MS } from '../keymap';
	import type { VimStore } from '../vim.store.svelte';

	let { vim }: { vim: VimStore } = $props();

	// Keys typed so far of an unfinished sequence like `>>`.
	let pending: string[] = [];
	let lastKeyAt = 0;

	function onkeydown(event: KeyboardEvent) {
		if (!isShortcutEvent(event)) return;
		if (event.timeStamp - lastKeyAt > SEQUENCE_TIMEOUT_MS) pending = [];
		lastKeyAt = event.timeStamp;

		const result = match(pending, keyName(event.key, event.ctrlKey));
		pending = result.pending;
		if (!result.command && result.pending.length === 0) return;
		// Stops the key from also being typed, e.g. the "i" into the title it just opened.
		event.preventDefault();
		if (result.command) vim.run(result.command);
	}
</script>

<svelte:window {onkeydown} />
