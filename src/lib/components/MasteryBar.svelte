<script lang="ts">
	import type { StatusCounts } from '#lib/insights.ts';

	let { counts }: { counts: StatusCounts } = $props();
	const total = $derived(counts.new + counts.learning + counts.review);
	const parts = $derived(
		[
			{ key: 'review', label: 'Known', n: counts.review },
			{ key: 'learning', label: 'Learning', n: counts.learning },
			{ key: 'new', label: 'New', n: counts.new }
		] as const
	);
</script>

<div class="mastery">
	<div
		class="bar"
		role="img"
		aria-label="{counts.review} known, {counts.learning} learning, {counts.new} new, of {total} cases"
	>
		{#each parts as p (p.key)}
			{#if p.n}
				<span class="seg" data-tone={p.key} style="flex-grow:{p.n}" title="{p.label}: {p.n}"></span>
			{/if}
		{/each}
	</div>
	<ul class="legend">
		{#each parts as p (p.key)}
			<li><i data-tone={p.key}></i>{p.label} <span class="mono">{p.n}</span></li>
		{/each}
	</ul>
</div>

<style>
	.mastery {
		display: grid;
		gap: var(--s-2);
	}
	.bar {
		display: flex;
		gap: 2px;
		height: 10px;
		border-radius: 999px;
		overflow: hidden;
	}
	.seg {
		flex-basis: 0;
		min-width: 4px;
		transition: flex-grow 400ms var(--ease);
	}
	[data-tone='review'] {
		background: var(--p-ready);
	}
	[data-tone='learning'] {
		background: var(--p-warn);
	}
	[data-tone='new'] {
		background: color-mix(in oklab, var(--ink) 16%, transparent);
	}
	.legend {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1) var(--s-4);
		font-size: var(--t-label);
		color: var(--muted);
	}
	.legend li {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.legend .mono {
		color: var(--ink);
		font-weight: 500;
	}
	.legend i {
		width: 8px;
		height: 8px;
		border-radius: 50%;
	}
	@media (prefers-reduced-motion: reduce) {
		.seg {
			transition: none;
		}
	}
</style>
