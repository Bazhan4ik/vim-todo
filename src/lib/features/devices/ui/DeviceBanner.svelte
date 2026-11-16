<script lang="ts">
	import { UNTRUSTED_LIMITS } from '../policy';
	import type { DeviceIdentity } from '../types';

	let { device }: { device: DeviceIdentity } = $props();
</script>

{#if !device.trusted}
	<p class="banner">
		This device isn't recognized, so it can add {UNTRUSTED_LIMITS.create.max} and remove
		{UNTRUSTED_LIMITS.delete.max} items per hour.
		<a href="/trust">Trust this device</a>
	</p>
{/if}

<style>
	.banner {
		margin-bottom: 16px;
		padding: 8px 12px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
		font-size: 13px;
		color: var(--text-2);
	}
	a {
		color: var(--text);
		font-weight: 500;
		white-space: nowrap;
	}
</style>
