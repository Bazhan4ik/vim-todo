<script lang="ts">
	import type { DeviceIdentity } from '../types';

	let { device, configured }: { device: DeviceIdentity; configured: boolean } = $props();
</script>

{#if device.trusted}
	<p>This device is trusted: it can make changes.</p>
	<form method="POST" action="/trust?/forget">
		<button class="button">Forget this device</button>
	</form>
{:else}
	<p>
		This device isn't trusted, so it can only view: it can't change tasks, categories, jobs or the
		calendar connection, and doesn't see the trash or the Claude connector URL.
	</p>
	{#if configured}
		<a class="button primary" href="/trust">Trust this device</a>
	{:else}
		<p class="muted">
			Set <code>TRUST_KEY</code> in the environment to be able to trust devices (see
			<code>docs/01-keys-and-env.md</code>).
		</p>
	{/if}
{/if}

<style>
	p {
		margin-bottom: 10px;
	}
	code {
		font-size: 12.5px;
	}
</style>
