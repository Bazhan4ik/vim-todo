<script lang="ts">
	// A value typed as short text in a fixed format (a date as dd-mm-yy, a time as hh-mm, a
	// time estimate as 1h 30m;
	// see `text` on the property). Enter, Esc or clicking away saves if it reads; if it
	// doesn't, Enter keeps the box open (marked), Esc and clicking away drop the change.
	// An empty box removes the value.
	import { browserTimeZone } from '#lib/core/time.ts';
	import { todayIn } from '../../due';
	import type { EditorProps } from './editors';

	let { def, value, editing, onsave, ondone }: EditorProps = $props();

	const text = $derived(def.text!);
	let invalid = $state(false);
	let finished = false;

	function start(input: HTMLInputElement) {
		finished = false;
		invalid = false;
		input.focus();
		input.select();
	}

	/** Saves if the text reads; returns false if it doesn't. */
	function save(input: HTMLInputElement): boolean {
		const parsed = text.parse(input.value, todayIn(browserTimeZone()));
		if (!parsed) return false;
		if (parsed.value !== value) onsave(parsed.value);
		return true;
	}

	function finish(input: HTMLInputElement, keepIfInvalid: boolean) {
		if (finished) return;
		if (!save(input) && keepIfInvalid) {
			invalid = true;
			return;
		}
		finished = true;
		ondone();
	}

	function onkeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (event.key === 'Enter') finish(event.currentTarget, true);
		else if (event.key === 'Escape') finish(event.currentTarget, false);
	}
</script>

{#if editing}
	<input
		value={text.format(value)}
		class:invalid
		aria-label={def.label}
		aria-invalid={invalid}
		placeholder={text.hint}
		{onkeydown}
		oninput={() => (invalid = false)}
		onblur={(e) => finish(e.currentTarget, false)}
		{@attach start}
	/>
	{#if invalid}<p class="error">Type it as {text.hint}.</p>{/if}
{:else if def.isEmpty(value)}
	<p class="placeholder">{def.placeholder}</p>
{:else}
	<p>{def.describe(value)}</p>
{/if}

<style>
	p {
		margin: 0;
		line-height: 1.6;
	}
	.placeholder {
		color: var(--text-3);
	}
	input {
		display: block;
		width: calc(100% + 12px);
		margin: -5px -6px;
		padding: 4px 5px;
		line-height: 1.6;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		border-radius: 6px;
		outline: none;
	}
	input.invalid {
		border-color: var(--danger);
	}
	.error {
		margin-top: 8px;
		font-size: 12px;
		color: var(--danger);
	}
</style>
