<script lang="ts">
	// A line's number, faint, in the gutter left of a list (e.g. vim's relative numbers).
	// It sits outside the list, so the lines don't move: put it first in the line's
	// element, and make the list `position: relative` with nothing positioned in between.
	// It lines up with the line's first row of text.
	let { n, current = false }: { n: number | undefined; current?: boolean } = $props();
</script>

{#if n !== undefined}
	<span class="line-number" class:current aria-hidden="true"><span>{n}</span></span>
{/if}

<style>
	/* 1lh in the line's own font: as tall as its first row of text. */
	.line-number {
		position: absolute;
		right: calc(100% + 10px);
		height: 1lh;
		display: flex;
		align-items: center;
		pointer-events: none;
		user-select: none;
	}
	span span {
		font-size: 12.5px;
		font-weight: 400;
		font-variant-numeric: tabular-nums;
		letter-spacing: normal;
		color: var(--text-3);
		opacity: 0.4;
	}
	.current span {
		opacity: 1;
	}
	/* No gutter to spare on a narrow screen. */
	@media (max-width: 640px) {
		.line-number {
			display: none;
		}
	}
</style>
