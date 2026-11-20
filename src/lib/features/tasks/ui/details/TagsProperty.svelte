<script lang="ts">
	// Tags: chips; editing them is a text box with the chips inside (like adding people
	// to share a Google doc). Enter or a comma turns the typed text into a chip;
	// Backspace right after a chip removes it; the arrows move over a whole chip.
	// Esc, Enter on nothing typed, or clicking away saves (`u` undoes it).
	import type { EditorProps } from './editors';
	import { chipKey, finalTags, type ChipState } from './chips';
	import TagChip from './TagChip.svelte';
	import TagChips from './TagChips.svelte';

	let { def, value, editing, onsave, ondone }: EditorProps = $props();

	const saved = $derived(Array.isArray(value) ? (value as string[]) : []);
	let chips = $state<ChipState>({ tags: [], caret: 0, text: '' });
	let input = $state<HTMLInputElement>();
	let finished = false;

	function start(node: HTMLInputElement) {
		finished = false;
		chips = { tags: [...saved], caret: saved.length, text: '' };
		node.focus();
	}

	function finish() {
		if (finished) return;
		finished = true;
		const tags = finalTags(chips);
		if (tags.join('\n') !== saved.join('\n')) onsave(tags);
		ondone();
	}

	function onkeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		const box = event.currentTarget;
		const result = chipKey(chips, event.key, {
			atStart: box.selectionStart === 0 && box.selectionEnd === 0,
			atEnd: box.selectionStart === box.value.length
		});
		if (!result.handled) return;
		event.preventDefault();
		chips = result.state;
		if (result.finish) finish();
	}

	function remove(index: number) {
		chips = {
			...chips,
			tags: chips.tags.filter((_, i) => i !== index),
			caret: index < chips.caret ? chips.caret - 1 : chips.caret
		};
	}

	/** A click anywhere in the box goes to the text box (the end of the chips). */
	function focusBox(event: MouseEvent) {
		if (event.target === input) return;
		event.preventDefault();
		chips = { ...chips, caret: chips.text ? chips.caret : chips.tags.length };
		input?.focus();
	}
</script>

{#if editing}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="box" onmousedown={focusBox}>
		{#each chips.tags.slice(0, chips.caret) as tag, i (tag)}
			<TagChip {tag} onremove={() => remove(i)} />
		{/each}
		<!-- One text box between the two halves, so it keeps the focus as it moves. -->
		<input
			bind:this={input}
			class:last={chips.caret === chips.tags.length}
			value={chips.text}
			aria-label={def.label}
			placeholder={chips.tags.length ? '' : def.placeholder}
			maxlength="30"
			oninput={(e) => (chips = { ...chips, text: e.currentTarget.value })}
			{onkeydown}
			onblur={finish}
			{@attach start}
		/>
		{#each chips.tags.slice(chips.caret) as tag, j (tag)}
			<TagChip {tag} onremove={() => remove(chips.caret + j)} />
		{/each}
	</div>
{:else if def.isEmpty(saved)}
	<p class="placeholder">{def.placeholder}</p>
{:else}
	<TagChips value={saved} />
{/if}

<style>
	.box {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 4px;
		margin: -5px -6px;
		padding: 4px 5px;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		border-radius: 6px;
		cursor: text;
	}
	input {
		/* As wide as its text between chips; the rest of the line after the last one. */
		field-sizing: content;
		min-width: 2px;
		padding: 0;
		border: 0;
		outline: none;
		background: none;
		line-height: 22px;
	}
	input.last {
		flex: 1;
		min-width: 8ch;
	}
	.placeholder {
		margin: 0;
		color: var(--text-3);
	}
</style>
