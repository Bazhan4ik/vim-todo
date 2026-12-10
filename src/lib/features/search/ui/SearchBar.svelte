<script lang="ts">
	// The search's input (`/`), at the bottom left of the screen as vim's command line is,
	// over the page without hiding it, so the matches show while it is typed. On its right,
	// which match the cursor shows and how many lines match ("2/5"; in select mode, of the
	// selection's section, which the cursor can't leave). Enter searches, Esc (or
	// Backspace with nothing typed) cancels; clicking elsewhere leaves the cursor where it is.
	import type { SearchStore } from '../search.store.svelte';

	let { search }: { search: SearchStore } = $props();

	function onkeydown(event: KeyboardEvent & { currentTarget: HTMLInputElement }) {
		if (event.isComposing) return;
		if (event.key === 'Enter') {
			event.preventDefault();
			search.submit();
		} else if (event.key === 'Escape' || (event.key === 'Backspace' && !event.currentTarget.value)) {
			event.preventDefault();
			search.cancel();
		} else if (event.key === 'Tab') {
			// Not out of the input.
			event.preventDefault();
		}
	}

	function focus(input: HTMLInputElement) {
		input.focus();
	}
</script>

{#if search.typing !== null}
	<div class="search" role="search">
		<span class="slash" aria-hidden="true">/</span>
		<input
			value={search.typing}
			oninput={(e) => search.type(e.currentTarget.value)}
			{onkeydown}
			onblur={() => search.stop()}
			aria-label="Search titles and tags"
			autocomplete="off"
			autocapitalize="off"
			spellcheck="false"
			{@attach focus}
		/>
		{#if search.count}
			<span class="count" class:none={search.count.total === 0}>
				{#if search.count.total}{search.count.index ?? '–'}/{search.count.total}{:else if search.count.selecting}None in this section{:else}No match{/if}
			</span>
		{/if}
	</div>
{/if}

<style>
	/* Low enough to stay under the line the cursor is kept on (SCROLL_MARGIN_PX), and narrow
	   enough to stay left of the list (and its line numbers) on a wide screen. */
	.search {
		position: fixed;
		left: 16px;
		bottom: 10px;
		z-index: 40;
		display: flex;
		align-items: center;
		gap: 4px;
		width: min(280px, calc(100vw - 32px));
		padding: 5px 12px;
		background: var(--surface);
		border: 1px solid var(--border-strong);
		border-radius: 6px;
		font-size: 14px;
	}
	.slash {
		color: var(--text-3);
	}
	input {
		flex: 1;
		min-width: 0;
		padding: 0;
		border: 0;
		background: none;
		outline: none;
	}
	.count {
		flex: none;
		font-size: 12px;
		font-variant-numeric: tabular-nums;
		color: var(--text-3);
	}
	.count.none {
		color: var(--danger);
	}
</style>
