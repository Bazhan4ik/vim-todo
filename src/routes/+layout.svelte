<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import Toasts from '#lib/core/ui/Toasts.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<div class="page">
	<header>
		<a class="brand" href="/">Tasks</a>
		<nav>
			<a href="/" aria-current={page.url.pathname === '/' ? 'page' : undefined}>List</a>
			<a href="/settings" aria-current={page.url.pathname === '/settings' ? 'page' : undefined}>Settings</a>
		</nav>
	</header>
	<main>
		{@render children()}
	</main>
</div>
<Toasts />

<style>
	.page {
		max-width: 760px;
		margin: 0 auto;
		padding: 28px 20px 96px;
	}
	header {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		margin-bottom: 22px;
	}
	.brand {
		font-size: 20px;
		font-weight: 650;
		letter-spacing: -0.01em;
		text-decoration: none;
	}
	nav {
		display: flex;
		gap: 4px;
	}
	nav a {
		padding: 4px 10px;
		border-radius: 6px;
		font-size: 13px;
		color: var(--text-2);
		text-decoration: none;
	}
	nav a:hover {
		background: var(--hover);
		color: var(--text);
	}
	nav a[aria-current='page'] {
		color: var(--text);
		font-weight: 500;
	}
</style>
