<script lang="ts">
	import { LL_SCHEME } from '#lib/colors.ts';
	import type { Face } from '#lib/cube/cube.ts';

	interface Props {
		state: string;
		set: 'oll' | 'pll';
		size?: number;
		label?: string;
	}
	let { state, set, size = 120, label = '' }: Props = $props();
	const uid = $props.id();

	const CELL = 30;
	const GAP = 3;
	const STRIP = 9;
	const SGAP = 4;
	const O = STRIP + SGAP;
	const G = CELL * 3 + GAP * 2;
	const VB = O * 2 + G;

	const cellX = (c: number) => O + c * (CELL + GAP);

	const color = (i: number) =>
		set === 'oll' ? (state[i] === 'U' ? 'var(--c-yellow)' : 'var(--c-off)') : LL_SCHEME[state[i] as Face];

	type Rect = { x: number; y: number; w: number; h: number; i: number };
	const rects = $derived.by(() => {
		const r: Rect[] = [];
		for (let row = 0; row < 3; row++)
			for (let c = 0; c < 3; c++) r.push({ x: cellX(c), y: cellX(row), w: CELL, h: CELL, i: row * 3 + c });
		const strip = (idx: number[], horiz: boolean, fixed: number) =>
			idx.forEach((i, k) =>
				r.push(
					horiz
						? { x: cellX(k) + 2, y: fixed, w: CELL - 4, h: STRIP, i }
						: { x: fixed, y: cellX(k) + 2, w: STRIP, h: CELL - 4, i }
				)
			);
		strip([47, 46, 45], true, 0); // back
		strip([18, 19, 20], true, O + G + SGAP); // front
		strip([36, 37, 38], false, 0); // left
		strip([11, 10, 9], false, O + G + SGAP); // right
		return r;
	});

	// ---- PLL arrows ----
	const CORNER_SIDES: Record<number, number[]> = { 0: [36, 47], 2: [45, 11], 6: [18, 38], 8: [20, 9] };
	const EDGE_SIDES: Record<number, number[]> = { 1: [46], 3: [37], 5: [10], 7: [19] };
	const HOME_CORNER: Record<string, number> = { BL: 0, BR: 2, FL: 6, FR: 8 };
	const HOME_EDGE: Record<string, number> = { B: 1, L: 3, R: 5, F: 7 };
	const CYCLE = ['F', 'R', 'B', 'L'];

	const arrows = $derived.by(() => {
		if (set !== 'pll') return [];
		let best: [number, number][] = [];
		for (let k = 0; k < 4; k++) {
			const map = (c: string) => CYCLE[(CYCLE.indexOf(c) + k) % 4];
			const moves: [number, number][] = [];
			for (const [p, sides] of Object.entries(CORNER_SIDES)) {
				const key = sides.map((i) => map(state[i])).sort().join('');
				const home = HOME_CORNER[key];
				if (home !== undefined && home !== +p) moves.push([+p, home]);
			}
			for (const [p, sides] of Object.entries(EDGE_SIDES)) {
				const home = HOME_EDGE[map(state[sides[0]])];
				if (home !== undefined && home !== +p) moves.push([+p, home]);
			}
			if (k === 0 || moves.length < best.length) best = moves;
		}
		// merge 2-cycles into double-headed arrows
		const out: { from: number; to: number; both: boolean }[] = [];
		for (const [a, b] of best) {
			const rev = best.some(([x, y]) => x === b && y === a);
			if (rev && a > b) continue;
			out.push({ from: a, to: b, both: rev });
		}
		return out.map(({ from, to, both }) => {
			const c = (i: number) => [cellX(i % 3) + CELL / 2, cellX(Math.floor(i / 3)) + CELL / 2];
			const [x1, y1] = c(from);
			const [x2, y2] = c(to);
			const len = Math.hypot(x2 - x1, y2 - y1);
			const ux = (x2 - x1) / len;
			const uy = (y2 - y1) / len;
			const pad = 6;
			return {
				x1: x1 + ux * (both ? pad : 2),
				y1: y1 + uy * (both ? pad : 2),
				x2: x2 - ux * pad,
				y2: y2 - uy * pad,
				both
			};
		});
	});
</script>

<svg
	viewBox="0 0 {VB} {VB}"
	width={size}
	height={size}
	role="img"
	aria-label={label || `${set.toUpperCase()} case diagram`}
	class="ll"
>
	{#each rects as r (r.x + ',' + r.y)}
		<rect x={r.x} y={r.y} width={r.w} height={r.h} rx="3" fill={color(r.i)} />
	{/each}
	{#if arrows.length}
		<defs>
			<marker id="ah-{uid}" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="3.6" markerHeight="3.6" orient="auto-start-reverse">
				<path d="M0 0 L10 5 L0 10 L2.5 5 z" fill="var(--c-sticker-line)" />
			</marker>
		</defs>
		{#each arrows as a, i (i)}
			<line
				x1={a.x1}
				y1={a.y1}
				x2={a.x2}
				y2={a.y2}
				stroke="var(--c-sticker-line)"
				stroke-width="3"
				stroke-linecap="round"
				marker-end="url(#ah-{uid})"
				marker-start={a.both ? `url(#ah-${uid})` : undefined}
			/>
		{/each}
	{/if}
</svg>

<style>
	.ll {
		display: block;
		flex: none;
	}
	rect {
		stroke: var(--c-sticker-line);
		stroke-width: 1.2;
	}
</style>
