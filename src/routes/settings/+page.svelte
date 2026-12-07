<script lang="ts">
	// Settings: one section per feature. Each section is that feature's own component.
	import CalendarSettings from '#lib/features/calendar/ui/CalendarSettings.svelte';
	import { CategoriesStore } from '#lib/features/categories/categories.store.svelte.ts';
	import CategoryManager from '#lib/features/categories/ui/CategoryManager.svelte';
	import ClaudeSettings from '#lib/features/claude/ui/ClaudeSettings.svelte';
	import DeviceSettings from '#lib/features/devices/ui/DeviceSettings.svelte';
	import Trash from '#lib/features/tasks/ui/Trash.svelte';
	import ThemeSettings from '#lib/features/theme/ui/ThemeSettings.svelte';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// svelte-ignore state_referenced_locally
	const categories = new CategoriesStore(data.categories);
</script>

<svelte:head><title>Settings · Tasks</title></svelte:head>

<section>
	<h2>Appearance</h2>
	<ThemeSettings initial={data.theme} />
</section>

<section>
	<h2>Categories</h2>
	<CategoryManager store={categories} readOnly={!data.device.trusted} />
</section>

<section>
	<h2>Google Calendar</h2>
	<CalendarSettings status={data.calendar} message={data.calendarMessage} readOnly={!data.device.trusted} />
</section>

<section>
	<h2>Claude</h2>
	<ClaudeSettings enabled={data.claude.enabled} connectorUrl={data.claude.connectorUrl} />
</section>

<section>
	<h2>This device</h2>
	<DeviceSettings device={data.device} configured={data.trustConfigured} />
</section>

{#if data.device.trusted}
	<section>
		<h2>Recently deleted</h2>
		<Trash initial={data.trash} retentionDays={data.trashRetentionDays} />
	</section>
{/if}

<style>
	section {
		margin-bottom: 16px;
		padding: 18px 20px 20px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	h2 {
		margin-bottom: 12px;
		font-size: 14px;
		font-weight: 600;
	}
</style>
