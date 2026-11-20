import { error, json } from '@sveltejs/kit';
import { readJson } from '#lib/core/http.server.ts';
import { restoreCategory } from '#lib/features/categories/categories.repo.server.ts';
import { categoryRestoreSchema } from '#lib/features/categories/types.ts';
import { guard } from '#lib/features/devices/guard.server.ts';
import type { RequestHandler } from './$types';

export const POST: RequestHandler = async (event) => {
	const category = await readJson(event.request, categoryRestoreSchema);
	await guard(event, 'create');
	const restored = await restoreCategory(category);
	if (!restored) error(409, { message: 'That category already exists.', code: 'exists' });
	return json(restored, { status: 201 });
};
