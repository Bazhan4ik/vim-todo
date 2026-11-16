<script lang="ts">
	import { notify } from '#lib/core/notify.svelte.ts';
	import { GET_STARTED_COMMAND } from '../link';

	let {
		enabled,
		connectorUrl
	}: {
		enabled: boolean;
		/** Full connector URL; only provided to trusted devices. */
		connectorUrl: string | null;
	} = $props();

	async function copy() {
		if (!connectorUrl) return;
		await navigator.clipboard.writeText(connectorUrl);
		notify('Connector URL copied.');
	}
</script>

{#if !enabled}
	<p class="muted">
		Not set up yet. Add <code>MCP_SECRET</code> to the environment (see
		<code>docs/03-connect-claude.md</code>), then restart the app.
	</p>
{:else}
	<p>
		Claude reaches your tasks through a private connector. Add it once in Claude under
		<em>Settings → Connectors → Add custom connector</em>, then type
		<code>{GET_STARTED_COMMAND} journal assignment</code> in any chat.
	</p>
	{#if connectorUrl}
		<div class="url">
			<input class="field" readonly value={connectorUrl} aria-label="Connector URL" onfocus={(e) => e.currentTarget.select()} />
			<button type="button" class="button" onclick={copy}>Copy</button>
		</div>
		<p class="muted hint">Treat this URL like a password: anyone who has it can read and edit your tasks.</p>
	{:else}
		<p class="muted">The connector URL is only shown on trusted devices.</p>
	{/if}
{/if}

<style>
	p {
		margin-bottom: 10px;
	}
	.url {
		display: flex;
		gap: 8px;
	}
	.url .field {
		font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
		font-size: 12.5px;
	}
	.hint {
		margin-top: 8px;
		font-size: 12.5px;
	}
	code {
		font-size: 12.5px;
	}
</style>
