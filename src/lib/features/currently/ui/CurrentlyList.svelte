<script lang="ts">
	// The Currently lines above the list: the one being worked on, a flashing red dot
	// before its title, how long ago it was started and, with a time estimate, how long is
	// left; then the ones waiting their turn, titles only. Each title comes after its
	// category's, a subtask's after its task's ("Work: Report: Draft intro"); a task is its
	// own line, never its subtasks. Only the first line is the vim
	// cursor's; its keys are the page's: Enter ticks it, dd takes it off, Backspace starts
	// it over, l / h open / close its details.
	import { currentlyTimes } from '../format';

	let {
		lineId,
		title,
		waiting,
		startedAt,
		estimate,
		now,
		cursor = false,
		onpick
	}: {
		/** The first line's `data-line`, the id the vim cursor knows it by. */
		lineId: string;
		/** The title of the one being worked on. */
		title: string;
		/** The ones after it, in order. */
		waiting: { key: string; title: string }[];
		/** When work on it started (ISO), null if unknown. */
		startedAt: string | null;
		/** Its time estimate in minutes, if any. */
		estimate: number | null;
		/** The time (ms) for the labels; null while rendering on the server. */
		now: number | null;
		/** The cursor is on the first line. */
		cursor?: boolean;
		onpick?: () => void;
	} = $props();

	const times = $derived(startedAt && now !== null ? currentlyTimes(startedAt, estimate, now) : null);
</script>

<div class="currently">
	<!-- A click puts the vim cursor here; the keyboard gets here with the vim keys. -->
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="line first" class:cursor data-line={lineId} onpointerdown={() => onpick?.()}>
		<span class="mark"><span class="dot"></span></span>
		<span class="title">{title}</span>
		{#if times}
			<span class="meta">
				<span>{times.started}</span>
				{#if times.finish}<span class:over={times.over}>{times.finish}</span>{/if}
			</span>
		{/if}
	</div>
	{#each waiting as item (item.key)}
		<div class="line waiting">
			<span class="mark"></span>
			<span class="title">{item.title}</span>
		</div>
	{/each}
</div>

<style>
	.currently {
		margin-bottom: 14px;
	}
	/* As a task's line (padding, text), the dot where a task has its box; all of it on
	   one baseline. */
	.line {
		display: flex;
		align-items: baseline;
		gap: 10px;
		padding: calc((var(--line) - 1.5em) / 2) 12px;
		border-radius: var(--line-radius);
	}
	.cursor {
		background: var(--cursor-row);
	}
	/* As wide as a task's box, so the titles line up with the list's; level with the
	   title's first line. */
	.mark {
		flex: none;
		align-self: flex-start;
		width: 16px;
		height: 1.5em;
		display: grid;
		place-items: center;
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--danger);
		animation: flash 1.6s ease-in-out infinite;
	}
	@keyframes flash {
		50% {
			opacity: 0.2;
		}
	}
	.title {
		flex: 1;
		min-width: 0;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	.first .title {
		font-weight: 500;
	}
	.waiting .title {
		color: var(--text-2);
	}
	.meta {
		flex: none;
		display: flex;
		gap: 10px;
		font-size: 12px;
		color: var(--text-2);
		white-space: nowrap;
	}
	.over {
		color: var(--warn);
	}
	@media (max-width: 520px) {
		.first {
			flex-wrap: wrap;
		}
	}
</style>
