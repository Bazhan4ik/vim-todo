<script lang="ts">
	// The main page. This file is the composition point: it creates the stores and wires
	// features together. Tabs (`gt` / `gT`): the list, the tasks by due date (Upcoming),
	// the job positions (Jobs), Markdown notes (Notes, `notesVim`) and the week's events (Calendar,
	// `calendarVim`, its keys in ./calendar-commands.ts; Enter shows an event's details beside
	// its day); the two task lists differ
	// only in their layout (see `Layout` in outline.ts). Jobs have their own list and vim
	// cursor (`jobsVim`), with what its commands do in ./job-commands.ts. Importance colors the due dates in the list
	// (`dueTone`) and its note goes into the details pane as a snippet; the vim cursor through cursorId/selectedIds/renamingId/draft; what each vim command
	// does to tasks and categories is in ./list-commands.ts; folds (`za`) are kept in vim
	// and remembered in a cookie (vim/folds.ts). The task being worked on (`f`) shows
	// above the List tab's list as the Currently line, a vim `header` line without a
	// number. `h` from the list opens today's timetable on the left (the day pane, `l`
	// closes it). `/` searches the list tabs' titles and tags (features/search/; `n` / `N`), one
	// search for all of them. Feature logic lives in src/lib/features/*.
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { page } from '$app/state';
	import { Clock } from '#lib/core/clock.svelte.ts';
	import { notify } from '#lib/core/notify.svelte.ts';
	import { clearUndo, undo } from '#lib/core/undo.svelte.ts';
	import { DAY, MINUTE } from '#lib/core/time.ts';
	import Tabs from '#lib/core/ui/Tabs.svelte';
	import { CategoriesStore } from '#lib/features/categories/categories.store.svelte.ts';
	import type { Command } from '#lib/features/commands/commands.ts';
	import CommandLine from '#lib/features/commands/ui/CommandLine.svelte';
	import { CurrentlyStore } from '#lib/features/currently/currently.store.svelte.ts';
	import CurrentlyRow from '#lib/features/currently/ui/CurrentlyRow.svelte';
	import { eventBlocks, eventsBetween } from '#lib/features/day/blocks.ts';
	import { dateIn, dayGrid, slotAt } from '#lib/features/day/grid.ts';
	import { UPCOMING_DAYS, upcomingEvents } from '#lib/features/day/next.ts';
	import DayPane from '#lib/features/day/ui/DayPane.svelte';
	import UpcomingEvents from '#lib/features/day/ui/UpcomingEvents.svelte';
	import { READ_ONLY_MESSAGE } from '#lib/features/devices/policy.ts';
	import { EventsStore } from '#lib/features/events/events.store.svelte.ts';
	import DeviceBanner from '#lib/features/devices/ui/DeviceBanner.svelte';
	import { EventDetailsStore } from '#lib/features/event-details/event-details.store.svelte.ts';
	import EventDetails from '#lib/features/event-details/ui/EventDetails.svelte';
	import { ImportanceStore } from '#lib/features/importance/importance.store.svelte.ts';
	import ImportanceNote from '#lib/features/importance/ui/ImportanceNote.svelte';
	import { isEditable, jobDetailLines, type JobDetailLine } from '#lib/features/jobs/format.ts';
	import { JobsStore } from '#lib/features/jobs/jobs.store.svelte.ts';
	import JobDetails from '#lib/features/jobs/ui/JobDetails.svelte';
	import JobList from '#lib/features/jobs/ui/JobList.svelte';
	import {
		buildJobView,
		jobLineTexts,
		pastePlan as jobPastePlan,
		registerFrom as jobRegisterFrom,
		registerLines as jobRegisterLines,
		type JobView
	} from '#lib/features/jobs/view.ts';
	import { NOTE_LINES, noteTitle } from '#lib/features/notes/format.ts';
	import { NotesStore } from '#lib/features/notes/notes.store.svelte.ts';
	import NoteEditor from '#lib/features/notes/ui/NoteEditor.svelte';
	import NoteList from '#lib/features/notes/ui/NoteList.svelte';
	import { SearchStore, type SearchList } from '#lib/features/search/search.store.svelte.ts';
	import SearchBar from '#lib/features/search/ui/SearchBar.svelte';
	import { DATE_LAYOUT } from '#lib/features/tasks/by-date.ts';
	import {
		buildView,
		lineTexts,
		LIST_LAYOUT,
		registerFrom,
		registerLines,
		sectionKey,
		type View
	} from '#lib/features/tasks/outline.ts';
	import { detailLines, detailStart, type PropertyKey } from '#lib/features/tasks/properties.ts';
	import { TasksStore } from '#lib/features/tasks/tasks.store.svelte.ts';
	import TaskDetails from '#lib/features/tasks/ui/details/TaskDetails.svelte';
	import TaskList from '#lib/features/tasks/ui/TaskList.svelte';
	import type { DueTone, Task } from '#lib/features/tasks/types.ts';
	import { rememberFolds } from '#lib/features/vim/folds.ts';
	import { elementScreen, windowScreen } from '#lib/features/vim/screen.ts';
	import { VimStore } from '#lib/features/vim/vim.store.svelte.ts';
	import VimKeys from '#lib/features/vim/ui/VimKeys.svelte';
	import { weekScreen } from '#lib/features/week/screen.ts';
	import { weekDays } from '#lib/features/week/week.ts';
	import { WeekStore } from '#lib/features/week/week.store.svelte.ts';
	import WeekView from '#lib/features/week/ui/WeekView.svelte';
	import { CALENDAR_CHANGING, calendarKeys, editEventLine, pickRow, saveDraft } from './calendar-commands';
	import { jobActions, jobPaste } from './job-commands';
	import { addSection, currentlyKeys, listActions, listPaste, renameSection } from './list-commands';
	import Nav from './Nav.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	const tasks = new TasksStore(data.tasks);
	// svelte-ignore state_referenced_locally
	const categories = new CategoriesStore(data.categories);
	// svelte-ignore state_referenced_locally
	const jobs = new JobsStore(data.jobs);
	// svelte-ignore state_referenced_locally
	const notes = new NotesStore(data.notes);
	// svelte-ignore state_referenced_locally
	const currently = new CurrentlyStore(data.currently);
	// The day pane's events, and the Calendar tab's (the week shown). A change saved through
	// one (e.g. undone on the other tab) reloads the other, so neither shows it stale.
	const events: EventsStore = new EventsStore({ onchange: () => void weekEvents.reload().catch(() => {}) });
	const weekEvents: EventsStore = new EventsStore({ onchange: () => void events.reload().catch(() => {}) });
	const week = new WeekStore({ screen: weekScreen(() => document.querySelector<HTMLElement>('[data-week-scroller]')) });
	// Enter on one of the week's events: its details, beside its day.
	const eventDetails = new EventDetailsStore(() => weekEvents.events);
	const importance = new ImportanceStore();
	// A due date is red when it's late or the task should be started now, amber when time is getting short.
	function dueTone(task: Task): DueTone | null {
		const level = importance.for(task.id)?.level;
		return level === 'overdue' || level === 'now' ? 'late' : level === 'soon' ? 'soon' : null;
	}
	const clock = new Clock();

	// A device that isn't trusted can only look: the keys that change something say so
	// instead (the server refuses its changes anyway).
	// svelte-ignore state_referenced_locally
	const readOnly = data.device.trusted ? undefined : () => notify(READ_ONLY_MESSAGE);

	const TABS = [
		{ id: 'list', label: 'List' },
		{ id: 'upcoming', label: 'Upcoming' },
		{ id: 'jobs', label: 'Jobs' },
		{ id: 'notes', label: 'Notes' },
		{ id: 'calendar', label: 'Calendar' }
	] as const;
	type Tab = (typeof TABS)[number]['id'];

	// Jobs and Notes are only in the bar on a trusted device.
	// svelte-ignore state_referenced_locally
	const SHOWN_TABS = TABS.filter((t) => data.device.trusted || (t.id !== 'jobs' && t.id !== 'notes'));

	// The tab is in the URL (?tab=upcoming) so a reload stays on it.
	const asked = page.url.searchParams.get('tab');
	let tab = $state<Tab>(SHOWN_TABS.find((t) => t.id === asked)?.id ?? 'list');
	// The calendar shows no list; the list's layout stays underneath so the cursor keeps its place.
	const layout = $derived(tab === 'upcoming' ? DATE_LAYOUT : LIST_LAYOUT);

	function setTab(next: Tab) {
		if (next === tab) return;
		const onTabs = active.tabsFocused;
		vim.resetModes();
		jobsVim.resetModes();
		notesVim.resetModes();
		week.reset();
		eventDetails.close();
		tab = next;
		// Tasks and jobs have a cursor each: it stays on the tab bar if it was there, or in the list.
		if (onTabs && !active.tabsFocused) active.run('to-tabs');
		else if (!onTabs && active.tabsFocused) active.leaveTabs();
		void goto(next === 'list' ? '/' : `/?tab=${next}`, { shallow: true, replace: true });
	}

	function switchTab(delta: 1 | -1) {
		const index = SHOWN_TABS.findIndex((t) => t.id === tab);
		setTab(SHOWN_TABS[(index + delta + SHOWN_TABS.length) % SHOWN_TABS.length].id);
	}

	// The search (`/`, `n`, `N`), one for every list tab: the last search carries over.
	const search = new SearchStore();

	// Typed after `:` (features/commands/): `:list`, `:notes`, ... open that tab;
	// `:nohlsearch` (`:noh`) stops highlighting the search's matches, as Esc does.
	const COMMANDS: Command[] = [
		...SHOWN_TABS.map((t) => ({ name: t.id, run: () => setTab(t.id) })),
		{ name: 'nohlsearch', aliases: ['noh'], run: () => search.clear() }
	];

	// The list as sections and lines (see outline.ts). `fullView` has everything, laid out
	// as the list; `view` is what is on screen in the current tab's layout, minus what is
	// yanked (`y`, out of view until `p` pastes it) and what is folded.
	const fullView = $derived(buildView(tasks.tasks, categories.categories));
	const context = { tasks, categories, currently, view: () => view, fullView: () => fullView, layout: () => layout };

	// The Currently line: the task being worked on, above the List tab's list while it is
	// there and not done. `l` opens its details like a list line's; its other keys are in
	// ./list-commands.ts.
	const CURRENTLY_LINE = 'currently';
	const currentTask = $derived.by(() => {
		const task = tab === 'list' && currently.taskId ? tasks.get(currently.taskId) : undefined;
		return task && !task.done ? task : null;
	});

	// The deriveds below read `vim` and vim's callbacks read them, hence the annotations.
	// svelte-ignore state_referenced_locally
	const vim: VimStore = new VimStore({
		lines: (): string[] => view.lines.map((l) => l.id),
		// Selecting stays within one section.
		group: (id) => {
			const line = view.lines.find((l) => l.id === id);
			return line ? sectionKey(line) : '';
		},
		actions: listActions(context),
		paste: listPaste(context),
		undo: () => undo(),
		readOnly,
		// `l` on a task or subtask (or the Currently line) opens its details: the title,
		// then each property.
		details: {
			canOpen: (id) => detailOwner(id) !== null,
			lines: (id) => detailLines(detailOwner(id) ?? 'task'),
			start: (id) => detailStart(detailOwner(id) ?? 'task'),
			// dd: empty the property under the cursor (the title can't be emptied).
			clear: (id, line) => {
				const target = lineTask(id);
				if (line !== 'title' && target) tasks.clearProperty(target.taskId, target.subtaskId, line as PropertyKey);
			}
		},
		// za: a title folds its tasks, a task its subtasks. Remembered on this device,
		// without what no longer exists.
		folds: {
			canFold: (id) => view.foldable.has(id),
			parent: (id) => {
				const line = fullView.lines.find((l) => l.id === id);
				return line ? layout.foldParent(line) : null;
			},
			initial: data.folded,
			onchange: (ids) => rememberFolds(ids.filter((id) => fullView.lines.some((l) => l.id === id)))
		},
		switchTab,
		header: {
			lines: () => (currentTask ? [CURRENTLY_LINE] : []),
			run: currentlyKeys(context, readOnly)
		},
		// h: today's timetable, its cursor on the slot it is now.
		leftPane: {
			lines: () => day.slots.map((s) => s.id),
			start: () => slotAt(day, clock.now ?? Date.now())?.id ?? null,
			screen: elementScreen(() => document.querySelector<HTMLElement>('[data-day-scroller]')),
			// dd: the events taking some of those slots' time go (undoable).
			delete: (ids) => {
				const span = slotsSpan(ids);
				const hit = span ? eventsBetween(events.events, span.start, span.end) : [];
				if (hit.length) events.removeMany(hit.map((e) => e.id));
			}
		},
		// `/`, `n`, `N`: through every line, folded away or not.
		search: { lines: () => searchView.lines.map((l) => l.id), ...search.keys(() => taskSearch) },
		// H / L, Ctrl+D / Ctrl+U: the list scrolls with the window.
		screen: windowScreen
	});
	const onCurrently = $derived(!vim.tabsFocused && vim.cursorId === CURRENTLY_LINE);

	// The day pane's day: today where the user is (it moves on at midnight), and its events.
	const today = $derived(dateIn(clock.now ?? Date.now(), clock.tz));
	const day = $derived(dayGrid(today, clock.tz));
	const blocks = $derived(eventBlocks(day, events.events));
	// The events loaded are today's and the next UPCOMING_DAYS', for the ones coming up,
	// and the ones to display however far off (ticked in an event's details): once the
	// clock knows the timezone, again when the day changes, and when the List or Upcoming
	// tab opens (the Calendar tab may have added or changed some).
	const clockStarted = $derived(clock.now !== null);
	const showsDay = $derived(tab === 'list' || tab === 'upcoming');
	$effect(() => {
		if (clockStarted && showsDay) events.load(day.start, day.end + UPCOMING_DAYS * DAY, { displayed: true }).catch(() => {});
	});
	// Listed left of the list while the day pane is closed.
	const upcoming = $derived(clock.now === null ? [] : upcomingEvents(events.events, clock.now));

	/** The time some day-pane slots cover, from the first's start to the last's end (ms). */
	function slotsSpan(ids: readonly string[]): { start: number; end: number } | null {
		const slots = day.slots.filter((s) => ids.includes(s.id));
		return slots.length ? { start: slots[0].start, end: slots[slots.length - 1].end } : null;
	}

	/** `i` in the day pane, then Enter: an event over the slots typed on. */
	async function saveEvent(title: string): Promise<string | null> {
		const span = vim.leftDraft ? slotsSpan(vim.leftDraft) : null;
		if (!span) return null;
		const event = await events.create({ title, start: new Date(span.start).toISOString(), end: new Date(span.end).toISOString() });
		return event?.id ?? null;
	}

	/** The task (and subtask) a line is: a list line's, or the Currently line's task; null for a title. */
	function lineTask(id: string): { taskId: string; subtaskId: string | null } | null {
		if (id === CURRENTLY_LINE) return currentTask ? { taskId: currentTask.id, subtaskId: null } : null;
		const line = view.lines.find((l) => l.id === id);
		return line?.taskId ? { taskId: line.taskId, subtaskId: line.subtaskId } : null;
	}

	/** Whose details a line opens: a task's, a subtask's, or none (a title). */
	function detailOwner(id: string): 'task' | 'subtask' | null {
		const target = lineTask(id);
		return target ? (target.subtaskId ? 'subtask' : 'task') : null;
	}

	// What the details pane shows: the task, and the subtask if it's one of its subtasks.
	const detail = $derived.by(() => {
		const target = vim.openedId ? lineTask(vim.openedId) : null;
		const task = target ? tasks.get(target.taskId) : null;
		return target && task ? { task, subtaskId: target.subtaskId } : null;
	});

	const register = $derived(vim.register ? registerFrom(fullView.lines, vim.register) : null);
	const hiddenIds = $derived(register ? registerLines(fullView.lines, register) : new Set<string>());
	const view: View = $derived(layout.build(tasks.tasks, categories.categories, hiddenIds, vim.foldedIds));
	// On Upcoming, each task's category before its title ("Work: Report").
	const prefix = $derived(layout.titles ? undefined : (task: Task) => categories.name(task.categoryId));
	// What a search goes through: the lines of `view` without folds, and their titles and tags.
	const searchView: View = $derived(layout.build(tasks.tasks, categories.categories, hiddenIds));
	const taskTexts = $derived(lineTexts(searchView, prefix));
	const taskSearch: SearchList = {
		vim,
		texts: (id) => (id === CURRENTLY_LINE ? (currentTask ? [currentTask.title] : []) : (taskTexts.get(id) ?? []))
	};
	// The blue line: where `p` would put the register.
	const markerId = $derived(
		register && !onCurrently ? (layout.pastePlan(view, register, vim.cursorId)?.markerId ?? null) : null
	);
	const selectedIds = $derived(new Set(vim.selectedIds));

	// The Jobs tab: its own lines and cursor, the same keys (see ./job-commands.ts).
	const jobContext = { jobs, view: () => jobView, fullView: () => jobsFull };
	// svelte-ignore state_referenced_locally
	const jobsVim: VimStore = new VimStore({
		lines: (): string[] => jobView.lines.map((l) => l.id),
		actions: jobActions(jobContext),
		paste: jobPaste(jobContext),
		undo: () => undo(),
		readOnly,
		// `l` on a job: its title, your fields, then the posting.
		details: {
			canOpen: (id) => jobView.lines.some((l) => l.id === id && l.kind === 'job'),
			lines: (id) => {
				const job = jobs.get(id);
				return job ? jobDetailLines(job) : ['title'];
			},
			start: () => 'tags',
			clear: (id, line) => jobs.clearField(id, line),
			// The posting's lines only open a link or copy the message.
			editable: (id, line) => {
				const job = jobs.get(id);
				return !job || isEditable(job, line as JobDetailLine);
			}
		},
		// za: a job folds its subtasks (not remembered across reloads).
		folds: {
			canFold: (id) => jobView.foldable.has(id),
			parent: (id) => jobsFull.lines.find((l) => l.id === id && l.kind === 'subtask')?.jobId ?? null
		},
		switchTab,
		search: { lines: () => jobSearchView.lines.map((l) => l.id), ...search.keys(() => jobSearch) },
		screen: windowScreen
	});
	const jobsFull: JobView = $derived(buildJobView(jobs.jobs));
	const jobRegister = $derived(jobsVim.register ? jobRegisterFrom(jobsFull.lines, jobsVim.register) : null);
	const jobHidden = $derived(jobRegister ? jobRegisterLines(jobsFull.lines, jobRegister) : new Set<string>());
	const jobView: JobView = $derived(buildJobView(jobs.jobs, jobHidden, jobsVim.foldedIds));
	const jobSearchView: JobView = $derived(buildJobView(jobs.jobs, jobHidden));
	const jobTexts = $derived(jobLineTexts(jobSearchView));
	const jobSearch: SearchList = { vim: jobsVim, texts: (id) => jobTexts.get(id) ?? [] };
	const jobMarkerId = $derived(jobRegister ? (jobPastePlan(jobView, jobRegister, jobsVim.cursorId)?.markerId ?? null) : null);
	const jobSelected = $derived(new Set(jobsVim.selectedIds));
	const jobDetail = $derived(jobsVim.openedId ? (jobs.get(jobsVim.openedId) ?? null) : null);

	// The Notes tab: a note per line, newest first. `o` / `O` start a new one (a "# Title"
	// draft at the top), `dd` sends notes to the trash, `l` opens the note's editor on the
	// right (`h` closes it).
	// svelte-ignore state_referenced_locally
	const notesVim: VimStore = new VimStore({
		lines: (): string[] => notes.notes.map((n) => n.id),
		actions: { delete: (ids) => notes.removeMany(ids) },
		undo: () => undo(),
		readOnly,
		// The editor: the title, then the content. dd on the content empties it.
		details: {
			canOpen: (id) => !!notes.get(id),
			lines: () => [...NOTE_LINES],
			clear: (id, line) => (line === 'content' ? notes.clearContent(id) : undefined),
			// The content's editor can be gone into to read it; it refuses changes itself.
			editable: (_, line) => line !== 'content'
		},
		switchTab,
		// Only the titles.
		search: { lines: () => notes.notes.map((n) => n.id), ...search.keys(() => noteSearch) },
		screen: windowScreen
	});
	const notesSelected = $derived(new Set(notesVim.selectedIds));
	const noteTexts = $derived(new Map(notes.notes.map((n) => [n.id, [noteTitle(n.body)]])));
	const noteSearch: SearchList = { vim: notesVim, texts: (id) => noteTexts.get(id) ?? [] };
	const noteDetail = $derived(notesVim.openedId ? (notes.get(notesVim.openedId) ?? null) : null);

	// The Calendar tab: a week of timetables, the cursor on one row of one day (`h` / `l`
	// go from day to day, into the next or previous week; see ./calendar-commands.ts).
	// Its events load when the tab opens and when the week changes. With an event's
	// details open (Enter), only the cursor's day is drawn, the details on its right.
	const calendar = { week, events: weekEvents, details: eventDetails, tz: () => clock.tz, undo: () => undo(), readOnly };
	const calendarVim = new VimStore({
		lines: () => [],
		keys: calendarKeys(calendar),
		changing: CALENDAR_CHANGING,
		switchTab,
		undo: () => undo(),
		readOnly
	});
	const calendarDays = $derived(week.first ? weekDays(week.first, clock.tz) : []);
	const shownDays = $derived(eventDetails.event ? calendarDays.filter((d) => d.date === week.cursor?.date) : calendarDays);
	$effect(() => {
		if (tab === 'calendar' && calendarDays.length) {
			weekEvents.load(calendarDays[0].start, calendarDays[calendarDays.length - 1].end).catch(() => {});
		}
	});

	/** The cursor the keys drive: each tab's own; the tasks' on List and Upcoming. */
	const active: VimStore = $derived(
		tab === 'jobs' ? jobsVim : tab === 'notes' ? notesVim : tab === 'calendar' ? calendarVim : vim
	);
	const draft = $derived(vim.draft ? layout.draftSlot(view, vim.draft.anchorId, vim.draft.side) : null);

	// Recompute importance whenever something that affects deadlines changes.
	const deadlineSignature = $derived(
		tasks.tasks
			.map((t) => `${t.id}:${t.done}:${t.properties.dueDate}:${t.properties.dueTime}:${t.properties.estimate}`)
			.join('|')
	);
	$effect(() => {
		void deadlineSignature;
		importance.refresh();
	});

	onMount(() => {
		// Undo steps refer to this page's stores; never keep steps from another visit.
		clearUndo();
		const stopClock = clock.start();
		week.start(Date.now(), clock.tz);
		const timer = setInterval(() => importance.refresh(), 5 * MINUTE);
		// Pick up changes made elsewhere (another device, or Claude) when returning to the tab.
		const onVisible = () => {
			if (document.visibilityState !== 'visible') return;
			tasks.reload().catch(() => {});
			jobs.reload().catch(() => {});
			notes.reload().catch(() => {});
			currently.reload().catch(() => {});
			events.reload().catch(() => {});
			weekEvents.reload().catch(() => {});
			importance.refresh();
		};
		document.addEventListener('visibilitychange', onVisible);
		return () => {
			clearUndo();
			stopClock();
			clearInterval(timer);
			document.removeEventListener('visibilitychange', onVisible);
		};
	});
