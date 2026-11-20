<script lang="ts">
	import '../app.css';
	import { page } from '$app/state';
	import ConfirmDialog from '#lib/core/ui/ConfirmDialog.svelte';
	import Toasts from '#lib/core/ui/Toasts.svelte';
	import Nav from './Nav.svelte';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();
</script>

<div class="page">
	<!-- The list page has its own top row: its tabs, then the nav. -->
	{#if page.url.pathname !== '/'}
		<header><Nav /></header>
	{/if}
	<main>
		{@render children()}
	</main>
</div>
<Toasts />
<ConfirmDialog />

<style>
	.page {
		max-width: 760px;
		margin: 0 auto;
		padding: 28px 20px 96px;
	}
	header {
		display: flex;
		justify-content: flex-end;
		margin-bottom: 22px;
	}
</style>
