<script lang="ts">
	import LastLayer from './LastLayer.svelte';
	import type { AlgCase } from '#lib/cube/algs.ts';
	import { caseStateCached } from '#lib/cube/cases.ts';

	interface Props {
		c: AlgCase;
		size?: number;
		compact?: boolean;
	}
	let { c, size = 132, compact = false }: Props = $props();
	const state = $derived(caseStateCached(c));
</script>

<div class="ci" class:compact>
	<LastLayer state={state} set={c.set} {size} label="{c.name} diagram" />
	<div class="ci__text">
		<p class="label">{c.group}{c.prob ? ` · 1/${c.prob}` : ''}</p>
		<h3>{c.name}</h3>
		<p class="alg main">{c.algs[0]}</p>
		{#if c.algs.length > 1}
			<ul class="alts">
				{#each c.algs.slice(1) as a (a)}
					<li class="alg">{a}</li>
				{/each}
			</ul>
		{/if}
		{#if c.hint && !compact}
			<p class="hint">{c.hint}</p>
		{/if}
	</div>
</div>

<style>
	.ci {
		display: flex;
		gap: var(--s-5);
		align-items: flex-start;
	}
	.ci__text {
		min-width: 0;
	}
	h3 {
		margin: 2px 0 var(--s-2);
	}
	.main {
		font-size: 17px;
		font-weight: 500;
		color: var(--ink);
	}
	.alts {
		list-style: none;
		margin: var(--s-1) 0 0;
		padding: 0;
	}
	.alts li {
		color: var(--muted);
		font-size: 14px;
	}
	.hint {
		margin-top: var(--s-3);
		color: var(--ink);
		font-size: 15px;
		padding-left: var(--s-3);
		border-left: 2px solid var(--line);
	}
	@media (max-width: 480px) {
		.ci {
			flex-direction: column;
		}
	}
</style>
