// Every environment variable the app reads is declared here.
// Import them from '$app/env/private' (server-only). See docs/01-keys-and-env.md.
import { defineEnvVars } from '@sveltejs/kit/env';

const optional = (value: string | undefined) => value?.trim() || undefined;

export const variables = defineEnvVars({
	MONGODB_URI: {
		// Optional here so the app can be built without it; db.server.ts insists on it at runtime.
		description: 'MongoDB connection string. Required to run the app.',
		schema: optional
	},
	MONGODB_DB: {
		description: 'Database name.',
		schema: (value) => value?.trim() || 'control_panel'
	},
	APP_TIMEZONE: {
		description:
			'IANA timezone used when no browser is involved (Claude connector), e.g. America/Toronto.',
		schema: (value) => value?.trim() || 'UTC'
	},
	TRUST_KEY: {
		description: 'Secret entered once per device at /trust; only those devices can make changes.',
		schema: optional
	},
	MCP_SECRET: {
		description: 'Secret path segment of the Claude connector URL: /mcp/<MCP_SECRET>.',
		schema: optional
	},
	GOOGLE_CLIENT_ID: {
		description: 'Google OAuth client id (Calendar read-only).',
		schema: optional
	},
	GOOGLE_CLIENT_SECRET: {
		description: 'Google OAuth client secret.',
		schema: optional
	}
});
