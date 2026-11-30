<script lang="ts">
	import { LL_SCHEME } from '#lib/colors.ts';
	import { applyAlg, FACES, GEOM, type Face, type Vec } from '#lib/cube/cube.ts';
	import { onLastLayerPiece, viewTurn, type Slot } from '#lib/cube/f2l.ts';

	interface Props {
		/** case state with the centres in place, last layer on U */
		state: string;
		/** the slot the case is solved into; the view turns it to the front right */
		slot: Slot;
		size?: number;
		label?: string;
	}
	let { state, slot, size = 120, label = '' }: Props = $props();

	// Isometric view of U, F and R. x = R, y = U, z = F.
	const COS = Math.cos(Math.PI / 6);
	const project = ([x, y, z]: Vec) => `${((x - z) * COS).toFixed(3)},${((x + z) * 0.5 - y).toFixed(3)}`;
	const HALF = 0.43; // half a sticker; 0.5 would touch its neighbours
	const VISIBLE: Face[] = ['U', 'F', 'R'];
	const BODY = [
		[-1.5, 1.5, -1.5],
		[1.5, 1.5, -1.5],
		[1.5, -1.5, -1.5],
		[1.5, -1.5, 1.5],
		[-1.5, -1.5, 1.5],
		[-1.5, 1.5, 1.5]
	].map((v) => project(v as Vec)).join(' ');

	const quads = VISIBLE.flatMap((f) => {
		const { n, r, d } = GEOM[f];
		const start = FACES.indexOf(f) * 9;
		return Array.from({ length: 9 }, (_, k) => {
			const row = Math.floor(k / 3);
			const col = k % 3;
			const c = [0, 1, 2].map((i) => n[i] * 1.5 + r[i] * (col - 1) + d[i] * (row - 1));
			const at = (a: number, b: number) => project([0, 1, 2].map((i) => c[i] + r[i] * a * HALF + d[i] * b * HALF) as Vec);
			return { i: start + k, points: [at(-1, -1), at(1, -1), at(1, 1), at(-1, 1)].join(' ') };
		});
	});

	// Colours stay the real ones: the turn moves stickers, nothing is relabelled.
	const shown = $derived.by(() => {
		const turn = viewTurn(state, slot);
		return turn ? applyAlg(state, turn) : state;
	});
	const fill = (i: number) => (onLastLayerPiece(shown, i) ? 'var(--c-off)' : LL_SCHEME[shown[i] as Face]);
</script>

<svg viewBox="-3.15 -3.15 6.3 6.3" width={size} height={size} role="img" aria-label={label || 'F2L case diagram'} class="f2l">
	<polygon points={BODY} class="body" />
	{#each quads as q (q.i)}
		<polygon points={q.points} fill={fill(q.i)} />
	{/each}
</svg>

<style>
	.f2l {
		display: block;
		flex: none;
	}
	.body {
		fill: var(--c-sticker-line);
		stroke: var(--c-sticker-line);
		stroke-width: 0.12;
		stroke-linejoin: round;
	}
	polygon:not(.body) {
		stroke: var(--c-sticker-line);
		stroke-width: 0.03;
		stroke-linejoin: round;
	}
</style>
