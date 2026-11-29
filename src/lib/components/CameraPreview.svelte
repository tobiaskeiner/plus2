<script lang="ts">
	import { camera, setCamera, streamUrl } from '#lib/camera.svelte.ts';

	// A new address after the stream ends (the camera closed or the helper restarted) asks for it again
	let attempt = $state(0);
	let live = $state(false);
	let retry: ReturnType<typeof setTimeout> | undefined;
	const open = $derived(camera.status === 'ready' || camera.status === 'connecting');

	function lost() {
		live = false;
		clearTimeout(retry);
		retry = setTimeout(() => attempt++, 2000);
	}
	$effect(() => () => clearTimeout(retry));

	const label = $derived(
		camera.status === 'error' ? 'No camera' : camera.status === 'connecting' ? 'Connecting' : live ? 'Live' : 'Waiting for the camera'
	);
</script>

<section class="panel cam" aria-labelledby="cam-h">
	<div class="head">
		<h2 id="cam-h" class="label">Camera</h2>
		<span class="state label" data-live={live || undefined}><span class="dot" aria-hidden="true"></span>{label}</span>
		<button class="btn btn--secondary btn--sm" aria-expanded={camera.preview} onclick={() => setCamera({ preview: !camera.preview })}>
			{camera.preview ? 'Hide' : 'Show'}
		</button>
	</div>
	{#if camera.preview}
		<div class="frame">
			{#if open}
				{#key attempt}
					<img src={streamUrl(attempt)} alt="What the camera films" onload={() => (live = true)} onerror={lost} />
				{/key}
			{/if}
		</div>
	{/if}
</section>

<style>
	.cam {
		padding: var(--s-3) var(--s-4) var(--s-4);
		display: grid;
		gap: var(--s-3);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.head h2 {
		font-family: var(--font-text);
		letter-spacing: 0;
	}
	.state {
		flex: 1;
		display: inline-flex;
		align-items: center;
		gap: 6px;
		font-weight: 400;
	}
	.dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: var(--c-off);
	}
	.state[data-live] .dot {
		background: var(--p-hold);
		animation: blink 2s var(--ease) infinite;
	}
	@keyframes blink {
		50% {
			opacity: 0.35;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.state[data-live] .dot {
			animation: none;
		}
	}
	.frame {
		aspect-ratio: 16 / 9;
		border-radius: var(--r-sm);
		overflow: hidden;
		background: var(--surface);
	}
	.frame img {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
</style>
