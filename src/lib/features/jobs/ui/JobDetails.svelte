<script lang="ts">
	// The details pane of a job (`l`): the title, your tags, note and outcome (edited
	// like a task's, with the same editors), then what the posting says, read-only. A
	// cursor moves over the lines like in the list (see `jobDetailLines`). On a link line,
	// Enter (or a click) opens it in a new tab; on the outreach message, Enter copies it.
	import { untrack } from 'svelte';
	import { z } from 'zod';
	import { notify } from '#lib/core/notify.svelte.ts';
	import type { PropertyDef } from '#lib/features/tasks/properties.ts';
	import FormattedProperty from '#lib/features/tasks/ui/details/FormattedProperty.svelte';
	import TagsProperty from '#lib/features/tasks/ui/details/TagsProperty.svelte';
	import TextProperty from '#lib/features/tasks/ui/details/TextProperty.svelte';
	import RenameInput from '#lib/features/tasks/ui/RenameInput.svelte';
	import {
		formatDayLong,
		formatInstantDay,
		formatPay,
		formatTiming,
		formatWhere,
		isEditable,
		jobDetailLines,
		lineLink,
		OUTCOME_LABELS,
		parseOutcome,
		type JobDetailLine
	} from '../format';
	import type { JobField, JobsStore } from '../jobs.store.svelte';
	import type { Job, Outcome } from '../types';

	let {
		job,
		store,
		tz,
		cursorId = null,
		editingId = null,
		onpick,
		onedit,
		ondone
	}: {
		job: Job;
		store: JobsStore;
		tz: string;
		/** The details line the cursor is on. */
		cursorId?: string | null;
		/** The details line Enter / `i` was pressed on (or that was clicked). */
		editingId?: string | null;
		onpick?: (line: JobDetailLine) => void;
		onedit?: (line: JobDetailLine) => void;
		/** Called when editing a line ends (or right away on a line that isn't edited). */
		ondone?: () => void;
	} = $props();

	// Your fields, described like task properties so the task editors can show them.
	const FIELDS = {
		tags: {
			label: 'Tags',
			kind: 'tags',
			for: ['task'],
			schema: z.array(z.string()),
			empty: [],
			placeholder: 'Add tags',
			isEmpty: (tags: string[]) => tags.length === 0,
			describe: (tags: string[]) => tags.join(', ')
		},
		note: {
			label: 'Note',
			kind: 'text',
			for: ['task'],
			schema: z.string(),
			empty: '',
			placeholder: 'Add a note',
			isEmpty: (text: string) => text.trim() === '',
			describe: (text: string) => text
		},
		outcome: {
			label: 'Outcome',
			kind: 'text',
			for: ['task'],
			schema: z.enum(['interviewing', 'offer', 'rejected', 'withdrawn']).nullable(),
			empty: null,
			placeholder: 'How it went, once you applied',
			isEmpty: (outcome: Outcome | null) => outcome === null,
			describe: (outcome: Outcome | null) => (outcome ? OUTCOME_LABELS[outcome] : ''),
			text: {
				parse: (input: string) => parseOutcome(input),
				format: (outcome: Outcome | null) => outcome ?? '',
				hint: 'interviewing, offer, rejected or withdrawn'
			}
		}
	} as unknown as Record<JobField, PropertyDef>;
	const EDITORS = { tags: TagsProperty, note: TextProperty, outcome: FormattedProperty };

	const LABELS: Partial<Record<JobDetailLine, string>> = {
		apply: 'Apply',
		deadline: 'Deadline',
		company: 'Company',
		where: 'Where',
		when: 'When',
		pay: 'Pay',
		priority: 'Priority',
		fit: 'Why it fits',
		summary: 'What it is',
		skills: 'Skills',
		eligibility: 'Who can apply',
		materials: 'They ask for',
		approach: 'How to apply',
		message: 'Message to send',
		tips: 'Resume tips',
		contacts: 'People',
		posting: 'Posting',
		description: 'Full posting',
		found: 'Found'
	};

	const lines = $derived(jobDetailLines(job));
	const description = $derived(store.descriptions[job.id]);

	$effect(() => {
		if (job.hasDescription) store.loadDescription(job.id);
	});

	// Enter / `i` / a click on a line that isn't edited: open its link, copy the message, or nothing.
	$effect(() => {
		const line = editingId as JobDetailLine | null;
		if (!line || isEditable(job, line)) return;
		untrack(() => {
			const url = lineLink(job, line);
			if (url) window.open(url, '_blank', 'noopener');
			else if (line === 'message' && job.outreach?.message) copy(job.outreach.message);
			else if (line === 'title') notify('A job the searcher found keeps the title of its posting.');
			ondone?.();
		});
	});

	function copy(text: string) {
		navigator.clipboard.writeText(text).then(
			() => notify('Copied the message.'),
			() => notify('Could not copy the message.')
		);
	}

	/** Shorter link text: the address without "https://www.". */
	function linkText(url: string) {
		return url.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
	}

	// On pointerup (as in the task details): a click on a link opens it itself.
	function pointer(event: PointerEvent, line: JobDetailLine) {
		if (editingId === line) return;
		onpick?.(line);
		if (!(event.target as Element).closest('a')) onedit?.(line);
	}

	function scrollIntoView(node: HTMLElement) {
		node.scrollIntoView({ block: 'nearest' });
	}
</script>

