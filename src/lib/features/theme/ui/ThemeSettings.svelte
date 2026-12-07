<script lang="ts">
	import { applyTheme, THEMES, type Theme } from '../theme';

	let { initial }: { initial: Theme } = $props();

	// svelte-ignore state_referenced_locally
	let theme = $state(initial);

	const LABELS: Record<Theme, string> = { light: 'Light', dark: 'Dark' };

	function choose(next: Theme) {
		theme = next;
		applyTheme(next);
	}
</script>

<p>Remembered on this device.</p>
<div class="choices" role="radiogroup" aria-label="Theme">
	{#each THEMES as option (option)}
		<button
			class="button"
			class:chosen={theme === option}
			role="radio"
			aria-checked={theme === option}
			onclick={() => choose(option)}
		>
			{LABELS[option]}
		</button>
	{/each}
</div>

<style>
	p {
		margin-bottom: 10px;
	}
	.choices {
		display: flex;
		gap: 8px;
	}
	.chosen,
	.chosen:hover {
		background: var(--text);
		border-color: var(--text);
		color: var(--on-text);
	}
</style>
