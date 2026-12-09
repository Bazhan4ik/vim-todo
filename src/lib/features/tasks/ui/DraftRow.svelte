<script lang="ts">
	// A placeholder row for a line being written: laid out like TaskRow, but the title
	// is an input that is focused on mount. Enter saves, Escape (or leaving it empty)
	// cancels; leaving it with text in it saves, so nothing typed is lost. What saving
	// creates (a task, or a category for "#Name") is up to `save`.
	let {
		save,
		ondone,
		hint = 'New task'
	}: {
		/** Creates whatever the title means; resolves to the new line's id, or null. */
		save: (title: string) => Promise<string | null>;
		/** Called once, with the new line's id, or null if cancelled or the save failed. */
		ondone: (lineId: string | null) => void;
		/** Placeholder text. */
		hint?: string;
	} = $props();

	let saving = $state(false);
	let finished = false;

	async function finish(input: HTMLInputElement, keep: boolean) {
		if (finished) return;
		finished = true;
		const title = input.value.trim();
		if (!keep || !title) return ondone(null);
		saving = true;
		ondone(await save(title));
	}

	function onkeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (event.key === 'Enter') finish(event.currentTarget, true);
		else if (event.key === 'Escape') finish(event.currentTarget, false);
	}
</script>

<div class="row">
	<input type="checkbox" class="check" disabled aria-hidden="true" tabindex="-1" />
	<input
		class="title"
		placeholder={hint}
		maxlength="300"
		aria-label="New task title"
		disabled={saving}
		{onkeydown}
		onblur={(e) => finish(e.currentTarget, true)}
		{@attach (input) => input.focus()}
	/>
</div>

<style>
	/* Same box as TaskRow so the list doesn't shift when the task is saved. */
	.row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: calc((var(--line) - 1.5em) / 2) 12px;
		background: var(--cursor-row);
		border-radius: var(--line-radius);
	}
	.check {
		margin-top: 2.5px;
		opacity: 0.6;
	}
	/* Just the text, where the saved title will be: no box of its own. */
	.title {
		flex: 1;
		min-width: 0;
		padding: 0;
		font-weight: 500;
		line-height: 1.5;
		background: none;
		border: 0;
		outline: none;
	}
	.title::placeholder {
		color: var(--text-3);
		font-weight: 400;
	}
</style>
