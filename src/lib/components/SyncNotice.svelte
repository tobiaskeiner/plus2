<script lang="ts">
	import { sync, retry, dismissRefused } from '#lib/sync.svelte.ts';
</script>

{#if sync.waiting || sync.refused}
	<div class="notice fade-when-timing" role="alert">
		<span class="dot" aria-hidden="true"></span>
		{#if sync.waiting}
			<p>
				<strong>Waiting for the server:</strong>
				<span>{sync.waiting}.</span>
				<span class="muted wide">It didn't answer; plus2 tries again when you're back online.</span>
			</p>
			<button class="btn btn--secondary" onclick={retry} disabled={sync.retrying}>{sync.retrying ? 'Trying…' : 'Try again'}</button>
		{:else}
			<p><strong>{sync.refused}</strong></p>
			<button class="icon-btn" aria-label="Dismiss" onclick={dismissRefused}>
				<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"
					><path d="M6 6l12 12M18 6 6 18" /></svg
				>
			</button>
		{/if}
	</div>
{/if}

<style>
	.notice {
		position: fixed;
		z-index: 50;
		left: 50%;
		bottom: calc(var(--s-5) + env(safe-area-inset-bottom));
		transform: translateX(-50%);
		width: min(560px, calc(100vw - 2 * var(--gutter)));
		display: flex;
		align-items: center;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-3) var(--s-3) var(--s-4);
		background: var(--raised);
		color: var(--ink);
		border: 1px solid var(--line);
		border-radius: var(--r-md);
		box-shadow: 0 8px 24px color-mix(in oklab, #000 14%, transparent);
		animation: rise 220ms var(--ease-enter);
	}
	/* the end of the page can scroll out from under the notice */
	:global(body:has(.notice) main) {
		padding-bottom: 96px;
	}
	.dot {
		flex: none;
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--p-hold);
	}
	p {
		flex: 1;
		margin: 0;
		font-size: var(--t-small);
		line-height: 1.4;
	}
	strong {
		font-weight: 600;
		margin-right: var(--s-1);
	}
	.btn {
		flex: none;
	}
	@keyframes rise {
		from {
			opacity: 0;
			transform: translate(-50%, 8px);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.notice {
			animation: none;
		}
	}
	@media (max-width: 639px) {
		.notice {
			bottom: calc(var(--s-3) + env(safe-area-inset-bottom));
		}
		.wide {
			display: none;
		}
	}
</style>
