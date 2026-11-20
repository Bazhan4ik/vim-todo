// The MCP (Model Context Protocol) endpoint that Claude connects to.
// Stateless: every HTTP request gets a fresh server, so it works on any host.
// The route (src/routes/mcp/[secret]) calls `handleMcpRequest`.
import { timingSafeEqual } from 'node:crypto';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js';
import { MCP_SECRET } from '$app/env/private';
import { registerPrompts } from './prompts.server';
import { registerTools } from './tools.server';

const INSTRUCTIONS = `This server is the user's personal todo list (tasks, subtasks, categories, deadlines).
When the user writes "/get-me-started <something>" or asks for help beginning a task, call get_me_started with their words.
A task can have a note written by the user (often their plan for how to begin), tags, a deadline and a time estimate.
Only use categories that already exist; the user manages them in the app.
Importance notes are computed from the user's Google Calendar and deadlines.`;

export function isMcpEnabled(): boolean {
	return Boolean(MCP_SECRET);
}

export function isValidMcpSecret(candidate: string): boolean {
	if (!MCP_SECRET) return false;
	const a = Buffer.from(candidate);
	const b = Buffer.from(MCP_SECRET);
	return a.length === b.length && timingSafeEqual(a, b);
}

export function mcpPath(): string | null {
	return MCP_SECRET ? `/mcp/${MCP_SECRET}` : null;
}

export async function handleMcpRequest(request: Request): Promise<Response> {
	const server = new McpServer(
		{ name: 'control-panel-tasks', version: '1.0.0' },
		{ instructions: INSTRUCTIONS }
	);
	registerTools(server);
	registerPrompts(server);

	const transport = new WebStandardStreamableHTTPServerTransport({
		sessionIdGenerator: undefined,
		enableJsonResponse: true
	});
	await server.connect(transport);
	return transport.handleRequest(request);
}
