<script lang="ts">
	import { formatTime } from '#lib/stats.ts';
	import type { DayPoint } from '#lib/insights.ts';

	interface Props {
		days: DayPoint[];
		target?: number;
		height?: number;
	}
	let { days, target, height = 260 }: Props = $props();

	let width = $state(800);
	let hover = $state<number | null>(null);
	const PAD = { l: 48, r: 24, t: 16, b: 28 };

	const pts = $derived(days.filter((d) => d.mean !== null) as (DayPoint & { mean: number })[]);
	const domain = $derived.by(() => {
		const vals = pts.map((p) => p.mean);
		if (target) vals.push(target);
		if (!vals.length) return { lo: 0, hi: 1 };
		const lo = Math.max(0, Math.min(...vals) * 0.9);
		const hi = Math.max(...vals) * 1.06;
		return { lo, hi: hi > lo ? hi : lo + 1000 };
	});
	const iw = $derived(Math.max(10, width - PAD.l - PAD.r));
	const ih = $derived(height - PAD.t - PAD.b);
	const t0 = $derived(pts[0]?.day ?? 0);
	const t1 = $derived(pts[pts.length - 1]?.day ?? 1);
	const x = (day: number) => PAD.l + (t1 === t0 ? iw / 2 : ((day - t0) / (t1 - t0)) * iw);
	const y = (v: number) => PAD.t + ih - ((v - domain.lo) / (domain.hi - domain.lo)) * ih;

	const ticks = $derived.by(() => {
		const span = (domain.hi - domain.lo) / 1000;
		const step = [0.25, 0.5, 1, 2, 5, 10].find((s) => span / s <= 5) ?? 20;
		const out: number[] = [];
		for (let v = Math.ceil(domain.lo / 1000 / step) * step; v * 1000 <= domain.hi; v += step) out.push(Math.round(v * 1000));
		return out;
	});
	const d = $derived(pts.map((p, i) => `${i ? 'L' : 'M'}${x(p.day).toFixed(1)},${y(p.mean).toFixed(1)}`).join(''));
	const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
	const longFmt = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

	function onmove(e: PointerEvent) {
		const r = (e.currentTarget as SVGElement).getBoundingClientRect();
		const px = e.clientX - r.left;
		let best = 0;
		pts.forEach((p, i) => {
			if (Math.abs(x(p.day) - px) < Math.abs(x(pts[best].day) - px)) best = i;
		});
		hover = pts.length ? best : null;
	}
	const h = $derived(hover !== null ? pts[hover] : null);
</script>

<div class="chart" bind:clientWidth={width}>
	{#if pts.length < 2}
		<p class="empty muted">The trend starts after practice on two different days.</p>
	{:else}
		<svg
			{width}
			{height}
			role="img"
			aria-label="Mean solve time per practice day, from {dateFmt.format(t0)} to {dateFmt.format(t1)}"
			onpointermove={onmove}
			onpointerleave={() => (hover = null)}
		>
			{#each ticks as t (t)}
				<line class="grid" x1={PAD.l} x2={PAD.l + iw} y1={y(t)} y2={y(t)} />
				<text class="tick" x={PAD.l - 8} y={y(t)} dy="0.32em" text-anchor="end">{formatTime(t, t % 1000 ? (t % 500 ? 2 : 1) : 0)}</text>
			{/each}
			{#if target && target >= domain.lo && target <= domain.hi}
				<line class="target" x1={PAD.l} x2={PAD.l + iw} y1={y(target)} y2={y(target)} />
			{/if}
			<text class="tick" x={PAD.l} y={height - 6}>{dateFmt.format(t0)}</text>
			<text class="tick" x={PAD.l + iw} y={height - 6} text-anchor="end">{dateFmt.format(t1)}</text>

			<path {d} class="line" pathLength="1" />
			{#each pts as p, i (p.day)}
				<circle cx={x(p.day)} cy={y(p.mean)} r={hover === i ? 5 : 3.5} class="pt" class:on={hover === i} />
			{/each}
			{#if target && target >= domain.lo && target <= domain.hi}
				<!-- drawn after the line, with a halo, so the data never covers it -->
				<text class="tick target-label" x={PAD.l + iw} y={y(target) - 6} text-anchor="end">Target {formatTime(target)}</text>
			{/if}
			{#if h}
				<line class="cross" x1={x(h.day)} x2={x(h.day)} y1={PAD.t} y2={PAD.t + ih} />
			{/if}
			<rect x={PAD.l} y={PAD.t} width={iw} height={ih} fill="transparent" />
		</svg>
		{#if h}
			<div class="tip panel" style="left:{Math.min(Math.max(x(h.day), 100), width - 100)}px">
				<p class="label">{longFmt.format(h.day)}</p>
				<p><span>Mean</span><span class="mono">{formatTime(h.mean)}</span></p>
				<p><span>Attempts</span><span class="mono">{h.tries}</span></p>
				<p><span>Cases</span><span class="mono">{h.cases}</span></p>
				{#if h.dnfs}<p><span>DNF</span><span class="mono">{h.dnfs}</span></p>{/if}
			</div>
		{/if}
	{/if}
</div>

<style>
	/* on load the lines draw themselves left to right, then the points appear; later changes just redraw */
	.line {
		stroke-dasharray: 1 2;
		animation: draw 900ms 120ms var(--ease-enter) both;
	}
	@keyframes draw {
		from {
			stroke-dashoffset: 1;
		}
	}
	.chart {
		position: relative;
		width: 100%;
	}
	svg {
		display: block;
		touch-action: pan-y;
	}
	.grid {
		stroke: var(--line);
	}
	.tick {
		font: 400 12px var(--font-mono);
		fill: var(--muted);
	}
	.target {
		stroke: color-mix(in oklab, var(--ink) 40%, transparent);
		stroke-dasharray: 4 4;
	}
	.target-label {
		fill: var(--ink);
		stroke: var(--raised);
		stroke-width: 4px;
		stroke-linejoin: round;
		paint-order: stroke;
	}
	.line {
		fill: none;
		stroke: var(--viz-1);
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.pt {
		animation: fade-in 400ms 600ms var(--ease) both;
		fill: var(--viz-1);
		stroke: var(--raised);
		stroke-width: 2;
		transition: r 120ms var(--ease);
	}
	.cross {
		stroke: color-mix(in oklab, var(--ink) 40%, transparent);
		stroke-dasharray: 3 3;
	}
	.tip {
		position: absolute;
		top: 8px;
		transform: translateX(-50%);
		padding: var(--s-2) var(--s-3);
		min-width: 180px;
		pointer-events: none;
		border-radius: var(--r-md);
		font-size: 14px;
		box-shadow: 0 8px 24px color-mix(in oklab, #000 12%, transparent);
	}
	.tip p {
		display: flex;
		justify-content: space-between;
		gap: var(--s-4);
	}
	.empty {
		padding: var(--s-7) 0;
		text-align: center;
	}
</style>
