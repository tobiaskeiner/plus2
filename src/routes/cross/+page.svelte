<script lang="ts">
	import { pill } from '#lib/motion.ts';
	import { untrack, onMount } from 'svelte';
	import Timer, { type TimerResult } from '#lib/components/Timer.svelte';
	import CubeNet from '#lib/components/CubeNet.svelte';
	import { fetchScramble } from '#lib/api.ts';
	import { persist, send } from '#lib/sync.svelte.ts';
	import { solveCross, CROSS_FACES, COLOR_OF, type CrossSolution } from '#lib/cube/cross.ts';
	import { applyAlg, SOLVED, type Face } from '#lib/cube/cube.ts';
	import { COLOR_SWATCH } from '#lib/colors.ts';
	import { settings, updateSettings } from '#lib/state.svelte.ts';
	import { formatTime } from '#lib/stats.ts';
	import type { PageProps } from './$types';

	interface Attempt {
		id: number;
		face: string;
		scramble: string;
		optimal: number;
		time_ms: number | null;
		created_at: number;
	}
	interface Revealed {
		scramble: string;
		state: string;
		timeMs: number | null;
		results: CrossSolution[];
	}

	let { data }: PageProps = $props();
	const init = untrack(() => data);
	let attempts = $state<Attempt[]>(init.attempts as Attempt[]);
	let scramble = $state(init.first.scramble);
	let cubeState = $state(init.first.state);
	let revealed = $state<Revealed | null>(null);
	let loading = $state(false);
	let showNet = $state(false);
	let expanded = $state<Face | null>(null);

	const faces = $derived<Face[]>(settings.crossFace === 'all' ? CROSS_FACES : [settings.crossFace]);

	function frontColor(face: Face) {
		const rot = { U: 'z2', D: '', F: "x'", B: 'x', R: 'z', L: "z'" }[face];
		const s = rot ? applyAlg(SOLVED, rot) : SOLVED;
		return COLOR_OF[s[22] as Face];
	}

	function solve(state: string): CrossSolution[] {
		return faces.map((f) => solveCross(state, f, 6)).sort((a, b) => a.length - b.length);
	}

	async function nextScramble() {
		loading = true;
		try {
			const r = await persist('scramble', () => fetchScramble());
			scramble = r.scramble;
			cubeState = r.state;
		} finally {
			loading = false;
		}
	}

	async function finish(timeMs: number | null) {
		if (revealed?.scramble === scramble) return; // already recorded; the next scramble is on its way
		const results = solve(cubeState);
		revealed = { scramble, state: cubeState, timeMs, results };
		expanded = results[0].face;
		const best = results[0];
		const body = { face: settings.crossFace === 'all' ? 'all' : best.face, scramble, optimal: best.length, time_ms: timeMs, created_at: Date.now() };
		// the next scramble loads at once; the timer waits for it, so no solve lands on this one again
		nextScramble();
		const a = await send<Attempt>('cross', 'POST', '/api/cross', body);
		attempts = [a, ...attempts].slice(0, 100);
	}

	function onstop(r: TimerResult) {
		finish(r.penalty === 'dnf' ? null : r.timeMs);
	}

	onMount(() => {
		// offline, this page came from the cache, scramble and all: don't hand out that one again
		if (!navigator.onLine) nextScramble();
		const key = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement;
			if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
			if (document.documentElement.dataset.timing === 'true') return;
			if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
			if (e.key.toLowerCase() === 's') finish(null);
			if (e.key.toLowerCase() === 'n') nextScramble();
		};
		window.addEventListener('keydown', key);
		return () => window.removeEventListener('keydown', key);
	});

	const summary = $derived.by(() => {
		const n = attempts.length;
		if (!n) return null;
		const timed = attempts.filter((a) => a.time_ms !== null);
		const avgOpt = attempts.reduce((s, a) => s + a.optimal, 0) / n;
		const avgTime = timed.length ? timed.reduce((s, a) => s + a.time_ms!, 0) / timed.length : null;
		const dist = Array.from({ length: 9 }, (_, i) => attempts.filter((a) => a.optimal === i).length);
		return { n, avgOpt, avgTime, dist, max: Math.max(...dist) };
	});

	const choices: (Face | 'all')[] = ['U', 'D', 'F', 'B', 'R', 'L', 'all'];
