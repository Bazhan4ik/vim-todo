// The "get me started" brief: what Claude receives when the user types
// "/get-me-started <task>". Edit GUIDANCE to change how Claude helps.
import {
	describeNow,
	describeTask,
	loadContext,
	resolveTask,
	summarizeTask,
	type ClaudeContext
} from './context.server';

const GUIDANCE = `How to help (the user asked to "get started" on this task):
1. Treat the "First steps" note as the user's own plan. Take its first concrete step and do the groundwork right now: research it (use web search if you have it), summarise what you found with sources, and where a choice is needed offer 2-3 specific options with a recommendation.
2. If there are unchecked subtasks, begin with the first unchecked one. If the note is empty and there are no subtasks, propose a short first step yourself.
3. Keep it practical and brief. Finish with one small action the user can do in the next 10-15 minutes.
4. Mention the deadline only if the importance line says time is tight.
5. If the work naturally breaks into steps and the task has no subtasks yet, offer to save them with add_subtasks. When the user says something is finished, offer to tick it off (set_subtask_done / update_task).`;

export async function buildGetStartedBrief(reference: string, ctx?: ClaudeContext): Promise<string> {
	const context = ctx ?? (await loadContext());
	const resolved = resolveTask(context, reference);

	if (!resolved.task) {
		if (resolved.candidates.length === 0) {
			const open = context.tasks.filter((t) => !t.done).slice(0, 15);
			return [
				`No task matches "${reference}".`,
				open.length ? 'Open tasks:' : 'The todo list has no open tasks.',
				...open.map((t) => summarizeTask(t, context)),
				'Ask the user which task they meant.'
			].join('\n');
		}
		return [
			`Several tasks match "${reference}". Ask the user which one they mean, then call get_me_started again with its id:`,
			...resolved.candidates.map((t) => summarizeTask(t, context))
		].join('\n');
	}

	return [
		`Current time for the user: ${describeNow(context)}`,
		'',
		'TASK',
		describeTask(resolved.task, context),
		'',
		GUIDANCE
	].join('\n');
}
