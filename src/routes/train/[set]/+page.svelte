<script lang="ts">
	import { untrack, onMount } from 'svelte';
	import { page } from '$app/state';
	import Timer, { type TimerResult } from '#lib/components/Timer.svelte';
	import LastLayer from '#lib/components/LastLayer.svelte';
	import CaseInfo from '#lib/components/CaseInfo.svelte';
	import { api, fetchScramble } from '#lib/api.ts';
	import { casesFor, findCase, type AlgCase } from '#lib/cube/algs.ts';
	import { caseStateCached } from '#lib/cube/cases.ts';
	import { settings, updateSettings } from '#lib/state.svelte.ts';
	import { formatTime } from '#lib/stats.ts';
	import { GRADE_LABEL, newCard, pickNext, schedule, status, suggestGrade, type Card, type Grade } from '#lib/srs.ts';
	import type { PageProps } from './$types';

	type Mode = 'random' | 'learn' | 'selected';
	interface CaseStat {
		case_id: string;
		count: number;
		best: number | null;
		avg: number | null;
		recent: number | null;
	}

	let { data }: PageProps = $props();
	const set = $derived(data.set);
	const all = $derived(casesFor(set));
	const mode = $derived((page.url.searchParams.get('mode') as Mode) || 'random');

	const init = untrack(() => data);
	let cards = $state(new Map<string, Card>(init.cards.map((c) => [c.case_id, c])));
	let stats = $state(new Map<string, CaseStat>(init.stats.map((s) => [s.case_id, s])));

	let current = $state<{ c: AlgCase; scramble: string } | null>(null);
	let loading = $state(false);
	let peeked = $state(false);
	let lastResult = $state<{ c: AlgCase; timeMs: number | null; suggested: Grade; graded: Grade | null } | null>(null);
	let history = $state<{ c: AlgCase; timeMs: number | null }[]>([]);
	let awaitingGrade = $state(false);
	let lastId: string | null = null;

	const selected = $derived(settings.selected[set]);
	const pool = $derived.by(() => {
		if (mode === 'selected') return all.filter((c) => selected.includes(c.id));
		if (mode === 'learn' && settings.learnPool === 'selected' && selected.length) return all.filter((c) => selected.includes(c.id));
		return all;
	});
	const target = $derived(set === 'oll' ? settings.ollTargetMs : settings.pllTargetMs);

	const counts = $derived.by(() => {
		const now = Date.now();
		let n = 0,
			l = 0,
			r = 0,
			due = 0;
		for (const c of pool) {
			const card = cards.get(c.id);
			const st = status(card);
			if (st === 'new') n++;
			else {
				if (st === 'learning') l++;
				else r++;
				if (card!.due <= now) due++;
			}
		}
		return { n, l, r, due };
	});

	function chooseCase(): AlgCase | null {
		const ids = pool.map((c) => c.id);
		if (!ids.length) return null;
		if (mode === 'learn') return findCase(set, pickNext(ids, cards, lastId, Date.now(), settings.maxLearning).id)!;
		const choices = ids.length > 1 ? ids.filter((id) => id !== lastId) : ids;
		return findCase(set, choices[Math.floor(Math.random() * choices.length)])!;
	}

	async function next() {
		const c = chooseCase();
		peeked = false;
		if (!c) {
			current = null;
			return;
		}
		lastId = c.id;
		loading = true;
		try {
			const r = await fetchScramble(set, c.id);
			current = { c, scramble: r.scramble };
		} finally {
			loading = false;
		}
	}

	async function record(c: AlgCase, timeMs: number | null, grade: Grade | null) {
		const res = await api.post<{ card: Card | null; stats: CaseStat | null }>(`/api/train/${set}`, {
			caseId: c.id,
			mode,
			timeMs,
			grade
		});
		if (res.stats) stats = new Map(stats).set(c.id, res.stats);
	}

	function onstop(r: TimerResult) {
		if (!current) return;
		const c = current.c;
		const timeMs = r.penalty === 'dnf' ? null : r.timeMs;
		history = [{ c, timeMs }, ...history].slice(0, 12);
		if (mode === 'learn') {
			lastResult = { c, timeMs, suggested: suggestGrade(timeMs, target, peeked), graded: null };
			awaitingGrade = true;
		} else {
			lastResult = { c, timeMs, suggested: 3, graded: null };
			record(c, timeMs, null);
			next();
		}
	}

	function grade(g: Grade) {
		if (!lastResult || !awaitingGrade) return;
		const c = lastResult.c;
		// optimistic local schedule; server stores the same
		const card = schedule(cards.get(c.id) ?? newCard(c.id), g);
		cards = new Map(cards).set(c.id, card);
		lastResult = { ...lastResult, graded: g };
		awaitingGrade = false;
		record(c, lastResult.timeMs, g);
		next();
	}

	function dontKnow() {
		if (!current || awaitingGrade) return;
		const c = current.c;
		history = [{ c, timeMs: null }, ...history].slice(0, 12);
		lastResult = { c, timeMs: null, suggested: 1, graded: null };
		awaitingGrade = true;
	}

	function setMode(m: Mode) {
		const u = new URL(page.url.href);
		u.searchParams.set('mode', m);
		return u.pathname + u.search;
	}

	// re-pick when mode or set changes
	$effect(() => {
		mode;
		set;
		untrack(() => {
			awaitingGrade = false;
			lastResult = null;
			history = [];
			lastId = null;
			next();
		});
	});

	onMount(() => {
		const key = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement;
			if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
			if (document.documentElement.dataset.timing === 'true') return;
			if (awaitingGrade) {
				if (['1', '2', '3', '4'].includes(e.key)) grade(+e.key as Grade);
				else if (e.code === 'Space' || e.key === 'Enter') {
					e.preventDefault();
					if (lastResult) grade(lastResult.suggested);
				}
				return;
			}
			if (mode === 'learn' && e.key.toLowerCase() === 'h') peeked = true;
			if (e.key.toLowerCase() === 'n' && mode !== 'learn') next();
		};
		window.addEventListener('keydown', key);
		return () => window.removeEventListener('keydown', key);
	});

	const statFor = (id: string) => stats.get(id);
	const dueText = (c: Card | undefined) => {
		if (!c) return '';
		const m = Math.round((c.due - Date.now()) / 60000);
		if (m < 1) return 'again in under a minute';
		if (m < 60) return `again in ${m} min`;
		if (m < 1440) return `again in ${Math.round(m / 60)} h`;
		return `again in ${Math.round(m / 1440)} d`;
	};
	const showDiagram = $derived(settings.showCase || peeked);
