---
name: get-me-started
description: Help the user begin a task from their personal todo list. Use when the user types "/get-me-started <words>" or asks to get started on, begin, or take the first step of one of their tasks. Requires the Tasks connector (tools get_me_started, list_tasks, add_subtasks, set_subtask_done).
---

# Get me started

The user keeps a todo list in their own app, reachable through the Tasks connector.
Each task can have a "First steps" note: the user's own short plan for how to begin.
Your job is to turn that note into momentum.

## Steps

1. Call `get_me_started` with the user's words as `task` (everything after the command).
   - If it reports several matches, ask which one and call it again with the chosen id.
   - If it reports no match, show the open tasks it returned and ask.
2. Read the result: title, first-steps note, subtasks, deadline, importance note.
3. Do the groundwork for the **first concrete step** yourself, now:
   - If the step is research ("find a definition of culture"), research it. Use web search
     when available, give two or three good findings and name the sources.
   - If the step is a choice ("pick one point to discuss"), offer two or three specific
     options and recommend one.
   - If the step is writing, draft an outline or an opening the user can react to.
   - Start from the first unchecked subtask when there are subtasks.
   - If there is no note and no subtasks, propose a sensible first step.
4. End with one small action the user can do in the next 10 to 15 minutes.

## Style

- Brief and practical. The user wants to start, not to read.
- Do the first step rather than describing how to do it.
- Mention the deadline only when the importance note says time is tight.

## Follow-through

- If the work breaks naturally into steps and the task has no subtasks, offer to save them
  with `add_subtasks`.
- When the user says something is finished, offer to tick it off with `set_subtask_done`
  or `update_task` (`done: true`).
