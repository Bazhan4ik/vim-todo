<script lang="ts">
	// "Recently deleted" list on the settings page.
	import { api } from '#lib/core/api.ts';
	import { notifyError } from '#lib/core/notify.svelte.ts';
	import type { Task } from '../types';

	let { initial, retentionDays }: { initial: Task[]; retentionDays: number } = $props();

	// svelte-ignore state_referenced_locally
	let deleted = $state(initial);

	async function restore(id: string) {
		try {
			await api.post(`/api/tasks/${id}/restore`);
			deleted = deleted.filter((t) => t.id !== id);
		} catch (err) {
			notifyError(err);
		}
	}
</script>

{#if deleted.length === 0}
	<p class="muted">Nothing deleted recently. Deleted tasks are kept for {retentionDays} days.</p>
{:else}
	<p class="muted">Deleted tasks are kept for {retentionDays} days.</p>
	<ul>
		{#each deleted as task (task.id)}
			<li>
				<span>{task.title}</span>
				<button type="button" class="button" onclick={() => restore(task.id)}>Restore</button>
			</li>
		{/each}
	</ul>
{/if}

<style>
	ul {
		list-style: none;
		margin: 10px 0 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: 12px;
		padding: 6px 0;
		border-top: 1px solid var(--border);
	}
	span {
		min-width: 0;
		overflow-wrap: anywhere;
	}
</style>
