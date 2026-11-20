<script lang="ts">
	// A free-text property (e.g. the note). Editing is a plain text box: Enter makes a new
	// line; Esc, Ctrl/Cmd+Enter or clicking away saves (`u` undoes it).
	import type { EditorProps } from './editors';

	let { def, value, editing, onsave, ondone }: EditorProps = $props();

	const text = $derived(typeof value === 'string' ? value : '');
	let finished = false;

	function start(area: HTMLTextAreaElement) {
		finished = false;
		area.focus();
		area.setSelectionRange(area.value.length, area.value.length);
	}

	function finish(area: HTMLTextAreaElement) {
		if (finished) return;
		finished = true;
		const next = area.value.replace(/\s+$/, '');
		if (next !== text) onsave(next);
		ondone();
	}

	function onkeydown(event: KeyboardEvent & { currentTarget: HTMLTextAreaElement }) {
		if (event.key === 'Escape' || (event.key === 'Enter' && (event.metaKey || event.ctrlKey))) {
			event.preventDefault();
			finish(event.currentTarget);
		}
	}
</script>

{#if editing}
	<textarea
		value={text}
		aria-label={def.label}
		placeholder={def.placeholder}
		maxlength="10000"
		{onkeydown}
		onblur={(e) => finish(e.currentTarget)}
		{@attach start}
	></textarea>
{:else if def.isEmpty(text)}
	<p class="placeholder">{def.placeholder}</p>
{:else}
	<p class="value">{text}</p>
{/if}

<style>
	p,
	textarea {
		margin: 0;
		line-height: 1.6;
		white-space: pre-wrap;
		overflow-wrap: anywhere;
	}
	.placeholder {
		color: var(--text-3);
	}
	textarea {
		display: block;
		width: calc(100% + 12px);
		min-height: 5lh;
		margin: -5px -6px;
		padding: 4px 5px;
		resize: none;
		field-sizing: content;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		border-radius: 6px;
		outline: none;
	}
</style>
