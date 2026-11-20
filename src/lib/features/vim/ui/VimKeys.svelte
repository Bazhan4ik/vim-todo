<script lang="ts">
	// Listens for shortcut keys on the whole page, and keeps the cursor on screen. Renders nothing.
	import { untrack } from 'svelte';
	import { isShortcutEvent, keyName, match, SEQUENCE_TIMEOUT_MS } from '../keymap';
	import type { VimStore } from '../vim.store.svelte';

	let { vim }: { vim: VimStore } = $props();

	// Whenever the cursor moves (keys, a click, after a paste, onto the tab bar), the page
	// scrolls to it. Only then: scrolling away with the mouse is left alone.
	$effect(() => {
		void vim.cursorId;
		void vim.tabsFocused;
		untrack(() => vim.reveal());
	});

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
