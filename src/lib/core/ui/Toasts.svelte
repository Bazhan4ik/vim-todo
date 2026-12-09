<script lang="ts">
	import { dismiss, toasts } from '../notify.svelte';
</script>

<div class="toasts" aria-live="polite">
	{#each toasts as toast (toast.id)}
		<div class="toast" class:error={toast.kind === 'error'}>
			<span>{toast.message}</span>
			{#if toast.action}
				<button
					type="button"
					onclick={() => {
						toast.action?.run();
						dismiss(toast.id);
					}}>{toast.action.label}</button
				>
			{/if}
		</div>
	{/each}
</div>

<style>
	.toasts {
		position: fixed;
		left: 50%;
		bottom: 24px;
		transform: translateX(-50%);
		display: flex;
		flex-direction: column;
		gap: 8px;
		z-index: 50;
		width: min(440px, calc(100vw - 32px));
	}
	.toast {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 16px;
		padding: 10px 14px;
		background: var(--text);
		color: var(--on-text);
		border-radius: var(--radius);
		font-size: 13px;
		line-height: 1.4;
	}
	.toast.error {
		background: var(--danger);
	}
	button {
		flex: none;
		color: var(--on-text);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 2px;
	}
</style>
