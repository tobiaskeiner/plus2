<script lang="ts">
	import LastLayer from './LastLayer.svelte';
	import F2LView from './F2LView.svelte';
	import { slotFor, type AlgCase } from '#lib/cube/algs.ts';
	import { caseStateCached } from '#lib/cube/cases.ts';
	import type { Slot } from '#lib/cube/f2l.ts';

	interface Props {
		c: AlgCase;
		/** F2L: the slot to show (the case's first slot if it has no algorithms for it) */
		slot?: Slot | null;
		size?: number;
		label?: string;
	}
	let { c, slot = null, size = 120, label }: Props = $props();
	const shownSlot = $derived(slotFor(c, slot));
	const state = $derived(caseStateCached(c, shownSlot));
</script>

{#if c.set === 'f2l' && shownSlot}
	<F2LView {state} slot={shownSlot} {size} label={label ?? `${c.name} diagram`} />
{:else if c.set !== 'f2l'}
	<LastLayer {state} set={c.set} {size} label={label ?? `${c.name} diagram`} />
{/if}
