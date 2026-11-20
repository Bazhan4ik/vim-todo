# Control panel

A personal todo list.

- Tasks with checkable subtasks, categories you manage yourself, and a category filter.
- Drag tasks up and down to reorder. Finished tasks stay in the list in light gray.
- **Importance notes**: the app reads your Google Calendar and each task's deadline and
  time estimate, and tells you when you actually have to start
  ("Due tomorrow. You're free until 12 PM, then booked until it's due. Start now.").
- **Details** (`l` on a task): tags, a note, due date and time, and a time estimate.
  Claude can read and write them; type `/get-me-started journal assignment` in a Claude chat
  and it picks up from your note.
- **Jobs**: positions to apply to, added by a searcher (e.g. a Claude session finding
  internships, see `docs/job-schema.md`). Tick the ones you applied to, add tags, notes, an
  outcome and to-dos; the posting, outreach message and resume tips are one `l` away.
- No login. Devices you haven't marked as trusted can add or remove at most 2 items an hour.

## Quick start

```bash
npm install
npm run dev:memory     # http://localhost:5173, throwaway database, nothing to configure
```

## Setting it up for real

1. [Keys and environment variables](docs/01-keys-and-env.md)
2. [Hosting](docs/02-hosting.md)
3. [Connecting Claude](docs/03-connect-claude.md)

## Working on the code

`CLAUDE.md` is the map: where each feature lives, the conventions, and how to add or remove
a feature. It is written for coding agents and people alike.

```bash
npm run check    # types
npm test         # unit tests
npm run build    # production build
```
