// Claude connector endpoint. The secret path segment is the only credential.
import { error } from '@sveltejs/kit';
import { handleMcpRequest, isValidMcpSecret } from '#lib/features/claude/mcp.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async ({ params, request }) => {
	if (!isValidMcpSecret(params.secret)) error(404, { message: 'Not found' });
	return handleMcpRequest(request);
};

// Stateless server: there is no event stream to open and no session to close.
const notAllowed: RequestHandler = async ({ params }) => {
	if (!isValidMcpSecret(params.secret)) error(404, { message: 'Not found' });
	return new Response(null, { status: 405, headers: { allow: 'POST' } });
};
export const GET = notAllowed;
export const DELETE = notAllowed;
