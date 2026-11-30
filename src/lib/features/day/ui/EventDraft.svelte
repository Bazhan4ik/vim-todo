<script lang="ts">
	// The title of a new event being typed, in the block where it will be (as DraftRow is
	// for a new task): focused on mount; Enter saves, Escape (or leaving it empty)
	// cancels, leaving it with text in it saves, so nothing typed is lost.
	let {
		save,
		ondone
	}: {
		/** Creates the event; resolves to its id, or null if that failed. */
		save: (title: string) => Promise<string | null>;
		/** Called once, with the new event's id, or null if cancelled or the save failed. */
		ondone: (id: string | null) => void;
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

<input
	placeholder="New event"
	maxlength="300"
	aria-label="New event title"
	disabled={saving}
	{onkeydown}
	onblur={(e) => finish(e.currentTarget, true)}
	{@attach (input) => input.focus()}
/>

<style>
	/* Just the text, where the saved title will be. */
	input {
		width: 100%;
		padding: 0;
		font: inherit;
		background: none;
		border: 0;
		outline: none;
	}
	input::placeholder {
		color: var(--text-3);
		font-weight: 400;
	}
</style>
