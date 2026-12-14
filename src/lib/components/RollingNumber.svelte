<!--
	A figure whose changed characters roll like an odometer: the old one leaves upwards, the new one
	comes up from below, left to right a beat apart. Unchanged characters stand still, so what moved
	after a solve is what the eye catches. Nothing moves on the first paint or under reduced motion.
-->
<script lang="ts">
	import { rollIn, rollOut } from '#lib/motion.ts';

	let { value }: { value: string } = $props();
	const chars = $derived([...value]);
</script>

<span class="roll"
	>{#each chars as c, i (i)}<span class="cell"
			>{#key c}<span class="ch" in:rollIn={{ delay: i * 28 }} out:rollOut>{c}</span>{/key}</span
		>{/each}</span
>

<style>
	.roll {
		display: inline-flex;
		white-space: pre;
	}
	.cell {
		display: inline-grid;
		overflow: hidden;
		/* room for the rolling digit, so it is clipped by the cell and not cut by the line box */
		padding-block: 0.08em;
		margin-block: -0.08em;
	}
	.ch {
		grid-area: 1 / 1;
	}
</style>
