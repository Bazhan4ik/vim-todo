// Helpers shared by the thin route handlers in src/routes/api.
import { error } from '@sveltejs/kit';
import type { z } from 'zod';

/** Parses and validates a JSON request body, or responds 400. */
export async function readJson<S extends z.ZodType>(request: Request, schema: S): Promise<z.output<S>> {
	let raw: unknown;
	try {
		raw = await request.json();
	} catch {
		error(400, { message: 'Request body must be JSON.', code: 'bad_json' });
	}
	const parsed = schema.safeParse(raw);
	if (!parsed.success) {
		const issue = parsed.error.issues[0];
		const where = issue.path.length ? `${issue.path.join('.')}: ` : '';
		error(400, { message: `${where}${issue.message}`, code: 'invalid' });
	}
	return parsed.data;
}

export function notFound(what = 'Item'): never {
	error(404, { message: `${what} not found.`, code: 'not_found' });
}
