<script lang="ts">
	import type { DeviceIdentity } from '../types';

	let { device }: { device: DeviceIdentity } = $props();
</script>

{#if !device.trusted}
	<p class="banner">
		This device can only view the list.
		<a href="/trust">Enter the trust key</a> to make changes.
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
