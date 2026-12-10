<script lang="ts">
	// The Jobs tab's list: each job (JobRow) with its subtasks, in list order (see
	// `buildJobView`). Like the task list, a keyboard cursor drives it through `cursorId` /
	// `selectedIds` / `renamingId` / `draft` / `foldedIds` / `lineNumber`; it knows nothing
	// about vim.
	import type { Snippet } from 'svelte';
	import DraftRow from '#lib/features/tasks/ui/DraftRow.svelte';
	import type { JobsStore } from '../jobs.store.svelte';
	import type { Job } from '../types';
	import JobRow from './JobRow.svelte';

	let {
		jobs,
		store,
		now,
		tz,
		readOnly,
		cursorId = null,
		lineNumber,
		selectedIds,
		hiddenIds,
		foldedIds,
		markerId = null,
		renamingId = null,
		draft = null,
		onpick,
		onunfold,
		onrenamed,
		ondraftdone,
		highlight = null,
		empty
	}: {
		/** What to show, in order (from `buildJobView`, already without hidden jobs). */
		jobs: Job[];
		store: JobsStore;
		now: number | null;
		tz: string;
		/** Set on a device that can only view: a click on a box calls it instead of ticking it. */
		readOnly?: () => void;
		cursorId?: string | null;
		/** The number shown left of a line (job or subtask), if any. */
		lineNumber?: (id: string) => number | undefined;
		selectedIds?: ReadonlySet<string>;
		/** Subtask ids not to show. */
		hiddenIds?: ReadonlySet<string>;
		/** Folded jobs show only their own line. */
		foldedIds?: ReadonlySet<string>;
		/** Draw a marker line below this line (below the whole job for a job id). */
		markerId?: string | null;
		renamingId?: string | null;
		/** A row for a new job, next to the job of line `anchorId` (`o` below, `O` above). */
		draft?: { anchorId: string | null; side: 'above' | 'below' } | null;
		onpick?: (id: string) => void;
		onunfold?: (id: string) => void;
		onrenamed?: () => void;
		/** Called when the new-job row is saved (with the new job's id) or cancelled (null). */
		ondraftdone?: (id: string | null) => void;
		/** Shown instead of the list when there are no jobs and no draft. */
		empty?: Snippet;
		/** What a search found (`/`): marked wherever it is in a company, title or tag. */
		highlight?: string | null;
	} = $props();

	/** The job the draft opens next to: the anchor's job (null: at the top). */
	const draftJobId = $derived.by(() => {
		const anchor = draft?.anchorId;
		if (!anchor) return null;
		return jobs.find((j) => j.id === anchor || j.subtasks.some((s) => s.id === anchor))?.id ?? null;
	});

	function saveDraft(title: string) {
		return store.create(title, draftJobId ? { anchorId: draftJobId, side: draft!.side } : null);
	}

	/** Picks the line under the pointer: a subtask if one was clicked, else the row's job. */
	function pick(event: PointerEvent, id: string) {
		const line = (event.target as Element).closest<HTMLElement>('[data-line]');
		onpick?.(line?.dataset.line ?? id);
	}

	function scrollIntoView(node: HTMLElement) {
		node.scrollIntoView({ block: 'nearest' });
	}
</script>

{#snippet draftRow()}
	<li {@attach scrollIntoView}>
		<DraftRow save={saveDraft} ondone={(id) => ondraftdone?.(id)} hint="New job (one of your own)" />
	</li>
{/snippet}

{#if jobs.length === 0 && !draft}
	{#if empty}{@render empty()}{:else}<p class="empty">No jobs yet.</p>{/if}
{:else}
	<ul class="list">
		{#if draft && !draftJobId}{@render draftRow()}{/if}
		{#each jobs as job (job.id)}
			{@const folded = !!foldedIds?.has(job.id)}
			{#if draft && draftJobId === job.id && draft.side === 'above'}{@render draftRow()}{/if}
			<li
				class:cursor={cursorId === job.id && !draft}
				class:selected={selectedIds?.has(job.id)}
				onpointerdown={(e) => pick(e, job.id)}
			>
				<JobRow
					{job}
					{store}
					{now}
					{tz}
					{readOnly}
					{cursorId}
					{lineNumber}
					{selectedIds}
					{hiddenIds}
					{folded}
					{markerId}
					{renamingId}
					{onrenamed}
					{highlight}
				/>
			</li>
			{#if folded}
				{@const count = job.subtasks.filter((s) => !hiddenIds?.has(s.id)).length}
				<li class="hiding">
					<button type="button" onclick={() => onunfold?.(job.id)}>Hiding {count} subtask{count === 1 ? '' : 's'}</button>
				</li>
			{/if}
			{#if markerId === job.id}<li class="marker" aria-hidden="true"></li>{/if}
			{#if draft && draftJobId === job.id && draft.side === 'below'}{@render draftRow()}{/if}
		{/each}
	</ul>
{/if}

<style>
	/* As the task list (tasks/ui/TaskList.svelte), line numbers in its left gutter included. */
	.list {
		position: relative;
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 2px;
		/* Still the taller lines, not the task list's (app.css): the draft row (DraftRow) follows these. */
		--line: 39px;
		--line-radius: var(--radius);
	}
	li {
		border-radius: var(--radius);
	}
	li.cursor {
		background: var(--cursor-row);
	}
	li.selected {
		background: var(--selected-row);
	}
	/* Right under the folded line, outside its highlight. */
	.hiding {
		margin-top: -1px;
		padding-bottom: 6px;
		text-align: center;
		font-size: 11.5px;
		line-height: 1.3;
	}
	.hiding button {
		padding: 0 6px;
		border: 0;
		background: none;
		font: inherit;
		color: var(--text-3);
		cursor: pointer;
	}
	.hiding button:hover {
		color: var(--text-2);
	}
	.marker {
		height: 2px;
		margin: -1px 8px;
		border-radius: 1px;
		background: var(--marker);
	}
	.empty {
		padding: 40px 0;
		text-align: center;
		color: var(--text-3);
	}
</style>