{#snippet link(url: string, text = linkText(url))}
	<a href={url} target="_blank" rel="noopener">{text}</a>
{/snippet}

<aside aria-label="Job details">
	<ul>
		{#each lines as line (line)}
			<li
				class="line"
				class:title={line === 'title'}
				class:cursor={cursorId === line}
				onpointerup={(e) => pointer(e, line)}
				{@attach cursorId === line && scrollIntoView}
			>
				{#if line === 'title'}
					{#if job.company}<span class="parent">{job.company}</span>{/if}
					<h2 class:done={job.applied}>
						{#if editingId === 'title' && job.addedBy === 'me'}
							<RenameInput value={job.title} label="Title" onsave={(title) => store.rename(job.id, title)} ondone={() => ondone?.()} />
						{:else}
							{job.title}
						{/if}
					</h2>
				{:else if line === 'tags' || line === 'note' || line === 'outcome'}
					{@const Editor = EDITORS[line]}
					<Editor
						def={FIELDS[line]}
						value={job[line]}
						editing={editingId === line}
						onsave={(value) => store.setField(job.id, line, value as never)}
						ondone={() => ondone?.()}
					/>
				{:else}
					<span class="label">{LABELS[line]}</span>
					<div class="value">
						{#if line === 'apply'}
							{@render link(job.applyUrl)}
						{:else if line === 'deadline'}
							{#if job.deadline}Apply by {formatDayLong(job.deadline)}{:else}No deadline given{/if}{#if job.postedOn}<span class="aside then">· posted {formatDayLong(job.postedOn)}</span>{/if}
						{:else if line === 'company'}
							{#if job.companyUrl}{@render link(job.companyUrl, job.company)}{:else}{job.company}{/if}
						{:else if line === 'where'}
							{formatWhere(job)}
						{:else if line === 'when'}
							{formatTiming(job)}
						{:else if line === 'pay' && job.pay}
							{formatPay(job.pay)} {job.pay.currency}
						{:else if line === 'priority'}
							{job.priority}<span class="aside then">(1 is apply first)</span>
						{:else if line === 'fit'}
							{job.fit}
						{:else if line === 'summary'}
							{job.summary}
						{:else if line === 'skills'}
							{job.skills.join(' · ')}
						{:else if line === 'eligibility'}
							{job.eligibility}
						{:else if line === 'materials'}
							{job.materials.map((m) => m.replace('-', ' ')).join(', ')}
						{:else if line === 'approach'}
							{job.outreach?.approach}
						{:else if line === 'message'}
							<p class="long">{job.outreach?.message}</p>
							<span class="aside">Enter copies it.</span>
						{:else if line === 'tips'}
							<ul class="tips">
								{#each job.resumeTips as tip, i (i)}<li>{tip}</li>{/each}
							</ul>
						{:else if line === 'contacts'}
							{#each job.contacts as contact, i (i)}
								<div>
									{#if contact.url}{@render link(contact.url, contact.name)}{:else}{contact.name}{/if}{#if contact.role}<span class="aside then">· {contact.role}</span>{/if}
								</div>
							{/each}
						{:else if line === 'posting' && job.postingUrl}
							{@render link(job.postingUrl)}
						{:else if line === 'description'}
							{#if description === undefined}
								<span class="aside">Loading…</span>
							{:else}
								<p class="long">{description}</p>
							{/if}
						{:else if line === 'found'}
							{#if job.addedBy === 'me'}
								Added by you on {formatInstantDay(job.addedAt, tz)}
							{:else}
								{job.source || 'By the searcher'}, {formatInstantDay(job.addedAt, tz)}<span class="aside then">
									· {job.closedAt
										? `closed by ${formatInstantDay(job.closedAt, tz)}`
										: job.checkedAt
											? `still open on ${formatInstantDay(job.checkedAt, tz)}`
											: 'open'}</span
								>
							{/if}
						{/if}
					</div>
				{/if}
			</li>
		{/each}
	</ul>

	<p class="hint">
		<kbd>j</kbd> <kbd>k</kbd> move · <kbd>i</kbd> edit (<kbd>Enter</kbd> opens a link) · <kbd>dd</kbd> clear ·
		<kbd>h</kbd> back to the list
	</p>
</aside>

<style>
	/* As the task details (tasks/ui/details/TaskDetails.svelte), plus a label per line. */
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: 4px;
	}
	.line {
		padding: 9px 12px;
		border-radius: var(--radius);
		cursor: text;
	}
	.line.cursor {
		background: var(--cursor-row);
	}
	.title {
		margin-bottom: 6px;
	}
	.parent {
		display: block;
		margin-bottom: 2px;
		font-size: 12px;
		color: var(--text-3);
		overflow-wrap: anywhere;
	}
	h2 {
		font-size: 20px;
		font-weight: 650;
		line-height: 1.35;
		letter-spacing: -0.01em;
		overflow-wrap: anywhere;
	}
	h2.done {
		color: var(--text-3);
	}
	.label {
		display: block;
		margin-bottom: 2px;
		font-size: 12px;
		color: var(--text-3);
	}
	.value {
		line-height: 1.6;
		overflow-wrap: anywhere;
	}
	.aside {
		color: var(--text-3);
		font-size: 13px;
	}
	/* A side note after a value, e.g. "· posted …". */
	.then {
		margin-left: 0.3em;
	}
	.long {
		margin: 0;
		white-space: pre-line;
	}
	.tips {
		display: grid;
		gap: 4px;
		padding-left: 18px;
		list-style: disc;
	}
	a {
		color: var(--text);
		text-decoration: underline;
		text-decoration-color: var(--border-strong);
		text-underline-offset: 2px;
	}
	a:hover {
		text-decoration-color: var(--text-2);
	}
	.hint {
		margin-top: 18px;
		padding: 0 12px;
		font-size: 12px;
		color: var(--text-3);
	}
	kbd {
		font: inherit;
		font-weight: 600;
		color: var(--text-2);
	}
</style>
