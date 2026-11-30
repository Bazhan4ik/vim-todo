<script lang="ts">
	// Listens for shortcut keys on the whole page, and keeps the cursor on screen. Renders nothing.
	import { untrack } from 'svelte';
	import { addToCount, isShortcutEvent, keyName, match, SEQUENCE_TIMEOUT_MS } from '../keymap';
	import type { VimStore } from '../vim.store.svelte';

	let { vim }: { vim: VimStore } = $props();

	// Whenever the cursor moves (keys, a click, after a paste, onto the tab bar), the page
	// scrolls to it. Only then: scrolling away with the mouse is left alone.
	$effect(() => {
		void vim.cursorId;
		void vim.tabsFocused;
		untrack(() => vim.reveal());
	});
	// The same for the pane on the left, which scrolls on its own.
	$effect(() => {
		void vim.leftCursorId;
		untrack(() => vim.revealLeft());
	});

	// Keys typed so far of an unfinished sequence like `>>`, and a count before it (`5j`).
	let pending: string[] = [];
	let count = '';
	let lastKeyAt = 0;

	function onkeydown(event: KeyboardEvent) {
		if (!isShortcutEvent(event)) return;
		if (event.timeStamp - lastKeyAt > SEQUENCE_TIMEOUT_MS) {
			pending = [];
			count = '';
		}
		lastKeyAt = event.timeStamp;

		const key = keyName(event.key, event.ctrlKey);
		const more = pending.length ? null : addToCount(count, key);
		if (more !== null) {
			count = more;
			event.preventDefault();
			return;
		}
		const result = match(pending, key);
		pending = result.pending;
		if (result.pending.length) {
			event.preventDefault();
			return;
		}
		const typed = count ? Number(count) : undefined;
		count = '';
		if (!result.command) return;
		// Stops the key from also being typed, e.g. the "i" into the title it just opened.
		event.preventDefault();
		vim.run(result.command, typed);
	}
</script>

<svelte:window {onkeydown} />
