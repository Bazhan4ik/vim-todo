// MCP prompts: reusable commands that show up in Claude's "+" menu for this connector.
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { buildGetStartedBrief } from './brief.server';

export function registerPrompts(server: McpServer) {
	server.registerPrompt(
		'get-me-started',
		{
			title: 'Get me started',
			description: 'Pick a task from the todo list and get help taking the first step.',
			argsSchema: { task: z.string().describe('A few words from the task title.') }
		},
		async ({ task }) => ({
			messages: [
				{
					role: 'user',
					content: {
						type: 'text',
						text: `Get me started on my task "${task}".\n\n${await buildGetStartedBrief(task)}`
					}
				}
			]
		})
	);
}
