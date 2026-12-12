<script lang="ts">
	import { formatWhen } from '#lib/core/time.ts';
	import LineNumber from '#lib/core/ui/LineNumber.svelte';
	import type { TasksStore } from '../tasks.store.svelte';
	import { dueInstant } from '../due';
	import { countLabel } from '../outline';
	import { filledProperties, propertyDef, type PropertyOwner } from '../properties';
	import type { DueTone, Task } from '../types';
	import { EDITORS } from './details/editors';
	import RenameInput from './RenameInput.svelte';

	let {
		task,
		store,
		now,
		tz,
		readOnly,
		cursorId = null,
		lineNumber,
		selectedIds,
		hiddenIds,
		folded = false,
		onunfold,
		markerId = null,
		renamingId = null,
		onrenamed,
		dueTone,
		prefix = null
	}: {
		task: Task;
		store: TasksStore;
		now: number | null;
		tz: string;
		/** Set on a device that can only view: a click on a box calls it instead of ticking it. */
		readOnly?: () => void;
		/** The focused line; highlights a subtask when it is one of this task's. */
		cursorId?: string | null;
		/** The number shown left of this task's line and its subtasks' (see TaskList). */
		lineNumber?: (id: string) => number | undefined;
		/** Selected lines; highlights this task's subtasks that are among them. */
		selectedIds?: ReadonlySet<string>;
		/** Subtasks not to show (e.g. yanked, waiting to be pasted). */
		hiddenIds?: ReadonlySet<string>;
		/** Folded: only the line itself (title, due date, tags), no subtasks; the title says how many it hides. */
		folded?: boolean;
		/** Called when a folded task's "3 tasks" is clicked. */
		onunfold?: () => void;
		/** Draws a marker line below the subtask with this id, if it is one of this task's. */
		markerId?: string | null;
		/** The line (this task or one of its subtasks) whose title is being edited. */
		renamingId?: string | null;
		onrenamed?: () => void;
		/** How urgent the task is, shown as the due date's color; red anyway once overdue. */
		dueTone?: (task: Task) => DueTone | null;
		/** Shown before the title, e.g. the task's category: "Work: Report". */
		prefix?: string | null;
	} = $props();

	const due = $derived.by(() => {
		const { dueDate, dueTime } = task.properties;
		if (!dueDate || now === null) return null;
		const ms = dueInstant(dueDate, dueTime, tz);
		const tone = task.done ? null : (dueTone?.(task) ?? (ms < now ? 'late' : null));
		return { label: formatWhen(ms, now, tz, !dueTime), tone };
	});
	const shownSubtasks = $derived(task.subtasks.filter((s) => !hiddenIds?.has(s.id)));
	const inline = $derived(inlineProperties(task.properties, 'task'));

	/** Properties shown at the end of a task's or subtask's line (e.g. tags), when they have a value. */
	function inlineProperties(properties: object, owner: PropertyOwner) {
		const values = properties as Record<string, unknown>;
		return filledProperties(properties, owner).flatMap((key) => {
			const Inline = propertyDef(key).inList ? EDITORS[propertyDef(key).kind].Inline : undefined;
			return Inline ? [{ key, Inline, value: values[key] }] : [];
		});
	}

	// Ticking and renaming go through the store's undoable commands, mouse or keyboard alike.
	function toggleSubtask(id: string, done: boolean) {
		store.setDone({ taskIds: [], subtasks: [{ parentId: task.id, subtaskIds: [id] }], done });
	}

	// On a device that can only view, a click on a box doesn't tick it.
	function refuse(event: MouseEvent) {
		if (!readOnly) return;
		event.preventDefault();
		readOnly();
	}
</script>

