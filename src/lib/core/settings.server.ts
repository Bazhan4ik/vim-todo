// Tiny key/value store (collection `settings`) for app-level state such as
// calendar tokens. One document per key.
import { collection } from './db.server';

interface SettingDoc {
	_id: string;
	value: unknown;
	updatedAt: Date;
}

const settings = () => collection<SettingDoc>('settings');

export async function getSetting<T>(key: string): Promise<T | null> {
	const doc = await (await settings()).findOne({ _id: key });
	return doc ? (doc.value as T) : null;
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
	await (
		await settings()
	).updateOne({ _id: key }, { $set: { value, updatedAt: new Date() } }, { upsert: true });
}

export async function deleteSetting(key: string): Promise<void> {
	await (await settings()).deleteOne({ _id: key });
}
