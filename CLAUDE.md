# Control panel: personal todo app

Single-user todo list with Google Calendar based "importance" notes and a Claude connector.
SvelteKit 3 + Svelte 5 (runes) + MongoDB, deployed as a Node server (`adapter-node`).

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
| Tasks, subtasks, ordering, trash | `features/tasks/` | `types.ts` (shapes + zod validation), `tasks.repo.server.ts` (all DB access), `tasks.store.svelte.ts` (browser state, optimistic updates), `search.ts` (fuzzy lookup), `due.ts`, `outline.ts` (tasks + subtasks as navigable lines, nesting rules), `ui/` |
| Categories + filter | `features/categories/` | repo, store, `ui/CategoryFilter.svelte`, `ui/CategoryManager.svelte` |
| Importance notes | `features/importance/` | `engine.ts` (pure algorithm), `config.ts` (waking hours, thresholds), `importance.server.ts` (feeds tasks + calendar into the engine), store, `ui/ImportanceNote.svelte` |
| Google Calendar | `features/calendar/` | `google.server.ts` (raw OAuth + API calls), `calendar.server.ts` (token storage, cache, `getBusyEvents`), `ui/CalendarSettings.svelte` |
| Claude connector (MCP) | `features/claude/` | `mcp.server.ts` (endpoint), `tools.server.ts`, `prompts.server.ts`, `brief.server.ts` (the "get me started" instructions), `context.server.ts` (shared lookups/formatting), `link.ts`, `ui/` |
| Vim-style keyboard navigation | `features/vim/` | `keymap.ts` (keys and sequences like `>>` → command; add shortcuts here), `cursor.ts` (pure cursor movement and ranges), `vim.store.svelte.ts` (cursor, select mode, renaming, draft), `ui/VimKeys.svelte` (window key listener), `ui/VimStatus.svelte` (select-mode badge) |
| Trusted devices + write limits | `features/devices/` | `policy.ts` (the limits), `trust.server.ts` (cookie), `guard.server.ts` (`guard(event, action, count)`), `ui/` |

Shared infrastructure is in `src/lib/core/`: `db.server.ts` (the one Mongo connection,
`collection(name, setup)`), `settings.server.ts` (key/value store), `http.server.ts`
(`readJson`, `notFound`), `api.ts` (browser fetch wrapper), `time.ts` (timezone-safe date
helpers, pure), `notify.svelte.ts` + `ui/Toasts.svelte`, `clock.svelte.ts`.

Design tokens and the shared classes (`.field`, `.button`, `.check`, `.label`, `.muted`) are
in `src/app.css`. Environment variables are declared in `src/env.ts`.

### Wiring (the only places features meet)

- `src/routes/+page.svelte`: creates the stores and passes importance notes into the task
  list as a snippet (`note`), and the vim cursor as props
  (`cursorId`, `renamingId`, `onpick`, `onrenamed`, `draft`, `draftDefaults`,
  `ondraftdone`). `VimStore` gets the line ids from `taskLines()` and an `actions` map
  (`indent` → `TasksStore.nest`, `outdent` → `unnest`). Actions receive the lines they
  apply to (the selection in select mode, else the cursor line); a new task-changing
  shortcut is a new action there. There is no add box: new tasks are created from the draft row that `o` /
  `O` opens. The tasks UI does not import other features.
- `src/routes/settings/+page.svelte` + `+page.server.ts`: one section per feature.
- `src/lib/features/claude/context.server.ts`: reads tasks, categories and importance.
- `src/lib/features/importance/importance.server.ts`: reads calendar busy times.
- `src/hooks.server.ts`: sets `locals.device` from the trust cookie.

### HTTP surface

| Route | Purpose |
| --- | --- |
| `GET/POST /api/tasks`, `PATCH/DELETE /api/tasks/[id]`, `POST /api/tasks/[id]/restore`, `POST /api/tasks/reorder`, `POST /api/tasks/nest`, `POST /api/tasks/unnest` | tasks (nest = tasks become subtasks of another; unnest = the reverse) |
| `GET/POST /api/categories`, `PATCH/DELETE /api/categories/[id]` | categories |
| `GET /api/importance?tz=` | importance report for all open tasks |
| `GET /api/calendar/connect`, `GET /api/calendar/callback`, `POST /api/calendar/disconnect` | Google OAuth |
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
- **Every mutating route calls `guard(event, 'create' | 'delete' | 'edit' | 'admin')`.**
  A new write endpoint without it bypasses the untrusted-device limits.
- **Time**: never use `Date#getHours()` and friends on the server; use `core/time.ts` with an
  explicit timezone. Anything that renders "today/tomorrow" does so client-side from `Clock`.
- Keep pure logic (engine, search, time) free of imports from DB or network so it stays
  unit-testable; put tests next to the file as `*.test.ts`.
- UI: light theme, no gradients, no icon library, Inter. Reuse the classes in `app.css`.

## Adding a feature

1. Create `src/lib/features/<name>/` with `types.ts`, a `*.repo.server.ts` if it stores
   data, a `*.store.svelte.ts` if the browser needs state, and `ui/` components.
2. Add routes under `src/routes/api/<name>/` that validate with zod (`readJson`) and `guard`.
3. Surface it: a snippet or component in `src/routes/+page.svelte`, and/or a section in
   `src/routes/settings/+page.svelte`.
4. If Claude should see it, add a tool in `features/claude/tools.server.ts`.
5. New env vars go in `src/env.ts`, `.env.example` and `docs/01-keys-and-env.md`.

## Docs for the owner

`docs/01-keys-and-env.md`, `docs/02-hosting.md`, `docs/03-connect-claude.md`. Keep them in
sync when env vars, routes, limits or connector tools change.