</script>

<svelte:head><title>Todo</title></svelte:head>

<VimKeys vim={active} />
<SearchBar {search} />
<CommandLine commands={COMMANDS} />

<!-- In place of the layout's header: the tabs, then the nav. It is the top of the list's
     column, so it is as wide as the list and stays above it when a pane opens beside it. -->
{#snippet top()}
	<header class="top">
		<Tabs
			tabs={SHOWN_TABS}
			active={tab}
			onselect={setTab}
			focused={active.tabsFocused}
			hint="gt / gT to switch tabs, or gg (or k from the top line), then h / l"
		/>
		<Nav />
	</header>
	<DeviceBanner device={data.device} />
{/snippet}

{#if tab === 'calendar'}
	<!-- The week, as tall as the window under the tabs (its rows scroll inside it). With an
	     event's details open (Enter), its day on the left and the details on the right. -->
	<div class="calendar">
		{@render top()}
		<div class="week-pane" class:open={eventDetails.event}>
			<div class="week">
				{#if shownDays.length && week.cursor}
					<WeekView
						days={shownDays}
						events={weekEvents.events}
						tz={clock.tz}
						now={clock.now}
						cursor={week.cursor}
						hideCursor={calendarVim.tabsFocused}
						selection={week.selection}
						draft={week.draft}
						savedraft={saveDraft(calendar)}
						ondraftdone={() => week.stopDraft()}
						onpick={(cursor) => {
							pickRow(calendar)(cursor);
							calendarVim.leaveTabs();
						}}
					/>
				{/if}
			</div>
			{#if eventDetails.event}
				<div class="event-pane">
					<EventDetails
						event={eventDetails.event}
						tz={clock.tz}
						cursorId={calendarVim.tabsFocused ? null : eventDetails.cursor}
						editingId={eventDetails.editing}
						onpick={(line) => {
							eventDetails.pick(line);
							calendarVim.leaveTabs();
						}}
						onedit={editEventLine(calendar)}
						onrename={(title) => eventDetails.event && weekEvents.rename(eventDetails.event.id, title)}
						ondone={() => eventDetails.stopEditing()}
					/>
				</div>
			{/if}
		</div>
	</div>
{:else if tab === 'notes'}
	<!-- Markdown notes, as a list of their titles; with one open (`l`), its editor on the right. -->
	<div class="split notes" class:open={noteDetail}>
		<div class="list-pane">
			{@render top()}
			<div class="list-body">
				<NoteList
					notes={notes.notes}
					store={notes}
					cursorId={notesVim.tabsFocused ? null : notesVim.cursorId}
					lineNumber={(id) => notesVim.numbers.get(id)}
					selectedIds={notesSelected}
					draft={!!notesVim.draft}
					highlight={search.highlight}
					onpick={(id) => notesVim.pick(id)}
					ondraftdone={(id) => notesVim.stopDraft(id)}
				>
					{#snippet empty()}
						<p class="empty">No notes yet. Press <kbd>o</kbd> to start one.</p>
					{/snippet}
				</NoteList>
			</div>
		</div>
		{#if noteDetail}
			<div class="detail-pane">
				<!-- One editor per note, so text being typed never lands in another. -->
				{#key noteDetail.id}
					<NoteEditor
						note={noteDetail}
						store={notes}
						readOnly={!!readOnly}
						cursorId={notesVim.detailCursorId}
						editingId={notesVim.detailEditingId}
						onpick={(line) => notesVim.pickDetail(line)}
						onedit={(line) => notesVim.editDetail(line)}
						ondone={() => notesVim.stopEditingDetail()}
						onclose={() => notesVim.closeDetails()}
					/>
				{/key}
			</div>
		{/if}
	</div>
{:else if tab === 'jobs'}
	<!-- Positions to apply to, found by the searcher (docs/job-schema.md) or added here. -->
	<div class="split" class:open={jobDetail}>
		<div class="list-pane">
			{@render top()}
			<div class="list-body">
				<JobList
					jobs={jobView.jobs}
					store={jobs}
					now={clock.now}
					tz={clock.tz}
					{readOnly}
					cursorId={jobsVim.tabsFocused ? null : jobsVim.cursorId}
					lineNumber={(id) => jobsVim.numbers.get(id)}
					selectedIds={jobSelected}
					hiddenIds={jobHidden}
					foldedIds={jobView.folded}
					markerId={jobMarkerId}
					renamingId={jobsVim.renamingId}
					draft={jobsVim.draft}
					onpick={(id) => jobsVim.pick(id)}
					onunfold={(id) => jobsVim.unfold(id)}
					onrenamed={() => jobsVim.stopRenaming()}
					ondraftdone={(id) => jobsVim.stopDraft(id)}
					highlight={search.highlight}
				>
					{#snippet empty()}
						<p class="empty">
							No jobs yet. The searcher adds them (see <kbd>docs/job-schema.md</kbd>), or press <kbd>o</kbd> to add one
							yourself.
						</p>
					{/snippet}
				</JobList>
			</div>
		</div>
		{#if jobDetail}
			<div class="detail-pane">
				<JobDetails
					job={jobDetail}
					store={jobs}
					tz={clock.tz}
					cursorId={jobsVim.detailCursorId}
					editingId={jobsVim.detailEditingId}
					onpick={(line) => jobsVim.pickDetail(line)}
					onedit={(line) => jobsVim.editDetail(line)}
					ondone={() => jobsVim.stopEditingDetail()}
				/>
			</div>
		{/if}
	</div>
{:else}
	<!-- With a task's details open (`l`), the page splits: the list on the left, the details on
	     the right. With the day pane open (`h`), the day is on the left and the list on the right. -->
	<div class="split" class:open={detail} class:day={vim.leftOpen}>
		{#if vim.leftOpen}
			<div class="day-pane">
				<DayPane
					{day}
					now={clock.now}
					{blocks}
					cursorId={vim.leftCursorId}
					selectedIds={vim.leftSelectedIds}
					draftIds={vim.leftDraft}
					savedraft={saveEvent}
					ondraftdone={() => vim.stopLeftDraft()}
					onpick={(id) => vim.pickLeft(id)}
				/>
			</div>
		{/if}
		<div class="list-pane">
			{@render top()}
			<div class="list-body">
				{#if !vim.leftOpen && upcoming.length && clock.now !== null}
					<div class="upcoming">
						<UpcomingEvents events={upcoming} now={clock.now} />
					</div>
				{/if}
				{#if currentTask}
					<!-- Only the task's own line, never its subtasks. -->
					<CurrentlyRow
						lineId={CURRENTLY_LINE}
						title={currentTask.title}
						startedAt={currently.current?.startedAt ?? null}
						estimate={currentTask.properties.estimate}
						now={clock.now}
						cursor={onCurrently}
						highlight={search.highlight}
						onpick={() => vim.pick(CURRENTLY_LINE)}
					/>
				{/if}
				<TaskList
					sections={view.sections}
					store={tasks}
					now={clock.now}
					tz={clock.tz}
					{readOnly}
					cursorId={vim.tabsFocused ? null : vim.cursorId}
					lineNumber={(id) => vim.numbers.get(id)}
					{selectedIds}
					{hiddenIds}
					foldedIds={view.folded}
					{markerId}
					renamingId={vim.renamingId}
					onpick={(id) => vim.pick(id)}
					onunfold={(id) => vim.unfold(id)}
					onrenamed={() => vim.stopRenaming()}
					onrenamesection={renameSection(context)}
					{draft}
					onaddsection={layout.titles ? addSection(context) : undefined}
					ondraftdone={(id) => vim.stopDraft(id)}
					{prefix}
					highlight={search.highlight}
					{dueTone}
				>
					{#snippet empty()}
						<p class="empty">
							Nothing here yet. Press <kbd>o</kbd> to add a task{#if layout.titles}, or type
						<kbd>#Name</kbd> in it for a category{/if}.
						</p>
					{/snippet}
				</TaskList>
			</div>
		</div>
		{#if detail}
			<div class="detail-pane">
				<TaskDetails
					task={detail.task}
					subtaskId={detail.subtaskId}
					store={tasks}
					cursorId={vim.detailCursorId}
					editingId={vim.detailEditingId}
					onpick={(line) => vim.pickDetail(line)}
					onedit={(line) => vim.editDetail(line)}
					ondone={() => vim.stopEditingDetail()}
				>
					{#snippet note(task)}
						<ImportanceNote importance={importance.for(task.id)} />
					{/snippet}
				</TaskDetails>
			</div>
		{/if}
	</div>
{/if}

<style>
	.top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		margin-bottom: 22px;
	}
	.split.open,
	.split.day {
		display: grid;
		grid-template-columns: minmax(0, 720px) minmax(0, 440px);
		justify-content: center;
		gap: 40px;
	}
	/* The day pane as wide as the details, on the other side. */
	.split.day {
		grid-template-columns: minmax(0, 440px) minmax(0, 720px);
	}
	/* The page (header included) widens to fit both. */
	:global(.page:has(.split.open, .split.day)) {
		max-width: 1240px;
	}
	/* A note's editor is twice as wide as a task's details: it gets its 880px first, the
	   list (only titles) what is left, at least 320px (720px at the page's widest). */
	.split.notes.open {
		grid-template-columns: minmax(320px, 1fr) minmax(0, 880px);
	}
	/* No room under the editor (see below): the list has it. */
	:global(.page:has(.split.notes.open)) {
		max-width: 1680px;
		padding-bottom: 0;
	}
	.split.notes.open .list-pane {
		padding-bottom: 96px;
	}
	/* The Calendar tab: the page as wide as with a pane open, and the week down to the
	   bottom of the window (it sticks at the page's top padding, +layout.svelte). */
	:global(.page:has(.calendar)) {
		max-width: 1240px;
		padding-bottom: 0;
	}
	.calendar {
		display: flex;
		flex-direction: column;
		height: calc(100vh - 28px);
	}
	.week-pane {
		flex: 1;
		min-height: 0;
		padding-bottom: 24px;
	}
	.week {
		height: 100%;
	}
	/* An event's details open: its day as wide as the day pane on the List tab, the
	   details in the rest. */
	.week-pane.open {
		display: grid;
		grid-template-columns: minmax(0, 440px) minmax(0, 1fr);
		grid-template-rows: minmax(0, 1fr);
		gap: 40px;
	}
	.event-pane {
		min-height: 0;
		overflow-y: auto;
	}
	/* The events coming up: at the left edge of the screen (nothing around it is
	   positioned, so `left` is from the page's edge), level with the list's first line (it
	   stays where it would be, at the top of .list-body; the margin lines its text up with
	   a task's), as wide as the room left of the list (less its line numbers). Hidden where
	   there is too little room; with the details open, the list is further left. */
	.upcoming {
		position: absolute;
		left: 24px;
		width: calc((100vw - 720px) / 2 - 72px);
		margin-top: calc((var(--line) - 21px) / 2 + 2px);
	}
	.split.open .upcoming {
		width: calc((100vw - 1200px) / 2 - 72px);
	}
	@media (max-width: 1144px) {
		.upcoming {
			display: none;
		}
	}
	@media (max-width: 1624px) {
		.split.open .upcoming {
			display: none;
		}
	}
	/* As tall as the window; the day scrolls inside it (see DayPane). */
	.day-pane {
		position: sticky;
		top: 24px;
		align-self: start;
		height: calc(100vh - 48px);
		padding-right: 28px;
		border-right: 1px solid var(--border);
	}
	.detail-pane {
		position: sticky;
		top: 24px;
		align-self: start;
		max-height: calc(100vh - 48px);
		overflow-y: auto;
		padding-left: 28px;
		border-left: 1px solid var(--border);
	}
	/* A note's editor reaches the bottom of the screen, where its mode bar is (its text
	   scrolls inside it). It sticks at the page's top padding (+layout.svelte), where it
	   starts, so it never moves. */
	.split.notes .detail-pane {
		top: 28px;
		height: calc(100vh - 28px);
		max-height: none;
		overflow: hidden;
	}
	/* No room for both: under the tabs, the details take the screen until h, the day until l. */
	@media (max-width: 900px) {
		.split.open,
		.split.notes.open,
		.split.day {
			grid-template-columns: minmax(0, 1fr);
		}
		.list-pane {
			order: -1;
		}
		.split.open .list-body,
		.split.day .list-body {
			display: none;
		}
		.split.notes.open .list-pane {
			padding-bottom: 0;
		}
		.detail-pane {
			padding-left: 0;
			border-left: 0;
		}
		.day-pane {
			padding-right: 0;
			border-right: 0;
		}
		/* An event's details take the place of its day. */
		.week-pane.open {
			grid-template-columns: minmax(0, 1fr);
		}
		.week-pane.open .week {
			display: none;
		}
	}
	.empty {
		padding: 40px 0;
		text-align: center;
		color: var(--text-3);
	}
	kbd {
		padding: 0 5px;
		border: 1px solid var(--border-strong);
		border-radius: 4px;
		font: inherit;
		font-size: 12px;
		color: var(--text-2);
	}
</style>
