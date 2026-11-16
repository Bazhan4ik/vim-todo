// Deep link that opens a new Claude chat with the get-me-started command typed in.
export const GET_STARTED_COMMAND = '/get-me-started';

export function claudeChatUrl(taskTitle: string): string {
	return `https://claude.ai/new?q=${encodeURIComponent(`${GET_STARTED_COMMAND} ${taskTitle}`)}`;
}
