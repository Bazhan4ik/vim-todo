// All MongoDB access for categories (collection `categories`).
import { collection } from '#lib/core/db.server.ts';
import { getSetting, setSetting } from '#lib/core/settings.server.ts';
import { DEFAULT_CATEGORIES, type Category } from './types';

interface CategoryDoc {
	_id: string;
	name: string;
	order: number;
}

const SEEDED_KEY = 'categories.seeded';

const categories = () =>
	collection<CategoryDoc>('categories', async (col) => {
		if (await getSetting<boolean>(SEEDED_KEY)) return;
		if ((await col.countDocuments()) === 0) {
			await col.insertMany(
				DEFAULT_CATEGORIES.map((name, order) => ({ _id: crypto.randomUUID(), name, order }))
			);
		}
		await setSetting(SEEDED_KEY, true);
	});

const toCategory = (doc: CategoryDoc): Category => ({ id: doc._id, name: doc.name, order: doc.order });

export async function listCategories(): Promise<Category[]> {
	const docs = await (await categories()).find().sort({ order: 1 }).toArray();
	return docs.map(toCategory);
}

export async function createCategory(name: string): Promise<Category> {
	const col = await categories();
	const [last] = await col.find().sort({ order: -1 }).limit(1).toArray();
	const doc: CategoryDoc = { _id: crypto.randomUUID(), name, order: last ? last.order + 1 : 0 };
	await col.insertOne(doc);
	return toCategory(doc);
}

export async function renameCategory(id: string, name: string): Promise<Category | null> {
	const doc = await (
		await categories()
	).findOneAndUpdate({ _id: id }, { $set: { name } }, { returnDocument: 'after' });
	return doc ? toCategory(doc) : null;
}

export async function deleteCategory(id: string): Promise<boolean> {
	return (await (await categories()).deleteOne({ _id: id })).deletedCount === 1;
}
