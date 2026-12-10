<script lang="ts">
	// One job in the list, laid out like a task row: the box says "applied", then the
	// company and title, with what it is (where, pay, term) under them; at the end of the
	// line how it went, the deadline and your tags. Its subtasks follow, indented.
	import { untrack } from 'svelte';
	import { notify } from '#lib/core/notify.svelte.ts';
	import Highlight from '#lib/core/ui/Highlight.svelte';
	import LineNumber from '#lib/core/ui/LineNumber.svelte';
	import TagChips from '#lib/features/tasks/ui/details/TagChips.svelte';
	import RenameInput from '#lib/features/tasks/ui/RenameInput.svelte';
	import { deadlineLabel, jobFacts, OUTCOME_LABELS } from '../format';
	import type { JobsStore } from '../jobs.store.svelte';
	import type { Job } from '../types';

	let {
		job,
		store,
		now,
		tz,
		readOnly,
		cursorId = null,
		lineNumber,
		selectedIds,
		hiddenIds,
		folded = false,
		markerId = null,
		renamingId = null,
		onrenamed,
		highlight = null
	}: {
		job: Job;
		store: JobsStore;
		now: number | null;
		tz: string;
		/** Set on a device that can only view: a click on a box calls it instead of ticking it. */
		readOnly?: () => void;
		/** The focused line; highlights a subtask when it is one of this job's. */
		cursorId?: string | null;
		/** The number shown left of this job's line and its subtasks' (see JobList). */
		lineNumber?: (id: string) => number | undefined;
		selectedIds?: ReadonlySet<string>;
		/** Subtasks not to show (yanked, waiting to be pasted). */
		hiddenIds?: ReadonlySet<string>;
		/** Folded: no subtasks. */
		folded?: boolean;
		/** Draws a marker line below the subtask with this id, if it is one of this job's. */
		markerId?: string | null;
		/** The line (this job or one of its subtasks) whose title is being edited. */
		renamingId?: string | null;
		onrenamed?: () => void;
		/** What a search found (`/`): marked wherever it is in the company, a title or a tag. */
		highlight?: string | null;
	} = $props();

	const facts = $derived(jobFacts(job));
	const deadline = $derived(job.deadline && now !== null ? deadlineLabel(job.deadline, now, tz) : null);
	const shownSubtasks = $derived(job.subtasks.filter((s) => !hiddenIds?.has(s.id)));

	// `i` on a found posting: its title is the posting's.
	$effect(() => {
		if (renamingId !== job.id || job.addedBy === 'me') return;
		untrack(() => {
			notify('A job the searcher found keeps the title of its posting.');
			onrenamed?.();
		});
	});

	function toggleSubtask(id: string, done: boolean) {
		store.setApplied({ jobIds: [], subtasks: [{ jobId: job.id, subtaskIds: [id] }], done });
	}

	// On a device that can only view, a click on a box doesn't tick it.
	function refuse(event: MouseEvent) {
		if (!readOnly) return;
		event.preventDefault();
		readOnly();
	}
</script>

