<script lang="ts">
	import { formatTime, type NewBest } from '#lib/stats.ts';

	interface Props {
		hits: NewBest[];
	}
	let { hits }: Props = $props();

	const allTime = $derived(hits.some((h) => h.scope === 'all'));
	const title = $derived(allTime ? (hits.length > 1 ? 'New personal bests' : 'New personal best') : hits.length > 1 ? 'Session bests' : 'Session best');
</script>

<!-- one live region that is always there, so screen readers hear each new record -->
<div class="slot" role="status">
	{#if hits.length}
		{#key hits.map((h) => h.key + h.value).join()}
			<div class="toast" data-scope={allTime ? 'all' : 'session'}>
				<span class="badge" aria-hidden="true">
					<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
						<path d="M8 13V3.5M3.5 8 8 3.5 12.5 8" />
					</svg>
				</span>
				<div class="body">
					<p class="title">{title}</p>
					<ul>
						{#each hits as h (h.key)}
							<li>
								<span class="key">{h.label}</span>
								<span class="mono tabular value">{formatTime(h.value)}</span>
								<span class="mono tabular gain">−{formatTime(h.prev - h.value)}</span>
								<span class="sr-only">, beating {formatTime(h.prev)}</span>
							</li>
						{/each}
					</ul>
				</div>
			</div>
		{/key}
	{/if}
</div>

<style>
	.slot {
		position: absolute;
		inset: var(--s-3) 0 auto 0;
		display: flex;
		justify-content: center;
		pointer-events: none;
		z-index: 1;
	}
	.toast {
		display: flex;
		align-items: flex-start;
		gap: var(--s-3);
		padding: var(--s-3) var(--s-4) var(--s-3) var(--s-3);
		border-radius: var(--r-md);
		background: var(--raised);
		border: 1px solid color-mix(in oklab, var(--action) 35%, var(--line));
		box-shadow: 0 10px 28px color-mix(in oklab, var(--ink) 10%, transparent);
		animation: pop 420ms var(--ease-enter) both;
	}
	.toast[data-scope='session'] {
		border-color: var(--line);
		box-shadow: none;
	}
	.badge {
		display: inline-grid;
		place-items: center;
		flex: none;
		width: 28px;
		height: 28px;
		border-radius: var(--r-sm);
		background: var(--action);
		color: var(--action-ink);
	}
	[data-scope='session'] .badge {
		background: color-mix(in oklab, var(--ink) 10%, transparent);
		color: var(--ink);
	}
	.badge svg {
		animation: rise 700ms 160ms var(--ease-enter) both;
	}
	.title {
		font-weight: 600;
		font-size: var(--t-small);
		line-height: 28px;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: 2px var(--s-5);
	}
	li {
		display: inline-flex;
		align-items: baseline;
		gap: var(--s-2);
		font-size: var(--t-small);
	}
	.key {
		color: var(--muted);
	}
	.value {
		font-size: 17px;
		font-weight: 500;
		color: var(--ink);
	}
	.gain {
		font-size: var(--t-label);
		color: var(--p-ready);
	}
	/* on a phone the clock fills the middle: the toast drops in from the top edge instead */
	@media (max-width: 639px) {
		/* drops in under the nav: at the bottom it would hide the last solve's +2 / DNF / Delete */
		.slot {
			position: fixed;
			inset: calc(var(--nav) + var(--s-3)) var(--gut) auto var(--gut);
			z-index: 5;
		}
		.toast {
			width: 100%;
			animation-name: pop-down;
		}
	}
	@keyframes pop-down {
		from {
			opacity: 0;
			transform: translateY(-10px);
		}
	}
	@keyframes pop {
		from {
			opacity: 0;
			transform: translateY(-6px) scale(0.97);
		}
	}
	@keyframes rise {
		from {
			transform: translateY(5px);
			opacity: 0;
		}
	}
</style>
