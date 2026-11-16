<script lang="ts">
	import { UNTRUSTED_LIMITS } from '../policy';
	import type { DeviceIdentity } from '../types';

	let { device, configured }: { device: DeviceIdentity; configured: boolean } = $props();
</script>

{#if device.trusted}
	<p>This device is trusted: no limits apply.</p>
	<form method="POST" action="/trust?/forget">
		<button class="button">Forget this device</button>
	</form>
{:else}
	<p>
		This device isn't recognized. It can read everything, but only add
		{UNTRUSTED_LIMITS.create.max} and remove {UNTRUSTED_LIMITS.delete.max} items per hour, and can't
		change calendar or connector settings.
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
