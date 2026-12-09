<script lang="ts">
	// The command line: `:` opens it at the top of the screen, over the page (blurred and
	// darkened), the focus in it. What is typed is followed, faintly, by the rest of the
	// closest command (`suggest`); Tab takes it. Enter runs the command typed and closes;
	// Esc, a click outside, or Backspace with nothing typed close it. Not while typing
	// elsewhere, e.g. in a note's editor, whose own `:` is vim's.
	import { notify } from '#lib/core/notify.svelte.ts';
	import { isShortcutEvent } from '#lib/features/vim/keymap.ts';
	import { findCommand, suggest, type Command } from '../commands';

	let { commands }: { commands: readonly Command[] } = $props();

	let open = $state(false);
	let typed = $state('');
	const suggestion = $derived(
		suggest(
			commands.map((c) => c.name),
			typed
		)
	);
	// Shown after what is typed.
	const rest = $derived(suggestion ? suggestion.slice(typed.length) : '');

	function onwindowkeydown(event: KeyboardEvent) {
		if (event.key !== ':' || event.ctrlKey || !isShortcutEvent(event)) return;
		// Not also typed into the field.
		event.preventDefault();
		typed = '';
		open = true;
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.isComposing) return;
		if (event.key === 'Tab') {
			event.preventDefault();
			if (suggestion) typed = suggestion;
		} else if (event.key === 'Enter') {
			event.preventDefault();
			submit();
		} else if (event.key === 'Backspace' && typed === '') {
			event.preventDefault();
			open = false;
		}
	}

	function submit() {
		const text = typed.trim();
		open = false;
		if (!text) return;
		const command = findCommand(commands, text);
		if (command) command.run();
		else notify(`Not a command: ${text}`, { kind: 'error' });
	}

	function show(dialog: HTMLDialogElement) {
		dialog.showModal();
		dialog.querySelector('input')?.focus();
		return () => dialog.close();
	}
</script>

<svelte:window onkeydown={onwindowkeydown} />

{#if open}
	<!-- A click on the dialog itself, not its line, is on the backdrop around it. -->
	<dialog
		aria-label="Command"
		oncancel={(e) => {
			e.preventDefault();
			open = false;
		}}
		onclick={(e) => {
			if (e.target === e.currentTarget) open = false;
		}}
		{@attach show}
	>
		<div class="line">
			<span class="colon" aria-hidden="true">:</span>
			<div class="entry">
				<!-- The suggestion: what is typed, invisible, so its rest starts where the typing ends. -->
				<span class="ghost" aria-hidden="true"><span class="typed">{typed}</span>{rest}</span>
				<input
					bind:value={typed}
					{onkeydown}
					aria-label="Command"
					autocomplete="off"
					autocapitalize="off"
					spellcheck="false"
				/>
			</div>
		</div>
	</dialog>
{/if}

<style>
	dialog {
		width: min(440px, calc(100vw - 32px));
		margin: 14vh auto auto;
		padding: 0;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius);
		color: var(--text);
	}
	dialog::backdrop {
		background: var(--backdrop);
		backdrop-filter: blur(3px);
	}
	/* Centred, not by baseline: with nothing typed the suggestion has no text, hence no
	   baseline, and the colon would drop below the input's. */
	.line {
		display: flex;
		align-items: center;
		gap: 4px;
		padding: 10px 14px;
		font-size: 15px;
	}
	.colon {
		color: var(--text-3);
	}
	/* The suggestion and the input in one cell, the input on top. */
	.entry {
		display: grid;
		flex: 1;
		min-width: 0;
	}
	.ghost,
	input {
		grid-area: 1 / 1;
		font: inherit;
		white-space: pre;
	}
	.ghost {
		overflow: hidden;
		color: var(--text-3);
		pointer-events: none;
	}
	.typed {
		color: transparent;
	}
	input {
		width: 100%;
		padding: 0;
		border: 0;
		background: none;
		outline: none;
	}
</style>