</script>

<svelte:head>
	<title>Cross trainer · plus2</title>
</svelte:head>

<div class="wrap page">
	<div class="page-head fade-when-timing" data-enter>
		<div>
			<h1>Cross trainer</h1>
			<p class="muted">Plan and solve the cross, then compare with every optimal solution.</p>
		</div>
		<div use:pill class="segmented colors" role="group" aria-label="Cross colour">
			{#each choices as c (c)}
				<button aria-pressed={settings.crossFace === c} onclick={() => updateSettings({ crossFace: c })}>
					{#if c === 'all'}
						Colour neutral
					{:else}
						<span class="dot" style="background:{COLOR_SWATCH[COLOR_OF[c]]}"></span>
						<span class="cap">{COLOR_OF[c]}</span>
					{/if}
				</button>
			{/each}
		</div>
	</div>

	<div class="grid">
		<section aria-label="Scramble and timer">
			<div class="panel scr fade-when-timing" data-enter="2">
				<div class="scr__head">
					<p class="label">
						Scramble with white on top, green in front{#if settings.crossFace !== 'all'}. Then hold
							{COLOR_OF[settings.crossFace]} on the bottom, {frontColor(settings.crossFace)} in front{/if}
					</p>
				</div>
				<p class="scramble">{scramble}</p>
				{#if showNet}<div class="net"><CubeNet state={cubeState} width={196} /></div>{/if}
				<div class="scr__tools">
					<button class="btn btn--secondary btn--sm" onclick={() => (showNet = !showNet)} aria-pressed={showNet}>{showNet ? 'Hide preview' : 'Show preview'}</button>
					<span class="spacer"></span>
					<button class="btn btn--secondary btn--sm" onclick={() => finish(null)}>Show solution <kbd>S</kbd></button>
					<button class="btn btn--secondary btn--sm" onclick={nextScramble} disabled={loading}>New scramble <kbd>N</kbd></button>
				</div>
			</div>
			<Timer
				size="lg"
				holdMs={settings.holdMs}
				inspection={settings.inspection}
				inspectionAlerts={settings.inspectionAlerts}
				display={settings.timerDisplay}
				shown={revealed?.timeMs ?? null}
				enabled={!loading}
				{onstop}
			/>
		</section>

		<aside class="side fade-when-timing" aria-label="Optimal solutions">
			{#if revealed}
				<div class="panel sol" data-enter>
					<div class="sol__head">
						<span class="label">Previous scramble</span>
						{#if revealed.timeMs !== null}<span class="mono">{formatTime(revealed.timeMs)}</span>{/if}
					</div>
					<p class="alg muted prev">{revealed.scramble}</p>
					<ul class="results">
						{#each revealed.results as r (r.face)}
							<li class:best={r.length === revealed.results[0].length}>
								<button class="res__row" onclick={() => (expanded = expanded === r.face ? null : r.face)} aria-expanded={expanded === r.face}>
									<span class="dot" style="background:{COLOR_SWATCH[r.color]}"></span>
									<span class="cap">{r.color} cross</span>
									<span class="mono moves">{r.length} {r.length === 1 ? 'move' : 'moves'}</span>
								</button>
								{#if expanded === r.face || revealed.results.length === 1}
									<ol class="sols">
										{#each r.solutions as s, i (i)}
											<li class="alg">
												{#if r.rotation}<span class="rot">{r.rotation}</span>{/if}
												{s.join(' ') || 'already solved'}
											</li>
										{/each}
									</ol>
									<p class="label">{r.solutions.length >= 6 ? 'First 6 optimal solutions' : `${r.solutions.length} optimal ${r.solutions.length === 1 ? 'solution' : 'solutions'}`}, {r.rotation ? `after ${r.rotation}` : 'no rotation'}</p>
								{/if}
							</li>
						{/each}
					</ul>
				</div>
			{:else}
				<div class="panel sol placeholder">
					<p class="muted">Stop the timer or press Show solution. The optimal crosses for that scramble show up here.</p>
				</div>
			{/if}

			{#if summary}
				<div class="panel sum">
					<div class="sum__row">
						<div><span class="label">Attempts</span><span class="mono v">{summary.n}</span></div>
						<div><span class="label">Avg optimal</span><span class="mono v">{summary.avgOpt.toFixed(2)}</span></div>
						<div><span class="label">Avg time</span><span class="mono v">{formatTime(summary.avgTime)}</span></div>
					</div>
					<div class="dist" role="img" aria-label="How often each optimal cross length came up">
						{#each summary.dist as d, i (i)}
							{#if i >= 2}
								<div class="bar">
									<span class="b" style="height:{summary.max ? (d / summary.max) * 100 : 0}%"></span>
									<span class="label">{i}</span>
								</div>
							{/if}
						{/each}
					</div>
					<p class="label">Optimal moves per scramble, last {summary.n}</p>
				</div>
			{/if}
		</aside>
	</div>
</div>

<style>
	.colors .dot,
	.res__row .dot {
		width: 12px;
		height: 12px;
		border-radius: 3px;
		box-shadow: inset 0 0 0 1px color-mix(in oklab, #000 30%, transparent);
		margin-right: 6px;
		flex: none;
	}
	.cap {
		text-transform: capitalize;
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 420px;
		gap: var(--s-6);
		align-items: start;
	}
	.scr {
		padding: var(--s-5);
		display: grid;
		gap: var(--s-3);
	}
	.scr__tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
	}
	.spacer {
		flex: 1;
	}
	.side {
		display: grid;
		gap: var(--s-4);
	}
	.sol {
		padding: var(--s-5);
	}
	.sol__head {
		display: flex;
		justify-content: space-between;
	}
	.prev {
		font-size: 13px;
		margin: var(--s-1) 0 var(--s-4);
	}
	.results {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.results > li {
		border-top: 1px solid var(--line);
		padding: var(--s-1) 0;
	}
	.res__row {
		width: 100%;
		display: flex;
		align-items: center;
		min-height: 44px;
		border: 0;
		background: transparent;
		color: var(--ink);
		font: 500 15px var(--font-text);
		cursor: pointer;
		padding: 0;
	}
	.moves {
		margin-left: auto;
		color: var(--muted);
	}
	.best .moves {
		color: var(--action);
		font-weight: 600;
	}
	.sols {
		margin: 0 0 var(--s-2);
		padding-left: var(--s-5);
	}
	.sols li {
		padding: 2px 0;
	}
	.rot {
		color: var(--action);
		margin-right: 6px;
	}
	.placeholder {
		min-height: 160px;
		display: grid;
		align-content: center;
	}
	.sum {
		padding: var(--s-5);
		display: grid;
		gap: var(--s-4);
	}
	.sum__row {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
	}
	.sum__row div {
		display: grid;
	}
	.v {
		font-size: 20px;
		font-weight: 500;
	}
	.dist {
		display: grid;
		grid-template-columns: repeat(7, 1fr);
		gap: 6px;
		height: 96px;
		align-items: end;
	}
	.bar {
		display: grid;
		grid-template-rows: 1fr auto;
		height: 100%;
		align-items: end;
		justify-items: center;
		gap: 4px;
	}
	.b {
		width: 100%;
		min-height: 2px;
		border-radius: 4px 4px 0 0;
		background: var(--action);
		opacity: 0.85;
	}
	@media (max-width: 1023px) {
		.grid {
			grid-template-columns: minmax(0, 1fr);
		}
	}
	@media (max-width: 639px) {
		/* all seven choices stay in view instead of scrolling off the edge */
		.colors {
			display: grid;
			grid-template-columns: repeat(3, 1fr);
			width: 100%;
		}
		.colors button {
			justify-content: center;
		}
		.colors button:last-child {
			grid-column: 1 / -1;
		}
		.scr__tools .spacer {
			display: none;
		}
		.scr__tools .btn {
			flex: 1 1 auto;
			justify-content: center;
		}
	}
</style>
