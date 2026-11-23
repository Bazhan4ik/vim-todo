<script lang="ts">
	import { invalidateAll } from '$app/navigation';
	import { api } from '#lib/core/api.ts';
	import { notifyError } from '#lib/core/notify.svelte.ts';
	import type { CalendarStatus } from '../types';

	let {
		status,
		message,
		readOnly = false
	}: {
		status: CalendarStatus;
		message: string | null;
		/** On a device that can only view: no Connect / Disconnect. */
		readOnly?: boolean;
	} = $props();

	async function disconnect() {
		try {
			await api.post('/api/calendar/disconnect');
			await invalidateAll();
		} catch (err) {
			notifyError(err);
		}
	}
</script>

{#if message}
	<p class="problem">{message}</p>
{/if}

{#if !status.configured}
	<p class="muted">
		Not set up yet. Add <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> to the
		environment (see <code>docs/01-keys-and-env.md</code>), then restart the app.
	</p>
{:else if status.connected}
	<p>
		Connected{status.account ? ` as ${status.account}` : ''}. Importance notes take your events
		into account.
	</p>
	{#if status.error}
		<p class="problem">Last sync failed: {status.error} Try disconnecting and connecting again.</p>
	{/if}
	{#if !readOnly}<button type="button" class="button" onclick={disconnect}>Disconnect</button>{/if}
{:else}
	<p class="muted">
		Connect your calendar (read-only) so the app can tell how much free time you have before each
		deadline.
	</p>
	{#if !readOnly}<a class="button primary" href="/api/calendar/connect">Connect Google Calendar</a>{/if}
{/if}

<style>
	p {
		margin-bottom: 10px;
	}
	.problem {
		color: var(--danger);
	}
	code {
		font-size: 12.5px;
	}
</style>