</script>

<svelte:head>
	<title>{set.toUpperCase()} trainer · plus2</title>
</svelte:head>

<div class="wrap page">
	<div class="page-head fade-when-timing" data-enter>
		<div>
			<h1>{set.toUpperCase()} trainer</h1>
			<p class="muted">
				{#if mode === 'random'}Random case, random angle. Solve it, the next one is ready.
				{:else if mode === 'learn'}Cases you miss come back sooner. Cases you know come back later.
				{:else}Random practice limited to the cases you picked.{/if}
			</p>
		</div>
		<div class="head-tools">
			<nav class="segmented" aria-label="Mode">
				<a href={setMode('random')} aria-current={mode === 'random' ? 'page' : undefined}>Random</a>
				<a href={setMode('learn')} aria-current={mode === 'learn' ? 'page' : undefined}>Learn</a>
				<a href={setMode('selected')} aria-current={mode === 'selected' ? 'page' : undefined}>Selected · {selected.length}</a>
			</nav>
			<a class="btn btn--secondary btn--sm" href="/algs/{set}">All {set.toUpperCase()} cases</a>
		</div>
	</div>

	{#if pool.length === 0}
		<div class="panel empty" data-enter="2">
			<h2>Pick the cases to practise</h2>
			<p class="muted measure">No {set.toUpperCase()} cases are selected yet. Choose a few in the case list, then come back here.</p>
			<a class="btn btn--primary" href="/algs/{set}">Choose {set.toUpperCase()} cases</a>
		</div>
	{:else}
		<div class="grid">
			<section class="solve-col" aria-label="Current case">
				<div class="panel case-card fade-when-timing" data-enter="2">
					<div class="case-card__diagram" aria-live="polite">
						{#if current && showDiagram}
							<LastLayer state={caseStateCached(current.c)} set={set} size={112} label="Current case" />
						{:else}
							<div class="hidden-case" aria-label="Case hidden">?</div>
						{/if}
					</div>
					<div class="case-card__text">
						<p class="label">Scramble{loading ? ' · loading' : ''}</p>
						<p class="scramble">{current?.scramble ?? ' '}</p>
						{#if mode === 'learn' && current && peeked && !awaitingGrade}
							<p class="peek alg"><strong>{current.c.name}:</strong> {current.c.algs[0]}</p>
						{/if}
					</div>
				</div>

				<div class="toolbar fade-when-timing">
					<label class="switch">
						<input type="checkbox" checked={settings.showCase} onchange={(e) => updateSettings({ showCase: e.currentTarget.checked })} />
						<span>Show case before solving</span>
					</label>
					<span class="spacer"></span>
					{#if mode === 'learn'}
						<button class="btn btn--secondary btn--sm" onclick={() => (peeked = true)} disabled={peeked || awaitingGrade}>Show alg <kbd>H</kbd></button>
						<button class="btn btn--secondary btn--sm" onclick={dontKnow} disabled={awaitingGrade}>I don't know it</button>
					{:else}
						<button class="btn btn--secondary btn--sm" onclick={next} disabled={loading}>Skip <kbd>N</kbd></button>
					{/if}
				</div>

				<Timer
					size="lg"
					holdMs={settings.holdMs}
					inspection={false}
					display={settings.timerDisplay}
					enabled={!awaitingGrade && !!current && !loading}
					shown={lastResult?.timeMs ?? null}
					shownPenalty={lastResult && lastResult.timeMs === null ? 'dnf' : 'none'}
					{onstop}
				/>

				{#if mode === 'learn' && awaitingGrade && lastResult}
					<div class="grade-inline panel">
						<p><strong>{lastResult.c.name}</strong> <span class="alg">{lastResult.c.algs[0]}</span></p>
						<div class="grades">
							{#each [1, 2, 3, 4] as const as g (g)}
								<button class="btn btn--sm {g === lastResult.suggested ? 'btn--primary' : 'btn--secondary'}" onclick={() => grade(g)}>{GRADE_LABEL[g]}</button>
							{/each}
						</div>
					</div>
				{/if}
			</section>

			<aside class="side fade-when-timing" aria-label="Result">
				{#if mode === 'learn'}
					<div class="counts panel" data-enter="3">
						<div><span class="mono">{counts.n}</span><span class="label">New</span></div>
						<div><span class="mono">{counts.l}</span><span class="label">Learning</span></div>
						<div><span class="mono">{counts.r}</span><span class="label">Known</span></div>
						<div><span class="mono">{counts.due}</span><span class="label">Due now</span></div>
					</div>
				{/if}

				{#if lastResult}
					{@const st = statFor(lastResult.c.id)}
					<div class="panel result">
						<div class="result__head">
							<span class="label">Last case</span>
							<span class="mono time">{lastResult.timeMs === null ? 'not solved' : formatTime(lastResult.timeMs)}</span>
						</div>
						<CaseInfo c={lastResult.c} size={120} />
						<dl class="mini">
							<div><dt class="label">Best</dt><dd class="mono">{formatTime(st?.best)}</dd></div>
							<div><dt class="label">Last 5</dt><dd class="mono">{formatTime(st?.recent)}</dd></div>
							<div><dt class="label">Attempts</dt><dd class="mono">{st?.count ?? 0}</dd></div>
						</dl>
						{#if mode === 'learn'}
							{#if awaitingGrade}
								<p class="label grade-q">How did it go? Target {formatTime(target)} s</p>
								<div class="grades">
									{#each [1, 2, 3, 4] as const as g (g)}
										<button class="btn btn--sm {g === lastResult.suggested ? 'btn--primary' : 'btn--secondary'}" onclick={() => grade(g)}>
											{GRADE_LABEL[g]} <kbd>{g}</kbd>
										</button>
									{/each}
								</div>
								<p class="label">Space accepts the highlighted grade</p>
							{:else if lastResult.graded}
								<p class="label">
									Graded {GRADE_LABEL[lastResult.graded]}, {dueText(cards.get(lastResult.c.id))}
								</p>
							{/if}
						{/if}
					</div>
				{:else}
					<div class="panel result placeholder">
						<p class="muted">Solve the case. Its name, algorithms and note show up here.</p>
					</div>
				{/if}

				{#if history.length > 1}
					<div class="panel recent">
						<p class="label">This run</p>
						<ol>
							{#each history.slice(1) as h, i (i)}
								<li><span>{h.c.name}</span><span class="mono">{h.timeMs === null ? '–' : formatTime(h.timeMs)}</span></li>
							{/each}
						</ol>
					</div>
				{/if}

				{#if mode === 'learn'}
					<div class="pool">
						<span class="label">Learn from</span>
						<div class="segmented">
							<button aria-pressed={settings.learnPool === 'all'} onclick={() => updateSettings({ learnPool: 'all' })}>All cases</button>
							<button aria-pressed={settings.learnPool === 'selected'} onclick={() => updateSettings({ learnPool: 'selected' })} disabled={!selected.length}>Selected</button>
						</div>
					</div>
				{/if}
			</aside>
		</div>
	{/if}
</div>

<style>
	.head-tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		align-items: center;
	}
	.grid {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 420px;
		gap: var(--s-6);
		align-items: start;
	}
	.case-card {
		display: flex;
		gap: var(--s-5);
		padding: var(--s-5);
		align-items: center;
	}
	.case-card__diagram {
		flex: none;
	}
	.case-card__text {
		min-width: 0;
		display: grid;
		gap: var(--s-1);
	}
	.hidden-case {
		width: 112px;
		height: 112px;
		display: grid;
		place-items: center;
		border-radius: var(--r-md);
		border: 1px dashed color-mix(in oklab, var(--ink) 30%, transparent);
		font: 500 32px var(--font-mono);
		color: var(--muted);
	}
	.peek {
		margin-top: var(--s-2);
		color: var(--ink);
	}
	.toolbar {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		align-items: center;
		margin-top: var(--s-3);
		font-size: 15px;
	}
	.toolbar kbd {
		margin-left: 2px;
	}
	.spacer {
		flex: 1;
	}
	.side {
		display: grid;
		gap: var(--s-4);
	}
	.counts {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		padding: var(--s-4);
		text-align: center;
	}
	.counts div {
		display: grid;
		gap: 2px;
	}
	.counts .mono {
		font-size: 22px;
		font-weight: 500;
	}
	.result {
		padding: var(--s-5);
		display: grid;
		gap: var(--s-4);
	}
	.result__head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	.result .time {
		font-size: 22px;
		font-weight: 500;
	}
	.placeholder {
		min-height: 160px;
		align-content: center;
	}
	.mini {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		margin: 0;
		padding-top: var(--s-3);
		border-top: 1px solid var(--line);
	}
	.mini dd {
		margin: 2px 0 0;
		font-size: 17px;
	}
	.grade-q {
		margin-bottom: calc(-1 * var(--s-2));
	}
	.grades {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: var(--s-2);
	}
	.grades .btn {
		padding: 0 var(--s-2);
	}
	.grades .btn--primary kbd {
		background: transparent;
		color: inherit;
		border-color: color-mix(in oklab, currentColor 40%, transparent);
	}
	.recent {
		padding: var(--s-4);
	}
	.recent ol {
		list-style: none;
		margin: var(--s-2) 0 0;
		padding: 0;
		font-size: 15px;
	}
	.recent li {
		display: flex;
		justify-content: space-between;
		padding: 6px 0;
		border-top: 1px solid var(--line);
	}
	.pool {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.empty {
		padding: var(--s-7) var(--s-6);
		display: grid;
		gap: var(--s-4);
		justify-items: start;
	}
	.grade-inline {
		display: none;
		padding: var(--s-4);
		gap: var(--s-3);
	}
	@media (max-width: 1023px) {
		.grid {
			grid-template-columns: 1fr;
		}
		.grade-inline {
			display: grid;
		}
	}
	@media (max-width: 639px) {
		.case-card {
			flex-direction: column;
			align-items: flex-start;
		}
		.grades {
			grid-template-columns: repeat(2, 1fr);
		}
	}
</style>
