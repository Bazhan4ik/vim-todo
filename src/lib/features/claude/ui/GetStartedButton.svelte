<script lang="ts">
	import { claudeChatUrl } from '../link';

	let { title }: { title: string } = $props();
</script>

<a class="button" href={claudeChatUrl(title)} target="_blank" rel="noopener">
	Get me started in Claude
	<span aria-hidden="true">↗</span>
</a>