<div class="row" class:done={job.applied} data-line={job.id}>
	<LineNumber n={lineNumber?.(job.id)} current={cursorId === job.id} />
	<input
		type="checkbox"
		class="check"
		checked={job.applied}
		aria-label="Mark {job.title} as {job.applied ? 'not applied' : 'applied'}"
		onclick={refuse}
		onchange={(e) => store.setApplied({ jobIds: [job.id], subtasks: [], done: e.currentTarget.checked })}
	/>

	<div class="body">
		<div class="head">
			<span class="title" class:prefixed={job.company}>
				{#if job.company}<span class="prefix"><Highlight text={job.company} query={highlight} />:</span>{/if}
				<span class="text">
					{#if renamingId === job.id && job.addedBy === 'me'}
						<RenameInput value={job.title} label="Title" onsave={(title) => store.rename(job.id, title)} ondone={onrenamed} />
					{:else}
						<Highlight text={job.title} query={highlight} />
					{/if}
				</span>
			</span>
			<span class="meta">
				{#if job.outcome}<span class="outcome {job.outcome}">{OUTCOME_LABELS[job.outcome]}</span>{/if}
				{#if job.closedAt && !job.applied}<span class="closed">closed</span>{/if}
				{#if deadline && !job.applied}<span class:overdue={deadline.overdue}>{deadline.label}</span>{/if}
				{#if job.tags.length}<TagChips value={job.tags} {highlight} />{/if}
			</span>
		</div>
		{#if facts}<p class="facts">{facts}</p>{/if}

		{#if shownSubtasks.length && !folded}
			<ul class="subtasks">
				{#each shownSubtasks as sub (sub.id)}
					<li
						class:checked={sub.done}
						class:cursor={cursorId === sub.id}
						class:selected={selectedIds?.has(sub.id)}
						data-line={sub.id}
					>
						<LineNumber n={lineNumber?.(sub.id)} current={cursorId === sub.id} />
						<!-- Not a <label>: clicking the text focuses the line, only the box ticks it. -->
						<div class="sub-row">
							<input
								type="checkbox"
								class="check"
								checked={sub.done}
								aria-label="Mark {sub.title} as {sub.done ? 'not done' : 'done'}"
								onclick={refuse}
								onchange={(e) => toggleSubtask(sub.id, e.currentTarget.checked)}
							/>
							<span class="sub-title">
								{#if renamingId === sub.id}
									<RenameInput
										value={sub.title}
										label="Subtask title"
										onsave={(title) => store.renameSubtask(job.id, sub.id, title)}
										ondone={onrenamed}
									/>
								{:else}
									<Highlight text={sub.title} query={highlight} />
								{/if}
							</span>
						</div>
					</li>
					{#if markerId === sub.id}<li class="marker" aria-hidden="true"></li>{/if}
				{/each}
			</ul>
		{/if}
	</div>
</div>

<style>
	/* The same box, text and spacing as a task row (tasks/ui/TaskRow.svelte). */
	.row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		padding: 9px 12px;
	}
	.row > .check {
		margin-top: 2.5px;
	}
	.body {
		flex: 1;
		min-width: 0;
	}
	.head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: 12px;
	}
	.title {
		flex: 1;
		min-width: 0;
		text-align: left;
		font-weight: 500;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	/* "Company: Title": the company stays put while the title wraps or is edited. */
	.title.prefixed {
		display: flex;
		gap: 0.3em;
	}
	.prefixed .text {
		flex: 1;
		min-width: 0;
	}
	.prefix {
		flex: none;
		color: var(--text-2);
	}
	.meta {
		flex: none;
		display: flex;
		align-items: center;
		align-self: center;
		gap: 10px;
		font-size: 12px;
		color: var(--text-2);
		white-space: nowrap;
	}
	.overdue,
	.closed {
		color: var(--danger);
	}
	.outcome {
		padding: 0 7px;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		line-height: 18px;
		color: var(--text);
	}
	.outcome.rejected,
	.outcome.withdrawn {
		color: var(--text-3);
	}
	.facts {
		margin-top: 1px;
		font-size: 13px;
		line-height: 1.45;
		color: var(--text-2);
		overflow-wrap: anywhere;
	}
	/* Subtasks look exactly like a task's subtasks: rows, just indented. */
	.subtasks {
		list-style: none;
		margin: 11px 0 -9px;
		padding: 0;
		display: grid;
		gap: 2px;
	}
	.subtasks li {
		margin-inline: -12px;
		padding: 9px 12px;
		border-radius: var(--radius);
	}
	.subtasks li.cursor {
		background: var(--cursor-row);
	}
	.subtasks li.selected {
		background: var(--selected-row);
	}
	.subtasks li.marker {
		height: 2px;
		margin: -1px -4px;
		padding: 0;
		border-radius: 1px;
		background: var(--marker);
	}
	.sub-title {
		flex: 1;
		min-width: 0;
		font-weight: 500;
		line-height: 1.5;
		overflow-wrap: anywhere;
	}
	.subtasks .sub-row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
	}
	.subtasks .check {
		margin-top: 2.5px;
	}
	.subtasks .checked .sub-title {
		color: var(--text-3);
		font-weight: 400;
	}
	.subtasks .checked .check:checked {
		background: var(--text-3);
		border-color: var(--text-3);
	}

	/* Applied: it stays in the list, just quieter. */
	.done .title,
	.done .prefix,
	.done .facts {
		color: var(--text-3);
		font-weight: 400;
	}
	.done > .check:checked {
		background: var(--text-3);
		border-color: var(--text-3);
	}

	@media (max-width: 520px) {
		.head {
			flex-direction: column;
			gap: 2px;
		}
	}
</style>
