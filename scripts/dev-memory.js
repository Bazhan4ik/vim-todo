// `npm run dev:memory` — run the app against a throwaway in-memory MongoDB.
// Handy for trying things out without a database. Data is lost when you stop it.
// (The first run downloads a MongoDB binary, which can take a minute.)
import { spawn } from 'node:child_process';
import { MongoMemoryServer } from 'mongodb-memory-server';

const mongo = await MongoMemoryServer.create();
console.log(`In-memory MongoDB running at ${mongo.getUri()}`);

const vite = spawn('npx', ['vite', 'dev', ...process.argv.slice(2)], {
	stdio: 'inherit',
	env: {
		...process.env,
		MONGODB_URI: mongo.getUri(),
		// Fixed development-only values so every feature can be tried locally.
		TRUST_KEY: process.env.TRUST_KEY ?? 'dev-trust-key',
		MCP_SECRET: process.env.MCP_SECRET ?? 'dev-mcp-secret'
	}
});

const stop = async () => {
	vite.kill();
	await mongo.stop();
	process.exit(0);
};
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
vite.on('exit', stop);
