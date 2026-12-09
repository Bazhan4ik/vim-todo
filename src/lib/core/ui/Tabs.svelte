<script lang="ts" generics="Id extends string">
	// A row of tabs: the active one filled with the text color. Only the bar: the page shows what belongs to
	// the active tab.
	let {
		tabs,
		active,
		onselect,
		focused = false,
		hint
	}: {
		tabs: readonly { id: Id; label: string }[];
		active: Id;
		onselect: (id: Id) => void;
		/** A keyboard cursor is on the bar: highlighted like a cursor row. */
		focused?: boolean;
		/** Shown on hover, e.g. the keys that switch tabs. */
		hint?: string;
	} = $props();
</script>

<div class="tabs" class:focused role="tablist" title={hint}>
	{#each tabs as tab (tab.id)}
		<button
			type="button"
			role="tab"
			aria-selected={tab.id === active}
			class:active={tab.id === active}
			onclick={() => onselect(tab.id)}
		>
			{tab.label}
		</button>
	{/each}
</div>

<style>
	.tabs {
		display: inline-flex;
		gap: 2px;
		border-radius: var(--line-radius);
	}
	.tabs.focused {
		background: var(--cursor-row);
	}
	button {
		padding: 0 10px;
		border: 0;
		border-radius: var(--line-radius);
		background: none;
		font: inherit;
		font-size: 13.5px;
		font-weight: 500;
		line-height: var(--line);
		color: var(--text-2);
		cursor: pointer;
	}
	button:hover {
		background: var(--hover);
		color: var(--text);
	}
	button.active {
		background: var(--text);
		color: var(--surface);
	}
</style>
