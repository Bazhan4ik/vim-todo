<script lang="ts">
	// Listens for shortcut keys on the whole page. Renders nothing.
	import { commandFor } from '../keymap';
	import type { VimStore } from '../vim.store.svelte';

	let { vim }: { vim: VimStore } = $props();

	function onkeydown(event: KeyboardEvent) {
		const command = commandFor(event);
		if (!command) return;
		// Stops the key from also being typed, e.g. the "i" into the title it just opened.
		event.preventDefault();
		vim.run(command);
	}
</script>

<svelte:window {onkeydown} />
