<script lang="ts">
	// The task list, as sections: tasks without a category first (no title), then each
	// category's title followed by its tasks (see `buildView`). Other features plug in
	// through `dueTone` and can drive a keyboard cursor through `cursorId` /
	// `selectedIds` / `renamingId` / `draft` (folds through `foldedIds`, the gutter's
	// numbers through `lineNumber`), so this
	// component knows nothing about importance, Claude, categories or vim.
	import type { Snippet } from 'svelte';
	import Highlight from '#lib/core/ui/Highlight.svelte';
	import LineNumber from '#lib/core/ui/LineNumber.svelte';
	import { formatDateLong } from '../due';
	import { countLabel, sectionName, type Section, type Slot } from '../outline';
	import type { TasksStore } from '../tasks.store.svelte';
	import type { DueTone, Task } from '../types';
	import DraftRow from './DraftRow.svelte';
	import RenameInput from './RenameInput.svelte';
	import TaskRow from './TaskRow.svelte';

	let {
		sections,
		store,
		now,
		tz,
		readOnly,
		dueTone,
		prefix,
		cursorId = null,
		lineNumber,
		selectedIds,
		hiddenIds,
		foldedIds,
		markerId = null,
		renamingId = null,
		onpick,
		onunfold,
		onrenamed,
		onrenamesection,
		draft = null,
		onaddsection,
		ondraftdone,
		highlight = null,
		empty
	}: {
		/** What to show, from `buildView` (already without hidden tasks and titles). */
		sections: Section[];
		store: TasksStore;
		now: number | null;
		tz: string;
		/** Set on a device that can only view: a click on a box calls it instead of ticking it. */
		readOnly?: () => void;
		/** How urgent a task is (e.g. from its importance), shown as its due date's color. */
		dueTone?: (task: Task) => DueTone | null;
		/** Shown before a task's title, e.g. its category on a list without category titles. */
		prefix?: (task: Task) => string | null;
		/** The focused line: a title, task or subtask id (highlighted; the page keeps it in view). */
		cursorId?: string | null;
		/** The number shown left of a line (title, task or subtask), if any. */
		lineNumber?: (id: string) => number | undefined;
		/** Lines shown as selected. */
		selectedIds?: ReadonlySet<string>;
		/** Subtask ids not to show (hidden tasks and titles are already left out of `sections`). */
		hiddenIds?: ReadonlySet<string>;
		/**
		 * Folded titles and tasks: a folded title shows none of its tasks (except while a
		 * new task is being added to it), a folded task only its own line. Each says how
		 * many tasks it hides: a title at its right end, a task under it.
		 */
		foldedIds?: ReadonlySet<string>;
		/**
		 * Draw a marker line below this line: below the whole task (with its subtasks) for
		 * a task id, below the subtask or the title otherwise. E.g. where a paste will go.
		 */
		markerId?: string | null;
		/** The line whose title is an input, with the text selected. */
		renamingId?: string | null;
		/** Called with the line (title, task or subtask id) the user clicked. */
		onpick?: (id: string) => void;
		/** Called when what a folded line says it hides ("5 tasks", "Hiding …") is clicked. */
		onunfold?: (id: string) => void;
		/** Called when inline title editing ends (saved or cancelled). */
		onrenamed?: () => void;
		/** Saves a section title edited inline. */
		onrenamesection?: (id: string, name: string) => void;
		/** Show a placeholder row for a new task here (see `draftSlot`). */
		draft?: Slot | null;
		/**
		 * A draft typed as "#Name" adds a section (category) there instead of a task.
		 * Resolves to its id, or null if that failed. Without it, "#..." is a normal task.
		 */
		onaddsection?: (name: string, slot: Slot) => Promise<string | null>;
		/** Called when the draft is saved (with the new line's id) or cancelled (null). */
		ondraftdone?: (lineId: string | null) => void;
		/** Shown instead of the list when there is nothing at all and no draft. */
		empty?: Snippet;
		/** What a search found (`/`): marked wherever it is in a title or tag. */
		highlight?: string | null;
	} = $props();

	const nothing = $derived(sections.every((s) => s.id === null && s.tasks.length === 0));

	async function saveDraft(slot: Slot, title: string): Promise<string | null> {
		const name = sectionName(title);
		if (name !== null && onaddsection) return name ? onaddsection(name, slot) : null;
		const task = await store.create({
			title,
			categoryId: slot.sectionId,
			...slot.fields,
			...(slot.position && { position: slot.position })
		});
		return task?.id ?? null;
	}

	/** The new task's placeholder: says which due date it gets, if one. */
	function draftHint(slot: Slot) {
		if (onaddsection) return 'New task, or #Name for a category';
		const date = slot.fields?.properties?.dueDate;
		return date ? `New task, due ${formatDateLong(date)}` : 'New task';
	}

	/** Picks the line under the pointer: a subtask if one was clicked, else the row's line. */
	function pick(event: PointerEvent, id: string) {
		const line = (event.target as Element).closest<HTMLElement>('[data-line]');
		onpick?.(line?.dataset.line ?? id);
	}

	function scrollIntoView(node: HTMLElement) {
		node.scrollIntoView({ block: 'nearest' });
	}
