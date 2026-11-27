<script lang="ts">
	import { SCRAMBLE_SCHEME } from '#lib/colors.ts';
	import type { Face } from '#lib/cube/cube.ts';

	interface Props {
		state: string;
		width?: number;
		label?: string;
	}
	let { state, width = 220, label = 'Scrambled cube' }: Props = $props();

	const C = 10;
	const FGAP = 3;
	const FS = C * 3;
	const pos: Record<Face, [number, number]> = { U: [1, 0], L: [0, 1], F: [1, 1], R: [2, 1], B: [3, 1], D: [1, 2] };
	const order: Face[] = ['U', 'R', 'F', 'D', 'L', 'B'];
	const W = 4 * FS + 3 * FGAP;
	const H = 3 * FS + 2 * FGAP;

	const stickers = $derived(
		order.flatMap((f, fi) => {
			const [fx, fy] = pos[f];
			return Array.from({ length: 9 }, (_, i) => ({
				x: fx * (FS + FGAP) + (i % 3) * C,
				y: fy * (FS + FGAP) + Math.floor(i / 3) * C,
				fill: SCRAMBLE_SCHEME[(state[fi * 9 + i] ?? 'U') as Face]
			}));
		})
	);
</script>

<svg viewBox="-1 -1 {W + 2} {H + 2}" {width} height={(width * (H + 2)) / (W + 2)} role="img" aria-label={label}>
	{#each stickers as s, i (i)}
		<rect x={s.x} y={s.y} width={C} height={C} fill={s.fill} rx="1.5" />
	{/each}
</svg>

<style>
	svg {
		display: block;
		max-width: 100%;
		height: auto;
	}
	rect {
		stroke: var(--c-sticker-line);
		stroke-width: 0.8;
	}
</style>
