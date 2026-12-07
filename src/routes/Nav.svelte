<script lang="ts">
	// The icons at the top right: the list and settings. In the layout's header, except on
	// the list page, which puts them in its own top row next to its tabs.
	import { page } from '$app/state';
</script>

<nav>
	<a href="/" aria-label="List" title="List" aria-current={page.url.pathname === '/' ? 'page' : undefined}>
		<svg viewBox="0 0 20 20" aria-hidden="true">
			<circle cx="4" cy="5.5" r="1.1" /><path d="M7.5 5.5h9" />
			<circle cx="4" cy="10" r="1.1" /><path d="M7.5 10h9" />
			<circle cx="4" cy="14.5" r="1.1" /><path d="M7.5 14.5h9" />
		</svg>
	</a>
	<a
		href="/settings"
		aria-label="Settings"
		title="Settings"
		aria-current={page.url.pathname === '/settings' ? 'page' : undefined}
	>
		<svg viewBox="0 0 20 20" aria-hidden="true">
			<circle cx="10" cy="10" r="5" />
			<circle cx="10" cy="10" r="1.9" />
			<path class="teeth" d="M15.4 10.0L17.6 10.0M13.8 13.8L15.4 15.4M10.0 15.4L10.0 17.6M6.2 13.8L4.6 15.4M4.6 10.0L2.4 10.0M6.2 6.2L4.6 4.6M10.0 4.6L10.0 2.4M13.8 6.2L15.4 4.6" />
		</svg>
	</a>
</nav>

<style>
	nav {
		display: flex;
		gap: 4px;
	}
	a {
		display: grid;
		place-items: center;
		width: var(--line);
		height: var(--line);
		border-radius: var(--line-radius);
		color: var(--text-3);
	}
	svg {
		width: 16px;
		height: 16px;
		fill: none;
		stroke: currentColor;
		stroke-width: 1.6;
		stroke-linecap: round;
	}
	.teeth {
		stroke-width: 2.6;
		stroke-linecap: butt;
	}
	svg circle[r='1.1'] {
		fill: currentColor;
		stroke: none;
	}
	a:hover {
		background: var(--hover);
		color: var(--text);
	}
	a[aria-current='page'] {
		color: var(--text);
	}
</style>
