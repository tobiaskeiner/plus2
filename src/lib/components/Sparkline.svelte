<script lang="ts">
	import { formatTime } from '#lib/stats.ts';

	interface Props {
		/** oldest first, null for a DNF */
		times: (number | null)[];
		width?: number;
		height?: number;
		/** dashed reference line, e.g. the grade target */
		target?: number;
		label?: string;
	}
	let { times, width = 112, height = 32, target, label = 'Recent times' }: Props = $props();

	const P = 4;
	const solved = $derived(times.filter((t): t is number => t !== null));
	const domain = $derived.by(() => {
		const vals = target ? [...solved, target] : solved;
		if (!vals.length) return { lo: 0, hi: 1 };
		const lo = Math.min(...vals);
		const hi = Math.max(...vals);
		return hi - lo < 200 ? { lo: lo - 100, hi: hi + 100 } : { lo, hi };
	});
	const x = (i: number) => (times.length <= 1 ? width / 2 : P + (i / (times.length - 1)) * (width - 2 * P));
	const y = (v: number) => P + (1 - (v - domain.lo) / (domain.hi - domain.lo)) * (height - 2 * P);

	const d = $derived.by(() => {
		let s = '';
		let pen = false;
		times.forEach((t, i) => {
			if (t === null) return;
			s += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(t).toFixed(1)}`;
			pen = true;
		});
		return s;
	});
	const lastI = $derived(times.findLastIndex((t) => t !== null));
	const summary = $derived(
		`${label}: ${times.map((t) => (t === null ? 'DNF' : formatTime(t))).join(', ')}`
	);
</script>

{#if times.length > 1}
	<svg class="spark" {width} {height} viewBox="0 0 {width} {height}" role="img" aria-label={summary}>
		<title>{summary}</title>
		{#if target && target >= domain.lo && target <= domain.hi}
			<line class="target" x1={P} x2={width - P} y1={y(target)} y2={y(target)} />
		{/if}
		<path {d} />
		{#each times as t, i (i)}
			{#if t === null}
				<line class="dnf" x1={x(i)} x2={x(i)} y1={1} y2={P + 3} />
			{/if}
		{/each}
		{#if lastI >= 0}
			<circle cx={x(lastI)} cy={y(times[lastI]!)} r="2.6" />
		{/if}
	</svg>
{:else}
	<span class="spark spark--empty muted" style="width:{width}px">–</span>
{/if}

<style>
	.spark {
		display: block;
		overflow: visible;
	}
	.spark--empty {
		display: inline-block;
		font-size: var(--t-small);
	}
	path {
		fill: none;
		stroke: var(--viz-1);
		stroke-width: 1.6;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	circle {
		fill: var(--viz-1);
		stroke: var(--raised);
		stroke-width: 1.5;
	}
	.target {
		stroke: color-mix(in oklab, var(--ink) 32%, transparent);
		stroke-dasharray: 2 3;
	}
	.dnf {
		stroke: var(--p-hold);
		stroke-width: 2;
		stroke-linecap: round;
	}
</style>
