# Control panel: personal todo app

Single-user todo list with Google Calendar based "importance" notes and a Claude connector.
SvelteKit 3 + Svelte 5 (runes) + MongoDB. Deployed on Vercel (`adapter-vercel`, picked in
`vite.config.ts` when `VERCEL` is set, as it is during Vercel builds) or as a Node server
(`adapter-node`, everywhere else). Server code must not rely on in-memory state lasting.

## Commands

```bash
npm run dev:memory   # dev server on a throwaway in-memory MongoDB (no setup needed)
npm run dev          # dev server using .env
npm run check        # type-check (svelte-check). Run after every change.
npm test             # unit tests (vitest) for the pure logic
npm run build        # production build into ./build ; npm start runs it
```

## Where things are

Every feature is one folder under `src/lib/features/`. Routes in `src/routes/` are thin:
parse the request, call `guard()`, call the feature, return JSON. To change a feature,
open its folder; to remove one, delete the folder and the few lines that reference it
(listed under "Wiring" below).

| Feature | Folder | What is in it |
| --- | --- | --- |
| Tasks, subtasks, ordering, trash | `features/tasks/` | `types.ts` (shapes + zod validation), `tasks.repo.server.ts` (all DB access), `tasks.store.svelte.ts` (browser state, optimistic updates), `search.ts` (fuzzy lookup), `due.ts` (due dates: stored as `properties.dueDate` "YYYY-MM-DD" + `dueTime` "HH:mm" in the user's timezone; typing formats; the instant via `dueInstant`), `outline.ts` (pure: the list as sections + lines, and what every command does to them; `Layout` = how a tab lays tasks out), `by-date.ts` (pure: the Upcoming tab's layout, sorted by due date), `properties.ts` (the registry of task properties, e.g. the note), `ui/` (`ui/details/` = the details pane) |
| Categories | `features/categories/` | repo, store, `ui/CategoryManager.svelte` (settings), `ui/CategoryFilter.svelte` (not shown anywhere for now). In the list, each category is a section title (rendered by the tasks UI, which only sees `{ id, name }`) |
| Importance notes | `features/importance/` | `engine.ts` (pure algorithm), `config.ts` (waking hours, thresholds), `importance.server.ts` (feeds tasks + calendar into the engine), store, `ui/ImportanceNote.svelte` |
| Google Calendar | `features/calendar/` | `google.server.ts` (raw OAuth + API calls), `calendar.server.ts` (token storage, cache, `getBusyEvents`), `ui/CalendarSettings.svelte` |
| Claude connector (MCP) | `features/claude/` | `mcp.server.ts` (endpoint), `tools.server.ts`, `prompts.server.ts`, `brief.server.ts` (the "get me started" instructions), `context.server.ts` (shared lookups/formatting), `link.ts`, `ui/` |
| Vim-style keyboard navigation | `features/vim/` | `keymap.ts` (keys and sequences like `>>` → command; add shortcuts here), `cursor.ts` (pure cursor movement and ranges), `vim.store.svelte.ts` (where the cursor is: the list, the details pane or the tab bar; select mode, register, folds, renaming, draft), `folds.ts` (folds remembered per device in a cookie), `screen.ts` (where lines are on screen, by their `data-line`: keeping the cursor in view, Ctrl+D / Ctrl+U, `zz`), `ui/VimKeys.svelte` (window key listener) |
| Job positions (the Jobs tab) | `features/jobs/` | `types.ts` (the job shape, `readJob`: reads searcher documents leniently, `sortJobs`, zod for what the app writes), `jobs.repo.server.ts` (only writes your fields, see docs/job-schema.md), `jobs.store.svelte.ts` (browser state, optimistic, undo), `view.ts` (pure: jobs as lines + subtasks, and what each vim command does to them), `format.ts` (pure: pay, deadline, the details pane's lines), `ui/` (`JobList`, `JobRow`, `JobDetails`; they reuse the task list's `DraftRow`, `RenameInput`, tag chips and detail editors) |
| Notes (the Notes tab) | `features/notes/` | `types.ts` (a note is one Markdown `body`; zod; `sortNotes`: newest first), `format.ts` (pure: a note as its title, the first line, and its content, the rest: `splitNote`, `withTitle`, `withContent`; the editor's `NOTE_LINES`), `notes.repo.server.ts` (collection `notes`; deleted notes go to a trash, purged after 30 days), `notes.store.svelte.ts` (`create`, `rename`, `setContent`, `removeMany` undoable; `saveContent` saves while typing), `ui/NoteList.svelte` (one line per note: its title), `ui/NoteEditor.svelte` (the title, then the content, down to the bottom of the screen, where the editor's mode bar is; the pane is twice as wide as a task's details), `ui/MarkdownEditor.svelte` (the content's editor: CodeMirror 6 with vim keys from `@replit/codemirror-vim`; Esc in normal mode and `k` on its first line leave it, `:q` / `:w` are defined here; knows nothing about notes), `ui/live-preview.ts` (Obsidian-style: the Markdown shown formatted, its signs hidden except on the cursor's lines; task boxes tick) |
| The task being worked on (Currently) | `features/currently/` | `types.ts` (`{ taskId, startedAt }`), `currently.server.ts` (kept as one setting), `currently.store.svelte.ts` (browser state; `start` / `stop` undoable, `replace` plain), `format.ts` (pure: "started 32 min ago", "finish in 18 min"), `ui/CurrentlyRow.svelte` (the line above the list) |
| The day pane (today's timetable) | `features/day/` | `grid.ts` (pure: a day in the user's timezone as `SLOT_MINUTES` slots of real time, right on daylight-saving days; `slotAt`, `minutesIn`), `blocks.ts` (pure: events as blocks on that grid, overlapping ones side by side; `eventsBetween`), `next.ts` (pure: the events coming up, "in 25 min"), `ui/UpcomingEvents.svelte`, `ui/DayPane.svelte` (hour lines, events, the cursor or selection, the current-time line, a new event's title: `ui/EventDraft.svelte`). Knows events only as `{ id, title, start, end }` |
| The week (the Calendar tab) | `features/week/` | `week.ts` (pure: seven days from `WEEK_STARTS_ON` as `ROWS` of `ROW_MINUTES` by the wall clock, the same for every day, so they line up on daylight-saving days; `weekDays`, `moveCursor`, `weekBlocks`: day/blocks.ts's blocks placed by the wall clock; `rangeInstants`: the time some rows cover), `screen.ts` (the rows' size, `ROW_PX`; which are in view, keeping the cursor in view, centring: measured from `[data-week-scroller]`), `week.store.svelte.ts` (the cursor: a date and a row, the week shown is the cursor's, `first`; select mode, which stays in the cursor's day; the rows `i` and `dd` apply to, `range`; the new event's rows, `draft`), `ui/WeekView.svelte` (the days given, the week's seven or one: their names, today's underlined, then the rows, scrolling inside it; drawn like `DayPane`, with its `EventDraft` for a new event's title). Uses only day/'s pure `grid.ts` and `blocks.ts` and `EventDraft`; knows nothing about keys |
| An event's details (Enter on the Calendar tab) | `features/event-details/` | `format.ts` (pure: the pane's lines, `EVENT_LINES`: the title, the Display box, then the date, time and length, each a label and a value, `eventFacts`; add a line there), `event-details.store.svelte.ts` (the event open, which closes by itself if it goes away, the line the cursor is on and the one being edited), `ui/EventDetails.svelte` (drawn like a task's details; the title typed over with the tasks' `RenameInput`) |
| Events (shown in the day pane) | `features/events/` | `types.ts` (an event is two instants, `start` / `end`, unlike a due date, a title and `display`: listed with the events coming up however far off; zod), `events.repo.server.ts` (collection `events`), `events.store.svelte.ts` (the events of the span loaded: `load(from, to, { displayed })`, which adds every displayed one after `from`; `create`, `rename`, `setDisplay` and `removeMany` undoable; `onchange` after any change saved; deleted events go to a trash, purged after 30 days) |
| Commands (`:` as in vim) | `features/commands/` | `commands.ts` (pure: a command is `{ name, run }`; `suggest`: the shortest name what is typed starts with, shown faint after it; `findCommand`: the one named exactly), `ui/CommandLine.svelte` (`:` opens it at the top of the screen, a modal `<dialog>` over the page blurred and darkened; Tab takes the suggestion, Enter runs the command typed or toasts "Not a command", Esc / a click outside / Backspace on nothing close it). Knows nothing of tabs: the page gives it the commands (`aliases`: other names, never suggested, e.g. `:noh`) |
| Search (`/` as in vim) | `features/search/` | `search.ts` (pure: `nextMatch`: the next line with a match after a start, going round past the end, with a count; `matchCount`: "2/5"), `search.store.svelte.ts` (one for the page, so a search carries over to the other tabs: what is typed after `/`, the last search, whether its matches are highlighted, `highlight`; `keys(list)` is a list's `VimOptions.search`; a list is its `VimStore` and `texts`, what each line says), `ui/SearchBar.svelte` (the input, bottom left, no backdrop; "2/5", "No match"). Matching and marking are in core (`match.ts`, `ui/Highlight.svelte`) as the lists draw them. Only titles and tags are searched, never a note: what each line says is `lineTexts` (tasks/outline.ts), `jobLineTexts` (jobs/view.ts) and a note's title |
| Light / dark theme | `features/theme/` | `theme.ts` (the `theme` cookie, per device; `applyTheme`), `ui/ThemeSettings.svelte` (settings). `hooks.server.ts` writes it into `app.html`'s `%theme%` (`<html data-theme>`), so there is no flash; the colors are the tokens in `app.css` |
| Trusted devices (everyone else can only view) | `features/devices/` | `policy.ts` (the read-only message, /trust attempts), `trust.server.ts` (cookie: an HMAC of `TRUST_KEY`), `guard.server.ts` (`guard(event)`: 403 unless trusted), `ui/` |

Shared infrastructure is in `src/lib/core/`: `db.server.ts` (the one Mongo connection,
`collection(name, setup)`), `settings.server.ts` (key/value store), `http.server.ts`
(`readJson`, `notFound`), `api.ts` (browser fetch wrapper), `time.ts` (timezone-safe date
helpers, pure), `notify.svelte.ts` + `ui/Toasts.svelte`, `ui/Tabs.svelte` (a tab bar), `confirm.svelte.ts` + `ui/ConfirmDialog.svelte`
(`await confirm({...})` → boolean; both rendered once in the root layout), `undo.svelte.ts`
(the last 10 reversible steps: `remember(label, reverse)`, `notifyUndoable`, `undo()`),
`clock.svelte.ts` (ticks as each minute begins), `ui/LineNumber.svelte` (a number in a list's left gutter),
`match.ts` (finding a search's text in a line's: plain text, case only matters with a capital
letter, vim's 'smartcase'; pure) + `ui/Highlight.svelte` (text with what a search found marked,
`--search` in app.css).

Design tokens and the shared classes (`.field`, `.button`, `.check`, `.label`, `.muted`) are
in `src/app.css`. Environment variables are declared in `src/env.ts`.

### Wiring (the only places features meet)

- **Tabs** (`gt` / `gT`, click, or `gg` / `k` from the first line onto the tab bar, then
  `h` / `l`, `j` back down; the tab is in the URL as `?tab=`): List, Upcoming
  (the tasks not done, sorted by due date; a task ticked there leaves it), Jobs, Notes and
  Calendar (a week of timetables, `features/week/`). Both task lists are the same `TaskList`
  and commands; only the `Layout` differs (`LIST_LAYOUT` in outline.ts, `DATE_LAYOUT` in
  by-date.ts): how lines are built, where `o` and `p` put tasks, what folds under what,
  and whether categories are titles or a prefix before the title ("Work: Report"). On
  Upcoming a task's place is its due date: `o` copies the category and due date of the
  task it opens next to, and `p` gives pasted tasks the due date of the task they go
  under. Calendar has a `VimStore` with no lines (`calendarVim`) for its tab bar, and a
  cursor of its own, a row of a day (`WeekStore`): `VimOptions.keys` sends it every key but
  `gt` / `gT`, mapped in `src/routes/calendar-commands.ts` (`j` / `k` a row, `h` / `l` a day,
  into the next or previous week past either end; `H` / `M` / `L`, `zz` as in the lists; `v`
  selects rows of one day, only `j` / `k` moving then, Esc stops; `i` types a new event's title
  over them or the cursor's row (`WeekStore.range`), Enter saves it, `saveDraft`; `dd` sends
  the events taking some of that time to the trash; `u`; `k` on the top row and `gg` go to
  the tab bar; Enter: the details of the event on the cursor's row, `features/event-details/`,
  with only that day drawn on the left, as wide as the day pane (`shownDays`), and the
  details on its right; there `j` / `k`, `gg` / `G` move over its lines, `i` or Enter (or a
  click) edit one, `editEventLine`: the title is typed over, Enter saves it, Esc cancels; the
  Display box ticks or unticks; `h` or Esc close them, and a click on a row shows the event
  there or closes them, `pickRow`). Enter only opens the details, so its VimStore gets
  `changing: CALENDAR_CHANGING` (`i`, `dd`) for `readOnly`; `editEventLine` refuses itself.
  It loads its own `EventsStore` (`weekEvents`: the week shown, when the tab opens and when
  the week changes); the day pane's loads again when List or Upcoming opens, so events
  added on the Calendar show there, and a change saved through either store reloads the
  other (`onchange`), e.g. one undone on the other tab. Jobs is its own list
  (`JobList`) with its own `VimStore` (`jobsVim`, commands in `src/routes/job-commands.ts`);
  `active` is the one the keys drive, and `setTab` keeps the cursor on the tab bar (or in
  the list) when it switches between them. Notes is a third list (`NoteList`, `notesVim`,
  set up in +page.svelte): the moves, `o` / `O` (a new note, titled, at the top), `dd`, and
  `l` / `h`: the note's editor on the right, as a task's details pane (its `details` lines are
  the title and the content; `j` from the title, `i` or a click go into the content's editor
  in vim's normal mode, `k` on its first line comes back to the title, `:q` closes the editor,
  `:w` saves; `dd` on the content line empties it). The tab bar
  is the list page's top row, with the nav icons (`src/routes/Nav.svelte`) on the right;
  it is the top of the list's column (the `top` snippet in `.list-pane`), so it is as wide
  as the list and moves with it when a pane opens beside it. Other pages get those icons
  from the layout's header.
- **Commands** (`:`, then a name and Enter): `+page.svelte`'s `COMMANDS`, given to
  `CommandLine`. One per tab shown (`:list`, `:upcoming`, `:jobs`, `:notes`, `:calendar`;
  not Jobs and Notes on a device that can only view), each `setTab`, and `:nohlsearch`
  (`:noh`), which stops highlighting a search's matches. A new command is a new entry there. `:` is not in the keymap: `CommandLine` listens for it itself (with
  `isShortcutEvent`, so not while typing, e.g. in a note's editor, whose `:` is its own).
- **Search** (`/`, then Enter; `n` / `N`, with a count): on List, Upcoming, Jobs and Notes, not
  Calendar (its VimStore has no `search`). `/`, `n`, `N` are in the keymap; `VimStore` hands them
  to its `search` option (`SearchOptions`: the lines a search goes through, folded away or
  not, and `open` / `next` / `clear`) from the list or the tab bar (from the top), not in the
  details or the day pane, and gives the search what it needs of the cursor: `searchLines`
  (the header lines first; in select mode only the section's, which the cursor can't leave),
  `searchStart`, `beginSearch` / `previewSearch` / `endSearch` / `stopSearch`, `goTo`. While it
  is typed, every match is highlighted and the cursor shows the first after it (a folded
  one: the fold's line, the folds stay shut), the page scrolled from where it was each time,
  as in vim; Esc (or Backspace on nothing) goes back, the page as it was; a click elsewhere
  leaves the cursor; Enter goes there (opening folds; nothing typed: the last search again)
  and the matches stay highlighted until Esc in the list (after the selection and the
  register) or `:noh`; `n` / `N` highlight them again. Each list gets `highlight` and marks it
  in titles, the Upcoming prefix, a job's company, tags (`Inline` editors get it too) and
  the Currently line. The page gives each VimStore its `search` (`search.keys`) and the
  lines' texts.
- `src/routes/+page.svelte`: creates the stores, builds the list with `layout.build(tasks,
  categories, hiddenIds, foldedIds)` (the list: tasks without a category first, then one per
  category, each a title line + its tasks) and passes it to `TaskList`, with importance
  notes as a snippet (`note`) and the vim state as props (`cursorId`, `selectedIds`,
  `hiddenIds`, `foldedIds`, `markerId`, `renamingId`, `draft`, plus callbacks). There is no add box:
  `o` / `O` open a draft row; "#Name" there creates a category that takes the tasks below
  it in that section.
- **Currently** (`f` on a task, or a subtask's task; `f` on it again stops): the task being
  worked on shows above the List tab's list as one line, "CURRENTLY:" + its title (never
  its subtasks), no box, then how long ago it was started and, with a time estimate, how
  long is left ("finish in 18 min", then "over by 5 min"); the task stays in the list too.
  Only while it exists and is not done. It is a `header` line of the tasks' `VimStore`:
  the cursor gets there with `k` from the first line (`j` from the tab bar), it has no
  number (line 1 is the list's first), `l` / `h` open / close the task's details (the
  page's `lineTask` maps it to its task), and its other keys go to `currentlyKeys` in
  `list-commands.ts`: Enter ticks the task and takes it off the line, `dd` only takes it
  off (each one undo step).
- **Sections** (`}` / `{`): the cursor jumps to the next / previous category title, skipping
  the tasks: `VimStore` goes to the first line of the next / previous run of lines with the
  same `group` (the tasks without a category are one too). From a task, `{` goes to the
  previous category, not its own. In select mode they stop at the section's last / first
  line. On Upcoming everything is one group, so they only go to the bottom / top.
- **Long jumps**: `G` goes to the last line (also from the tab bar). `H` / `M` / `L` go to the
  highest / middle / lowest line wholly in the window (also from the tab bar) and don't scroll, even
  into the margin (`screenEdge` in cursor.ts). Ctrl+D / Ctrl+U (`<C-d>` /
  `<C-u>` in the keymap; Ctrl keys reach the keymap, Cmd and Alt ones don't) move the cursor
  to the line about half a window down / up and scroll the window as far, so the cursor
  keeps its place on screen. In select mode all of them stay in the section.
- **Counts and line numbers**: digits before a key are a count (`addToCount` in keymap.ts,
  read in `VimKeys`, passed as `VimStore.run(command, count)`): `5j` / `5k` move that many
  lines (`k` stops at the first line; only `k` on it reaches the tab bar), `12G` / `12gg`
  go to line 12, also in the details pane. Every list line (title, task, subtask, job) has
  a faint number in the gutter left of the list (`core/ui/LineNumber.svelte`): lines away
  from the cursor, the cursor's own line its position (`lineNumbers` in cursor.ts, as
  `VimStore.numbers`). The lists take a `lineNumber` prop and are `position: relative`
  for it; to remove the numbers, drop that prop and the `<LineNumber>`s.
- **The cursor stays on screen**: whenever it moves, `VimKeys` calls `VimStore.reveal()`, which
  scrolls its line into view with `SCROLL_MARGIN_PX` (keymap.ts) to spare, or to the top for
  the tab bar; `zz` centers it. Scrolling with the mouse is left alone. The list lines don't
  scroll themselves (the draft row and the details pane still do). All of it measures the
  lines' `data-line` elements, a task's own line ending at its first subtask (`windowScreen`
  in screen.ts, passed as the `screen` option).
- **Folds** (`za` toggles, `zo` opens, `zc` folds; `zc` on a folded line folds the one it is
  under): a title folds its tasks, a task its subtasks. `VimStore` keeps the
  folded ids (`folds` option: what can fold, what each line is under); `buildView` leaves
  what is under a fold out of `lines` but keeps it in `sections`, so commands on a folded
  line (`dd`, `y`, `x`, ...) still take everything in it. Moving the cursor to a folded-away
  line (after `p`, `>>`, a new task) opens the folds over it. `+page.server.ts` reads the
  `folds` cookie so the page renders folded.
- **Undo** (`u`, and every toast's Undo button; this is why `dd` deletes without asking): every command records how to reverse
  itself. A store method that is a user command (e.g. `TasksStore.create`, `rename`,
  `setDone`, `nest`, `unnest`, `removeMany`) records its own; commands spanning several
  stores record theirs in `list-commands.ts`. Reverses only use plain methods that record
  nothing. The list page clears the steps when it opens and closes. A new command must
  record its reverse too.
- **Day pane** (`h` from any list line, `l` back; not from the tab bar, where `h` switches
  tabs): today's timetable on the left of the List and Upcoming tabs, the list moving right
  (`.split.day`), the same for every task. It is the `leftPane` of the tasks' `VimStore`
  (lines = the slots of `dayGrid(today, tz)`, opening centred on the slot it is now; it
  scrolls itself, `elementScreen` in vim/screen.ts). In it: `j` / `k` (with a count),
  `gg` / `G` (with a count: that slot), `H` / `M` / `L`, `zz`, `v` (select slots, Esc
  stops), `i` (a new event over the selection or the cursor's slot: type its title, Enter
  saves it, `saveEvent` in +page.svelte), `dd` (the events taking some of that time go to
  the trash), `u`. The page loads today's events and the next `UPCOMING_DAYS`' (next.ts),
  and every displayed one after them (`display`, ticked in an event's details), when the
  clock starts and when the day changes. Clicking a list line closes it. While it is
  closed, the next `UPCOMING_SHOWN` events, and every displayed one however far off, are
  listed small at the left edge of the screen, level with the list's first line
  ("Standup: in 25 min"; `.upcoming`, only where there is room).
- **Details pane** (`l` on a task or subtask, `h` back): `+page.svelte` splits into the list and
  `TaskDetails` (title, then each property). `VimStore`'s `details` option says which
  lines can open, what lines the pane has (`detailLines`) and what `dd` does there
  (`clear`: empty that property); while it is open, only `j`/`k`/`gg`/`G`/`i`/Enter/`dd`/`h`/`u`
  act, in the pane (`za` waits too).
- `src/routes/list-commands.ts`: what the vim commands do. `VimStore` only knows line ids;
  its `actions` (`indent`, `outdent`, `delete`, `toggle` = Enter), `paste` and `group` (selection stays in
  one section) come from here and use the pure plans in `outline.ts` plus the tasks and
  categories stores. Actions receive the lines they apply to (the selection in select
  mode, else the cursor line); a new task-changing shortcut is a new action here. Yanked
  lines (`y`) are only hidden until `p` moves them; unpasted they come back after
  `REGISTER_TIMEOUT_MS` (15 s). The tasks UI does not import other features.
- `src/routes/settings/+page.svelte` + `+page.server.ts`: one section per feature.
- `src/lib/features/claude/context.server.ts`: reads tasks, categories and importance.
- `src/lib/features/importance/importance.server.ts`: reads calendar busy times.
- `src/hooks.server.ts`: sets `locals.device` from the trust cookie, and `<html data-theme>` from the theme cookie.

### HTTP surface

| Route | Purpose |
| --- | --- |
| `GET/POST /api/tasks`, `PATCH/DELETE /api/tasks/[id]`, `POST /api/tasks/[id]/restore`, `POST /api/tasks/reorder`, `POST /api/tasks/nest`, `POST /api/tasks/unnest`, `POST /api/tasks/delete` (bulk), `POST /api/tasks/restore` (bulk), `POST /api/tasks/discard` (remove for good: undo of creating) | tasks (nest = tasks become subtasks of another; unnest = the reverse) |
| `GET/POST /api/categories` (POST takes `after` + `taskIds` to insert and split a section), `PATCH/DELETE /api/categories/[id]` (`?tasks=delete` also trashes its tasks), `POST /api/categories/reorder`, `POST /api/categories/restore` (Undo) | categories |
| `GET/POST /api/currently` (`{ current: { taskId, startedAt } }`, null = none) | the task being worked on |
| `GET /api/events?from=&to=` (ISO; the events overlapping that span; `&displayed=1`: and every displayed one after `from`), `POST /api/events` (`{ title, start, end }`), `PATCH /api/events/[id]` (`{ title?, display? }`), `POST /api/events/delete` (to the trash), `POST /api/events/restore` (Undo), `DELETE /api/events/[id]` (for good: undo of creating) | events |
| `GET /api/importance?tz=` | importance report for all open tasks |
| `GET /api/calendar/connect`, `GET /api/calendar/callback`, `POST /api/calendar/disconnect` | Google OAuth |
| `GET/POST /api/jobs` (POST: a job of your own), `GET/PATCH /api/jobs/[id]` (GET adds the posting's full text), `POST /api/jobs/delete`, `POST /api/jobs/restore`, `POST /api/jobs/discard` (only jobs you added), `POST /api/jobs/reorder` | jobs |
| `GET/POST /api/notes` (`{ body }`), `PATCH /api/notes/[id]` (`{ body }`), `POST /api/notes/delete` (to the trash), `POST /api/notes/restore` (Undo), `DELETE /api/notes/[id]` (for good: undo of creating) | notes |
| `POST /mcp/[secret]` | Claude connector |
| `/`, `/settings`, `/trust` | pages |

## Conventions

- **SvelteKit 3, not 2.** There is no `svelte.config.js` (config is in `vite.config.ts`) and
  no `$lib`. Import shared code as `#lib/...` **with the file extension**
  (`#lib/core/time.ts`, `#lib/core/notify.svelte.ts`); relative imports need no extension.
  Env vars come from `$app/env/private` and must be declared in `src/env.ts`.
  `Handle` is imported from `@sveltejs/kit/hooks`.
- **Server-only code** is named `*.server.ts`. Only `*.repo.server.ts` files touch MongoDB.
- **Client state** is a class with `$state` fields in `*.store.svelte.ts`, created in the
  page and passed down as a prop.
- **Ids** are string UUIDs (`_id` in Mongo, `id` everywhere else). Dates are `Date` in
  Mongo and ISO strings outside the repo.
- **Every mutating route calls `guard(event)` first** (before reading the body). Only
  trusted devices may write; a new write endpoint without it lets anyone change data.
  The list page is read-only on other devices too: both `VimStore`s get `readOnly` (the
  keys in `CHANGING_COMMANDS`, editing and clearing details lines refuse with a toast;
  `details.editable` says which details lines change nothing, e.g. a job's links) and the
  lists get it for their boxes. A new key that changes something goes in `CHANGING_COMMANDS`
  (on the Calendar tab, in `CALENDAR_CHANGING`).
- **Time**: never use `Date#getHours()` and friends on the server; use `core/time.ts` with an
  explicit timezone. Anything that renders "today/tomorrow" does so client-side from `Clock`.
- **Due dates are calendar values, not instants**: `properties.dueDate` ("2026-11-20") and
  `properties.dueTime` ("18:00" or null) are wall-clock in the user's timezone. Work out
  the instant with `dueInstant(date, time, tz)` (no time = 23:59) where one is needed.
- Keep pure logic (engine, search, time) free of imports from DB or network so it stays
  unit-testable; put tests next to the file as `*.test.ts`.
- UI: light and dark themes (soft dark: charcoal, off-white text), no gradients, no icon library, Inter. Reuse the classes in `app.css`, and use only its color tokens (never literal
  colors), so both themes work; a new token needs a value in both `:root` and `:root[data-theme='dark']`.

## Adding a feature

1. Create `src/lib/features/<name>/` with `types.ts`, a `*.repo.server.ts` if it stores
   data, a `*.store.svelte.ts` if the browser needs state, and `ui/` components.
2. Add routes under `src/routes/api/<name>/` that validate with zod (`readJson`) and `guard`.
3. Surface it: a snippet or component in `src/routes/+page.svelte`, and/or a section in
   `src/routes/settings/+page.svelte`.
4. If Claude should see it, add a tool in `features/claude/tools.server.ts`.
5. New env vars go in `src/env.ts`, `.env.example` and `docs/01-keys-and-env.md`.

## Adding a task property

Task properties (shown in the details pane) live in `task.properties` and
`subtask.properties`, and are declared once in `features/tasks/properties.ts`
(`PROPERTIES`): label, `kind`, `for` (`['task']`, or `['task', 'subtask']`), zod schema,
empty value, placeholder, `describe` (plain text, e.g. for Claude), and optionally
`inList` (also shown at the end of the task's or subtask's line, e.g. the tags), `start` (the details pane opens
there), `text` (typed in a fixed format: parse/format/hint, as the due date, time and
estimate),
`alsoSet` (other properties that change along, saved and undone together) and
`hiddenFromClaude`. Validation, storage (`$set properties.<key>`), the API, undo, the details pane,
`>>`/`<<` (what both kinds have moves along) and Claude's view of a task all follow from
that entry. A property of a new `kind` (date, ...) also needs an `Editor` (and, for
`inList`, an `Inline`) in `tasks/ui/details/editors.ts`. No database migration: anything
without the property reads as its empty value. Claude can only *set* a property that
`create_task` / `update_task` take (`claude/tools.server.ts`: note, tags, due, estimate);
add a parameter there for a new one.

## Docs for the owner

`docs/01-keys-and-env.md`, `docs/02-hosting.md`, `docs/03-connect-claude.md`. Keep them in
sync when env vars, routes, limits or connector tools change.

`docs/job-schema.md` is the contract for the `jobs` collection: an outside searcher (e.g. a
Claude session finding internships) adds positions, and the Jobs tab (`features/jobs/`)
shows them like tasks. The app must read what it describes and only write the fields it
marks as yours; change the file first if the shape changes. On the Jobs tab: Enter ticks
"applied", `l` shows your tags, note and outcome (editable) and the posting (read-only;
Enter opens a link line, copies the outreach message), `o` adds a job of your own, `>>`
only nests jobs you added (a found posting stays a job), `dd` sets `deletedAt` (the
document stays), folds are not remembered across reloads. The list loads without each
posting's `description`; the details fetch it (`GET /api/jobs/[id]`).
