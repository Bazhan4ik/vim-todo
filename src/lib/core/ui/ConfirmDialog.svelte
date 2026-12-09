<script lang="ts">
	// The dialog behind `confirm()`. Keyboard: Cancel is focused first, Tab (or
	// Shift+Tab) switches between the two buttons, Enter presses the focused one,
	// Escape cancels.
	import { answer, confirmation } from '../confirm.svelte';

	const request = $derived(confirmation.current);
	let cancelButton = $state<HTMLButtonElement>();
	let confirmButton = $state<HTMLButtonElement>();

	function open(dialog: HTMLDialogElement) {
		dialog.showModal();
		dialog.querySelector('button')?.focus();
		return () => dialog.close();
	}

	function onkeydown(event: KeyboardEvent) {
		if (event.key !== 'Tab') return;
		event.preventDefault();
		(document.activeElement === cancelButton ? confirmButton : cancelButton)?.focus();
	}
</script>

{#if request}
	<dialog
		aria-labelledby="confirm-title"
		{onkeydown}
		oncancel={(e) => {
			e.preventDefault();
			answer(false);
		}}
		{@attach open}
	>
		<h2 id="confirm-title">{request.title}</h2>
		{#if request.message}<p>{request.message}</p>{/if}
		<div class="buttons">
			<button type="button" class="button" bind:this={cancelButton} onclick={() => answer(false)}>
				Cancel
			</button>
			<button
				type="button"
				class="button"
				class:danger={request.danger}
				bind:this={confirmButton}
				onclick={() => answer(true)}
			>
				{request.confirmLabel}
			</button>
		</div>
	</dialog>
{/if}

<style>
	dialog {
		width: min(380px, calc(100vw - 32px));
		padding: 20px;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		border-radius: var(--radius);
		color: var(--text);
	}
	dialog::backdrop {
		background: var(--backdrop);
	}
	h2 {
		font-size: 15px;
		font-weight: 600;
	}
	p {
		margin-top: 6px;
		color: var(--text-2);
	}
	.buttons {
		display: flex;
		justify-content: flex-end;
		gap: 8px;
		margin-top: 18px;
	}
	/* The focused button is the one Enter presses, so it is shown filled. */
	.button:focus {
		outline: none;
		background: var(--text);
		border-color: var(--text);
		color: var(--on-text);
	}
	.button.danger:focus {
		background: var(--danger);
		border-color: var(--danger);
	}
</style>
