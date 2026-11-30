<script lang="ts">
	import CaseDiagram from './CaseDiagram.svelte';
	import { algsFor, slotFor, type AlgCase } from '#lib/cube/algs.ts';
	import { SLOT_NAME, type Slot } from '#lib/cube/f2l.ts';

	interface Props {
		c: AlgCase;
		/** F2L: the slot the case was solved into */
		slot?: Slot | null;
		size?: number;
		compact?: boolean;
	}
	let { c, slot = null, size = 132, compact = false }: Props = $props();
	const shownSlot = $derived(slotFor(c, slot));
	const algs = $derived(algsFor(c, shownSlot));
</script>

<div class="ci" class:compact>
	<CaseDiagram {c} slot={shownSlot} {size} />
	<div class="ci__text">
		<p class="label">{c.group}{c.prob ? ` · 1/${c.prob}` : ''}{shownSlot ? ` · ${SLOT_NAME[shownSlot]} slot` : ''}</p>
		<h3>{c.name}</h3>
		<p class="alg main">{algs[0]}</p>
		{#if algs.length > 1}
			<ul class="alts">
				{#each algs.slice(1) as a (a)}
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
		white-space: pre-line;
	}
	@media (max-width: 480px) {
		.ci {
			flex-direction: column;
		}
	}
</style>
