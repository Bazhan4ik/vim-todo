<script lang="ts">
	import type { Importance } from '../types';

	let { importance }: { importance: Importance | undefined } = $props();
</script>

{#if importance?.note}
	<p class="note {importance.level}">
		<span class="dot" aria-hidden="true"></span>
		{importance.note}
	</p>
{/if}

<style>
	.note {
		display: flex;
		align-items: baseline;
		gap: 7px;
		margin: 3px 0 0;
		font-size: 12.5px;
		line-height: 1.45;
		color: var(--text-2);
	}
	.dot {
		flex: none;
		width: 6px;
		height: 6px;
		border-radius: 50%;
		background: var(--text-3);
		transform: translateY(-1px);
	}
	.now,
	.overdue {
		color: var(--danger);
		font-weight: 500;
	}
	.now .dot,
	.overdue .dot {
		background: var(--danger);
	}
	.soon {
		color: var(--warn);
	}
	.soon .dot {
		background: var(--warn);
	}
</style>
