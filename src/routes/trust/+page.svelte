<script lang="ts">
	import type { PageProps } from './$types';

	let { data, form }: PageProps = $props();
	const problem = $derived(form?.problem ?? data.problem);
</script>

<svelte:head><title>Trust this device · Tasks</title></svelte:head>

<section>
	<h2>Trust this device</h2>
	{#if data.device.trusted}
		<p>This device is already trusted.</p>
		<a class="button" href="/">Back to the list</a>
	{:else if !data.configured}
		<p class="muted">
			<code>TRUST_KEY</code> is not set on the server, so devices can't be trusted yet. See
			<code>docs/01-keys-and-env.md</code>.
		</p>
	{:else}
		<p class="muted">
			Enter your trust key once. This browser will then be remembered and the limits for
			unrecognized devices won't apply to it.
		</p>
		<form method="POST" action="?/trust">
			<input class="field" type="password" name="key" placeholder="Trust key" aria-label="Trust key" autocomplete="off" required />
			<button class="button primary">Trust</button>
		</form>
		{#if problem}<p class="problem">{problem}</p>{/if}
	{/if}
</section>

<style>
	section {
		padding: 18px 20px 20px;
		background: var(--surface);
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	h2 {
		margin-bottom: 10px;
		font-size: 14px;
		font-weight: 600;
	}
	p {
		margin-bottom: 12px;
	}
	form {
		display: flex;
		gap: 8px;
		max-width: 420px;
	}
	.problem {
		margin: 10px 0 0;
		color: var(--danger);
	}
	code {
		font-size: 12.5px;
	}
</style>
