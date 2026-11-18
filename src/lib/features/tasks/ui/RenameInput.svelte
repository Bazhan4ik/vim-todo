<script lang="ts">
	// A title edited in place: focused with its text selected on mount. Enter or leaving
	// the field saves, Escape cancels. An empty or unchanged value is not saved.
	let {
		value,
		label,
		onsave,
		ondone
	}: {
		value: string;
		label: string;
		onsave: (value: string) => void;
		/** Called once, after saving or cancelling. */
		ondone?: () => void;
	} = $props();

	let finished = false;

	function finish(input: HTMLInputElement, save: boolean) {
		if (finished) return;
		finished = true;
		const next = input.value.trim();
		if (save && next && next !== value) onsave(next);
		ondone?.();
	}

	function onkeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (event.key === 'Enter') finish(event.currentTarget, true);
		else if (event.key === 'Escape') finish(event.currentTarget, false);
	}

	function start(input: HTMLInputElement) {
		input.focus();
		input.select();
	}
</script>

<input
	class="rename"
	{value}
	maxlength="300"
	aria-label={label}
	{onkeydown}
	onblur={(e) => finish(e.currentTarget, true)}
	{@attach start}
/>

<style>
	.rename {
		width: calc(100% + 10px);
		margin: -1px -5px;
		padding: 0 4px;
		line-height: inherit;
		font-weight: inherit;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		border-radius: 4px;
		outline: none;
	}
</style>