</script>

{#snippet draftRow(slot: Slot, nested: boolean)}
	<li class:nested {@attach scrollIntoView}>
		<DraftRow
			save={(title) => saveDraft(slot, title)}
			ondone={(id) => ondraftdone?.(id)}
			hint={draftHint(slot)}
		/>
	</li>
{/snippet}

{#snippet marker(nested: boolean)}<li class="marker" class:nested aria-hidden="true"></li>{/snippet}

{#snippet hiding(id: string, count: number, nested: boolean)}
	<li class="hiding" class:nested>
		<button type="button" onclick={() => onunfold?.(id)}>Hiding {countLabel(count, 0)}</button>
	</li>
{/snippet}

{#if nothing && !draft}
	{#if empty}{@render empty()}{:else}<p class="empty">Nothing here yet.</p>{/if}
{:else}
	<ul class="list">
		{#each sections as section (section.id ?? '')}
			{@const folded = section.id !== null && !!foldedIds?.has(section.id) && draft?.sectionId !== section.id}
			<!-- Under a category title, its tasks sit one step in (see .nested). -->
			{@const nested = section.id !== null}
			{#if section.id}
				<li
					class="section"
					class:cursor={cursorId === section.id && !draft}
					class:selected={selectedIds?.has(section.id)}
					data-line={section.id}
					onpointerdown={(e) => pick(e, section.id!)}
				>
					<LineNumber n={lineNumber?.(section.id)} current={cursorId === section.id} />
					<h2>
						<span class="name">
							{#if renamingId === section.id}
								<RenameInput
									value={section.name ?? ''}
									label="Category name"
									onsave={(name) => onrenamesection?.(section.id!, name)}
									ondone={onrenamed}
								/>
							{:else}
								<Highlight text={section.name ?? ''} query={highlight} />
							{/if}
						</span>
						{#if folded}
							<button type="button" class="hidden-count" onclick={() => onunfold?.(section.id!)}>
								{countLabel(section.tasks.length, 0)}
							</button>
						{/if}
					</h2>
				</li>
				{#if markerId === section.id}{@render marker(nested)}{/if}
			{/if}
			{#if draft && draft.sectionId === section.id && !draft.position}
				{@render draftRow(draft, nested)}
			{/if}
			{#each folded ? [] : section.tasks as task (task.id)}
				{@const taskFolded = !!foldedIds?.has(task.id)}
				{#if draft?.position?.anchorId === task.id && draft.position.side === 'above'}
					{@render draftRow(draft, nested)}
				{/if}
				<li
					class:nested
					class:cursor={cursorId === task.id && !draft}
					class:selected={selectedIds?.has(task.id)}
					onpointerdown={(e) => pick(e, task.id)}
				>
					<TaskRow
						{task}
						{store}
						{now}
						{tz}
						{readOnly}
						{dueTone}
						prefix={prefix?.(task) ?? null}
						{cursorId}
						{lineNumber}
						{selectedIds}
						{hiddenIds}
						folded={taskFolded}
						{markerId}
						{renamingId}
						{onrenamed}
						{highlight}
					/>
				</li>
				{#if taskFolded}{@render hiding(task.id, task.subtasks.filter((s) => !hiddenIds?.has(s.id)).length, nested)}{/if}
				{#if markerId === task.id}{@render marker(nested)}{/if}
				{#if draft?.position?.anchorId === task.id && draft.position.side === 'below'}
					{@render draftRow(draft, nested)}
				{/if}
			{/each}
		{/each}
	</ul>
{/if}

<style>
	/* The containing block of the line numbers, in the gutter on its left. */
	.list {
		position: relative;
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		/* One step in, as subtasks sit under their task: a checkbox and the gap after it. */
		--indent: 26px;
	}
	li {
		border-radius: var(--line-radius);
	}
	/* Tasks under a category title (and their draft row, paste marker and "Hiding …"). */
	li.nested {
		margin-left: var(--indent);
	}
	li.cursor {
		background: var(--cursor-row);
	}
	li.selected {
		background: var(--selected-row);
	}
	/* As tall as a task's line (--line), so the lines, and the numbers beside them, are
	   evenly spaced. */
	.section {
		padding: calc((var(--line) - 1.5 * 15px) / 2) 12px;
	}
	h2 {
		display: flex;
		align-items: baseline;
		gap: 12px;
		font-size: 15px;
		font-weight: 650;
		line-height: 1.5;
		letter-spacing: -0.005em;
	}
	.name {
		flex: 1;
		min-width: 0;
	}
	/* A folded title's "5 tasks", at its right end. */
	.hidden-count {
		flex: none;
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		font-size: 12px;
		font-weight: 400;
		letter-spacing: normal;
		color: var(--text-3);
		cursor: pointer;
	}
	.hidden-count:hover {
		color: var(--text-2);
	}
	/* Right under a folded task, outside its highlight. */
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
	.marker.nested {
		margin-left: calc(var(--indent) + 8px);
	}
	.empty {
		padding: 40px 0;
		text-align: center;
		color: var(--text-3);
	}
</style>
