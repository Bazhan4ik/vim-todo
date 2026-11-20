import { readJson } from '#lib/core/http.server.ts';
import { reorderCategories } from '#lib/features/categories/categories.repo.server.ts';
import { categoryReorderSchema } from '#lib/features/categories/types.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const { ids } = await readJson(event.request, categoryReorderSchema);
	await guard(event, 'edit');
	await reorderCategories(ids);
	return new Response(null, { status: 204 });
};
