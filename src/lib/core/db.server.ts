// MongoDB connection shared by every feature. Features never create their own client;
// they call `collection()` from their own `*.repo.server.ts`.
import { MongoClient, type Collection, type Db, type Document } from 'mongodb';
import { MONGODB_DB, MONGODB_URI } from '$app/env/private';

type Setup<T extends Document> = (collection: Collection<T>) => Promise<unknown>;

// Kept on globalThis so dev-server hot reloads reuse one connection pool.
const state = globalThis as typeof globalThis & {
	__mongo?: { client: Promise<MongoClient>; setups: Map<string, Promise<unknown>> };
};

function connection() {
	if (!state.__mongo) {
		if (!MONGODB_URI) throw new Error('MONGODB_URI is not set. See docs/01-keys-and-env.md.');
		const client = new MongoClient(MONGODB_URI, { ignoreUndefined: true }).connect();
		// A failed first connection (database unreachable) must not stick: retry on the next request.
		client.catch(() => (state.__mongo = undefined));
		state.__mongo = { client, setups: new Map() };
	}
	return state.__mongo;
}

export async function getDb(): Promise<Db> {
	return (await connection().client).db(MONGODB_DB);
}

/**
 * Returns a typed collection. `setup` (index creation, seeding) runs once per process.
 */
export async function collection<T extends Document>(
	name: string,
	setup?: Setup<T>
): Promise<Collection<T>> {
	const col = (await getDb()).collection<T>(name);
	if (setup) {
		const { setups } = connection();
		if (!setups.has(name)) {
			setups.set(
				name,
				setup(col).catch((err) => {
					setups.delete(name);
					throw err;
				})
			);
		}
		await setups.get(name);
	}
	return col;
}
