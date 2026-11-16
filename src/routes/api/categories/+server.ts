import { json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { createCategory, listCategories } from '#lib/features/categories/categories.repo.server.ts';
import { categoryInputSchema } from '#lib/features/categories/types.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async () => json(await listCategories());

export const POST: RequestHandler = async (event) => {
	const { name } = await readJson(event.request, categoryInputSchema);
	await guard(event, 'create');
	return json(await createCategory(name), { status: 201 });
};