<div class="row" class:done={task.done} data-line={task.id}>
	<LineNumber n={lineNumber?.(task.id)} current={cursorId === task.id} />
	<input
		type="checkbox"
		class="check"
		checked={task.done}
		aria-label="Mark {task.title} as {task.done ? 'not done' : 'done'}"
		onclick={refuse}
		onchange={(e) => store.setDone({ taskIds: [task.id], subtasks: [], done: e.currentTarget.checked })}
	/>

	<div class="body">
		<div class="head">
			<span class="title" class:prefixed={prefix}>
				{#if prefix}<span class="prefix">{prefix}:</span>{/if}
				<span class="text">
					{#if renamingId === task.id}
						<RenameInput
							value={task.title}
							label="Title"
							onsave={(title) => store.rename(task.id, title)}
							ondone={onrenamed}
						/>
					{:else}
						{task.title}{#if folded}
							<button type="button" class="hidden-count" onclick={onunfold}>
								<span class="dot" aria-hidden="true"></span>{countLabel(shownSubtasks.length, 0)}
							</button>
						{/if}
					{/if}
				</span>
			</span>
			<span class="meta">
				{#if due}<span class={due.tone}>{due.label}</span>{/if}
				{#each inline as { key, Inline, value } (key)}
					<Inline {value} />
				{/each}
			</span>
		</div>

		{#if shownSubtasks.length && !folded}
			<ul class="subtasks">
				{#each shownSubtasks as sub (sub.id)}
					{@const subInline = inlineProperties(sub.properties, 'subtask')}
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
							<!-- Laid out like the task's own line: the title, then its tags at the end. -->
							<div class="head">
								<span class="sub-title">
									{#if renamingId === sub.id}
										<RenameInput
											value={sub.title}
											label="Subtask title"
											onsave={(title) => store.renameSubtask(task.id, sub.id, title)}
											ondone={onrenamed}
										/>
									{:else}
										{sub.title}
									{/if}
								</span>
								{#if subInline.length}
									<span class="meta">
										{#each subInline as { key, Inline, value } (key)}
											<Inline {value} />
										{/each}
									</span>
								{/if}
							</div>
						</div>
					</li>
					{#if markerId === sub.id}<li class="marker" aria-hidden="true"></li>{/if}
				{/each}
			</ul>
		{/if}
	</div>
</div>

<style>
	.row {
		display: flex;
		align-items: flex-start;
		gap: 10px;
		/* --line tall: a row of text (1.5em) and the rest above and below it. */
		padding: calc((var(--line) - 1.5em) / 2) 12px;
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
	/* "Work: Report": the prefix stays put while the title wraps or is edited. */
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
	/* A folded task's "· 3 tasks", right after its title; as a folded category title's. */
	.hidden-count {
		/* As wide as the space that was here: the title's text ends right at its last letter. */
		/* margin-left: 4px; */
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		font-size: 12px;
		font-weight: 400;
		color: var(--text-3);
		white-space: nowrap;
		cursor: pointer;
	}
	.hidden-count:hover {
		color: var(--text-2);
	}
	.dot {
		display: inline-block;
		width: 3px;
		height: 3px;
		margin: 0 6px;
		border-radius: 50%;
		background: currentColor;
		vertical-align: middle;
		color: var(--text-3);
	}
	/* The negative margins let the tag chips (22px) reach into the line's padding instead of
	   making the line taller than --line. */
	.meta {
		flex: none;
		display: flex;
		align-items: center;
		align-self: center;
		margin-block: -2px;
		gap: 10px;
		font-size: 12px;
		color: var(--text-2);
		white-space: nowrap;
	}
	.late {
		color: var(--danger);
	}
	.soon {
		color: var(--warn);
	}
	/* Subtasks look exactly like task rows (same text, box and padding as the list), just
	   indented. The margins line the first and last one up with the row's own padding, so
	   the spacing between lines is the same everywhere. */
	.subtasks {
		--pad: calc((var(--line) - 1.5em) / 2);
		list-style: none;
		margin: var(--pad) 0 calc(-1 * var(--pad));
		padding: 0;
		display: grid;
	}
	.subtasks li {
		margin-inline: -12px;
		padding: var(--pad) 12px;
		border-radius: var(--line-radius);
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
	.sub-row .head {
		flex: 1;
		min-width: 0;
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

	/* Finished tasks stay in the list, just quieter. */
	.done .title,
	.done .prefix,
	.done .meta {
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
