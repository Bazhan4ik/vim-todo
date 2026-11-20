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

/**
 * Adds a category: last, or right after category `after` when given (null = first).
 * Inserting renumbers the categories so the order stays 0, 1, 2, ...
 */
export async function createCategory(name: string, after?: string | null): Promise<Category> {
	const col = await categories();
	const doc: CategoryDoc = { _id: crypto.randomUUID(), name, order: 0 };
	if (after === undefined) {
		const [last] = await col.find().sort({ order: -1 }).limit(1).toArray();
		doc.order = last ? last.order + 1 : 0;
		await col.insertOne(doc);
		return toCategory(doc);
	}
	const ids = (await col.find().sort({ order: 1 }).toArray()).map((d) => d._id);
	const index = after === null ? 0 : ids.indexOf(after) + 1;
	ids.splice(index, 0, doc._id);
	doc.order = index;
	await col.insertOne(doc);
	await reorderCategories(ids);
	return toCategory(doc);
}

/** Sets the order of categories to the order of `ids`; unknown ids are ignored. */
export async function reorderCategories(ids: string[]): Promise<void> {
	if (ids.length === 0) return;
	await (await categories()).bulkWrite(
		ids.map((id, order) => ({ updateOne: { filter: { _id: id }, update: { $set: { order } } } }))
	);
}

/** Re-inserts a deleted category with its old id (Undo). Returns null if the id is taken. */
export async function restoreCategory(category: Category): Promise<Category | null> {
	const col = await categories();
	if (await col.findOne({ _id: category.id })) return null;
	await col.insertOne({ _id: category.id, name: category.name, order: category.order });
	return category;
}

export async function renameCategory(id: string, name: string): Promise<Category | null> {
	const doc = await (
		await categories()
	).findOneAndUpdate({ _id: id }, { $set: { name } }, { returnDocument: 'after' });
	return doc ? toCategory(doc) : null;
}

/** Removes a category; returns it as it was, or null if there was none. */
export async function deleteCategory(id: string): Promise<Category | null> {
	const doc = await (await categories()).findOneAndDelete({ _id: id });
	return doc ? toCategory(doc) : null;
}
