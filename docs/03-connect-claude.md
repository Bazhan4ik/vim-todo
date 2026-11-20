# 3. Connecting Claude

The app exposes your tasks to Claude through a **connector** (an MCP server) at:

```
https://your-domain/mcp/<MCP_SECRET>
```

Once connected, Claude can find a task, read its note, tags, subtasks, deadline, time
estimate and importance note, and help you begin. It can also add and update tasks for you,
including the note, tags and estimate you see in the details pane.

## Set it up (once)

1. Make sure the app is deployed over HTTPS and `MCP_SECRET` is set
   ([01-keys-and-env.md](01-keys-and-env.md)). Claude connects from Anthropic's servers, so
   `localhost` will not work.
2. On a trusted device open the app's **Settings → Claude** and copy the connector URL.
3. In Claude (claude.ai or the desktop app): **Settings → Connectors → Add custom connector**.
   - Name: `Tasks` (anything)
   - URL: the connector URL you copied
   - Leave the OAuth fields empty. The secret in the URL is the credential.
4. Save. The connector should list tools such as `get_me_started` and `list_tasks`.
   The first time Claude uses a tool it asks for permission; choose "always allow" for the
   read tools if you like.

Custom connectors depend on your Claude plan and the menu names shift occasionally. If you
don't see the option, search Claude's help for "custom connector".

## Use it

In any chat, type:

```
/get-me-started journal assignment
```

Claude looks up the task that best matches "journal assignment", reads your note and
subtasks, does the groundwork for the first step (with web search if it is turned on in
that chat), and ends with one small thing you can do right now. If several tasks match, it
asks which one.

Other things that work in plain language:

- "What should I work on today?" (uses the importance notes)
- "Add a task to email Professor Lee, school, due Friday 5pm, about 30 minutes, tag it Quick"
- "Break my resume task into subtasks and save them"
- "I finished finding sources, tick it off"

The web app has no **Get me started in Claude** button (it lived in the old task editor,
which was removed); type `/get-me-started <task>` in Claude instead.

`/get-me-started` is ordinary text that the connector tells Claude how to interpret, so it
works wherever the connector is enabled, including the mobile app. The connector also
publishes a real prompt with the same name; clients that list connector prompts show it in
their "+" / attach menu.

## Optional: the skill

`claude-skill/get-me-started/` contains the same behaviour written as a Claude Skill. It is
not required, but it makes the command more reliable and lets you tune how Claude helps
(tone, how much research, and so on) by editing one markdown file.

1. Zip the `get-me-started` folder (the zip must contain the folder itself).
2. In Claude: **Settings → Capabilities → Skills → Upload skill**.

## What Claude can and cannot do

| Tool | What it does |
| --- | --- |
| `get_me_started` | Finds a task and returns everything needed to help you begin |
| `list_tasks` | Lists tasks, optionally by category or search words |
| `get_task` | Full details of one task |
| `create_task` | Adds a task (title, note, tags, category, due, estimate, subtasks) at the top of its category |
| `update_task` | Changes the title, note, tags, category, due date or estimate, or marks it done |
| `add_subtasks` | Appends subtasks |
| `set_subtask_done` | Ticks or unticks one subtask |

There is deliberately **no delete tool**: nothing Claude does through the connector can
remove a task. Claude also can't create categories: it only files tasks under the ones you
already have (or none).

## Changing the behaviour

All of this lives in `src/lib/features/claude/`:

- `brief.server.ts`: the instructions Claude receives for "get me started" (edit `GUIDANCE`).
- `tools.server.ts`: the tools; add a new one with another `server.registerTool(...)`.
- `mcp.server.ts`: the endpoint and the server-level instructions.

## If something doesn't work

- **Claude says it can't reach the connector**: open the connector URL in a browser. A
  `405` response means the app is reachable and the secret is right (the endpoint only
  accepts POST). `404` means the secret is wrong or `MCP_SECRET` isn't set.
- **Deadlines are off by some hours**: set `APP_TIMEZONE`.
- **The connector URL leaked**: change `MCP_SECRET`, restart, and re-add the connector.
