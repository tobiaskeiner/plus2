<script lang="ts">
	import { effective, rolling, formatTime, DNF, type Penalty } from '#lib/stats.ts';

	interface Props {
		solves: { time_ms: number; penalty: Penalty }[];
		height?: number;
	}
	let { solves, height = 300 }: Props = $props();

	let width = $state(800);
	let hover = $state<number | null>(null);

	const PAD = { l: 48, r: 56, t: 16, b: 28 };

	const times = $derived(solves.map(effective));
	const ao5 = $derived(rolling(times, 5));
	const ao12 = $derived(rolling(times, 12));

	const domain = $derived.by(() => {
		const valid = times.filter((t) => t !== DNF).sort((a, b) => a - b);
		if (!valid.length) return { lo: 0, hi: 1 };
		// ignore the slowest 3% so one disaster does not flatten the chart
		const hiRaw = valid[Math.min(valid.length - 1, Math.floor(valid.length * 0.97))];
		const lo = Math.max(0, valid[0] * 0.92);
		const hi = hiRaw * 1.06;
		return { lo, hi: hi > lo ? hi : lo + 1000 };
	});

	const iw = $derived(Math.max(10, width - PAD.l - PAD.r));
	const ih = $derived(height - PAD.t - PAD.b);
	const x = (i: number) => PAD.l + (times.length <= 1 ? iw / 2 : (i / (times.length - 1)) * iw);
	const y = (v: number) => PAD.t + ih - ((Math.min(v, domain.hi) - domain.lo) / (domain.hi - domain.lo)) * ih;

	const ticks = $derived.by(() => {
		const span = (domain.hi - domain.lo) / 1000;
		const step = [0.5, 1, 2, 5, 10, 15, 30, 60, 120].find((s) => span / s <= 5) ?? 300;
		const out: number[] = [];
		for (let v = Math.ceil(domain.lo / 1000 / step) * step; v * 1000 <= domain.hi; v += step) out.push(v * 1000);
		return out;
	});

	function path(vals: (number | null)[]) {
		let d = '';
		let pen = false;
		vals.forEach((v, i) => {
			if (v === null || v === DNF) {
				pen = false;
				return;
			}
			d += `${pen ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`;
			pen = true;
		});
		return d;
	}

	const lastIdx = (vals: (number | null)[]) => {
		for (let i = vals.length - 1; i >= 0; i--) if (vals[i] !== null && vals[i] !== DNF) return i;
		return -1;
	};

	function onmove(e: PointerEvent) {
		const r = (e.currentTarget as SVGElement).getBoundingClientRect();
		const px = e.clientX - r.left - PAD.l;
		if (times.length === 0) return;
		const i = Math.round((px / iw) * (times.length - 1));
		hover = Math.max(0, Math.min(times.length - 1, i));
	}

	const dotR = $derived(times.length > 300 ? 1.6 : times.length > 100 ? 2.4 : 3.2);
	const l5 = $derived(lastIdx(ao5));
	const l12 = $derived(lastIdx(ao12));
</script>

<div class="chart" bind:clientWidth={width}>
	<div class="legend" aria-hidden="true">
		<span><i class="sw dot"></i>Single</span>
		<span><i class="sw" style="background:var(--viz-1)"></i>ao5</span>
		<span><i class="sw" style="background:var(--viz-2)"></i>ao12</span>
	</div>
	{#if times.length < 2}
		<p class="empty muted">The chart starts after two solves.</p>
	{:else}
		<svg
			{width}
			{height}
			role="img"
			aria-label="Solve times over the session: single times as dots, ao5 and ao12 as lines"
			onpointermove={onmove}
			onpointerleave={() => (hover = null)}
		>
			{#each ticks as t (t)}
				<line class="grid" x1={PAD.l} x2={PAD.l + iw} y1={y(t)} y2={y(t)} />
				<text class="tick" x={PAD.l - 8} y={y(t)} dy="0.32em" text-anchor="end">{formatTime(t, t % 1000 ? 1 : 0)}</text>
			{/each}
			<text class="tick" x={PAD.l} y={height - 6}>1</text>
			<text class="tick" x={PAD.l + iw} y={height - 6} text-anchor="end">{times.length}</text>

			{#each times as t, i (i)}
				{#if t !== DNF}
					<circle class="single" cx={x(i)} cy={y(t)} r={dotR} class:clipped={t > domain.hi} />
				{/if}
			{/each}
			<path d={path(ao12)} class="line" pathLength="1" stroke="var(--viz-2)" />
			<path d={path(ao5)} class="line" pathLength="1" stroke="var(--viz-1)" />

			{#if l5 >= 0}<text class="end" x={x(l5) + 8} y={y(ao5[l5]!)} dy="0.32em">ao5</text>{/if}
			{#if l12 >= 0 && Math.abs(y(ao12[l12]!) - y(ao5[l5] ?? 0)) > 12}<text class="end" x={x(l12) + 8} y={y(ao12[l12]!)} dy="0.32em">ao12</text>{/if}

			{#if hover !== null}
				<line class="cross" x1={x(hover)} x2={x(hover)} y1={PAD.t} y2={PAD.t + ih} />
				{#if times[hover] !== DNF}<circle class="focus" cx={x(hover)} cy={y(times[hover])} r="5" />{/if}
			{/if}
			<rect x={PAD.l} y={PAD.t} width={iw} height={ih} fill="transparent" />
		</svg>
		{#if hover !== null}
			<div class="tip panel" style="left:{Math.min(Math.max(x(hover), 90), width - 90)}px">
				<p class="label">Solve {hover + 1}</p>
				<p><span>Single</span><span class="mono">{formatTime(times[hover])}</span></p>
				<p><span><i class="sw" style="background:var(--viz-1)"></i>ao5</span><span class="mono">{formatTime(ao5[hover])}</span></p>
				<p><span><i class="sw" style="background:var(--viz-2)"></i>ao12</span><span class="mono">{formatTime(ao12[hover])}</span></p>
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
	.legend {
		display: flex;
		gap: var(--s-4);
		font-size: var(--t-label);
		color: var(--muted);
		margin-bottom: var(--s-3);
	}
	.legend span,
	.tip span {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.sw {
		display: inline-block;
		width: 14px;
		height: 3px;
		border-radius: 2px;
	}
	.sw.dot {
		width: 7px;
		height: 7px;
		border-radius: 50%;
		background: color-mix(in oklab, var(--ink) 38%, transparent);
	}
	.grid {
		stroke: var(--line);
		stroke-width: 1;
	}
	.tick,
	.end {
		font: 400 12px var(--font-mono);
		fill: var(--muted);
	}
	.end {
		fill: var(--ink);
		font-weight: 500;
	}
	.single {
		fill: color-mix(in oklab, var(--ink) 34%, transparent);
		animation: fade-in 500ms 500ms var(--ease) both;
	}
	.single.clipped {
		fill: color-mix(in oklab, var(--ink) 18%, transparent);
	}
	.line {
		fill: none;
		stroke-width: 2;
		stroke-linejoin: round;
		stroke-linecap: round;
	}
	.cross {
		stroke: color-mix(in oklab, var(--ink) 40%, transparent);
		stroke-dasharray: 3 3;
	}
	.focus {
		fill: var(--ink);
		stroke: var(--raised);
		stroke-width: 2;
	}
	.tip {
		position: absolute;
		top: 40px;
		transform: translateX(-50%);
		padding: var(--s-2) var(--s-3);
		min-width: 160px;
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
