import nodeAdapter from '@sveltejs/adapter-node';
import vercelAdapter from '@sveltejs/adapter-vercel';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		sveltekit({
			compilerOptions: {
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},
			// Vercel sets VERCEL=1 while it builds; everywhere else the app is a Node server (`node build`).
			adapter: process.env.VERCEL ? vercelAdapter() : nodeAdapter()
		})
	],
	test: {
		include: ['src/**/*.test.ts']
	}
});
