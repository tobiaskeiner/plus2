<script lang="ts">
	import { pill } from '#lib/motion.ts';
	import { untrack, onMount } from 'svelte';
	import { page } from '$app/state';
	import Timer, { type TimerResult } from '#lib/components/Timer.svelte';
	import CaseInfo from '#lib/components/CaseInfo.svelte';
	import MasteryBar from '#lib/components/MasteryBar.svelte';
	import Sparkline from '#lib/components/Sparkline.svelte';
	import { recentVsPrev, runProgress, statusCounts } from '#lib/insights.ts';
	import { caseScramble } from '#lib/cube/pools.ts';
	import { persist, send } from '#lib/sync.svelte.ts';
	import { algsFor, casesFor, findCase, type AlgCase } from '#lib/cube/algs.ts';
	import { SLOT_LABEL, SLOT_NAME, SLOTS, type Slot } from '#lib/cube/f2l.ts';
	import { targetFor } from '#lib/settings.ts';
	import { settings, updateSettings } from '#lib/state.svelte.ts';
	import { formatTime } from '#lib/stats.ts';
	import { GRADE_LABEL, newCard, pickNext, schedule, status, suggestGrade, type Card, type CardStatus, type Grade } from '#lib/srs.ts';
	import type { PageProps } from './$types';

	type Mode = 'random' | 'learn' | 'selected';
	interface CaseStat {
		case_id: string;
		count: number;
		best: number | null;
		avg: number | null;
		recent: number | null;
		last: (number | null)[];
	}

	let { data }: PageProps = $props();
	const set = $derived(data.set);
	const all = $derived(casesFor(set));
	const mode = $derived((page.url.searchParams.get('mode') as Mode) || 'random');

	const init = untrack(() => data);
	let cards = $state(new Map<string, Card>(init.cards.map((c) => [c.case_id, c])));
	let stats = $state(new Map<string, CaseStat>(init.stats.map((s) => [s.case_id, s])));

	let current = $state<{ c: AlgCase; scramble: string; slot?: Slot } | null>(null);
	let loading = $state(false);
	let peeked = $state(false);
	interface LastResult {
		c: AlgCase;
		scramble: string;
		slot?: Slot;
		timeMs: number | null;
		/** solved without the timer: no time, but not a DNF */
		untimed: boolean;
		suggested: Grade;
		graded: Grade | null;
		/** card before this attempt, so a grade can be changed afterwards */
		prevCard: Card | null;
		/** resolves to the stored attempt's id */
		attempt: Promise<number> | null;
	}
	let lastResult = $state<LastResult | null>(null);
	let history = $state<{ c: AlgCase; scramble: string; slot?: Slot; timeMs: number | null; untimed?: boolean }[]>([]);
	let awaitingGrade = $state(false);
	let recentIds: string[] = []; // cases shown, newest first
	/** this run (since the page or mode was opened) */
	let run = $state({ times: [] as number[], dnfs: 0, untimed: 0 });
	let runStart = $state.raw(new Map<string, CardStatus>());

	const selected = $derived(settings.selected[set]);
	const pool = $derived.by(() => {
		if (mode === 'selected') return all.filter((c) => selected.includes(c.id));
		if (mode === 'learn' && settings.learnPool === 'selected' && selected.length) return all.filter((c) => selected.includes(c.id));
		return all;
	});
	const target = $derived(targetFor(settings, set));
	const timed = $derived(settings.trainTimer);
	/** untimed Learn: the grade Space gives (peeking caps it at Hard, as with the timer) */
	const untimedGrade = $derived<Grade>(peeked ? 2 : 3);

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
	const mastery = $derived(statusCounts(pool.map((c) => c.id), cards));
	const progress = $derived(runProgress(runStart, cards));
	const runMean = $derived(run.times.length ? run.times.reduce((a, b) => a + b, 0) / run.times.length : null);
	const statusLabel: Record<CardStatus, string> = { new: 'New', learning: 'Learning', review: 'Known' };

	function chooseCase(): AlgCase | null {
		const ids = pool.map((c) => c.id);
		if (!ids.length) return null;
		if (mode === 'learn') return findCase(set, pickNext(ids, cards, recentIds, Date.now(), settings.maxLearning).id)!;
		const choices = ids.length > 1 ? ids.filter((id) => id !== recentIds[0]) : ids;
		return findCase(set, choices[Math.floor(Math.random() * choices.length)])!;
	}

	let nextSeq = 0;
	/** Load the next case, or a new scramble for `same`. */
	async function next(same?: AlgCase) {
		const c = same ?? chooseCase();
		const seq = ++nextSeq;
		peeked = false;
		if (!c) {
			current = null;
			loading = false;
			return;
		}
		if (!same) recentIds = [c.id, ...recentIds.filter((id) => id !== c.id)].slice(0, 5);
		loading = true;
		try {
			const opts = { randomPll: settings.ollRandomPll, slots: set === 'f2l' ? settings.f2lSlots : undefined };
			const r = await persist('scramble', () => caseScramble(set, c.id, opts));
			if (seq === nextSeq) current = { c, scramble: r.scramble, slot: r.slot }; // a later next() wins
		} finally {
			if (seq === nextSeq) loading = false;
		}
	}

	async function record(c: AlgCase, timeMs: number | null, grade: Grade | null, untimed = false): Promise<number> {
		const body = { caseId: c.id, mode, timeMs, grade, untimed, createdAt: Date.now() };
		const res = await send<{ id: number; card: Card | null; stats: CaseStat | null }>('result', 'POST', `/api/train/${set}`, body);
		if (res.stats) stats = new Map(stats).set(c.id, res.stats);
		return res.id;
	}

	/** F2L: turn a slot on or off (one always stays on); the current case is set up again if its slot went. */
	function toggleSlot(sl: Slot) {
		const on = settings.f2lSlots.includes(sl);
		if (on && settings.f2lSlots.length === 1) return;
		const f2lSlots = on ? settings.f2lSlots.filter((x) => x !== sl) : SLOTS.filter((x) => x === sl || settings.f2lSlots.includes(x));
		updateSettings({ f2lSlots });
		if (current && !awaitingGrade && current.slot && !f2lSlots.includes(current.slot)) next(current.c);
	}

	function onstop(r: TimerResult) {
		if (!current) return;
		const { c, scramble, slot } = current;
		const timeMs = r.penalty === 'dnf' ? null : r.timeMs;
		history = [{ c, scramble, slot, timeMs }, ...history].slice(0, 12);
		if (timeMs === null) run.dnfs++;
		else run.times.push(timeMs);
		if (mode === 'learn') {
			lastResult = { c, scramble, slot, timeMs, untimed: false, suggested: suggestGrade(timeMs, target, peeked), graded: null, prevCard: null, attempt: null };
			if (settings.autoGrade) grade(lastResult.suggested);
			else awaitingGrade = true;
		} else {
			lastResult = { c, scramble, slot, timeMs, untimed: false, suggested: 3, graded: null, prevCard: null, attempt: record(c, timeMs, null) };
			next();
		}
	}

	/** Without the timer: the case is solved; in Learn mode `g` is how it went. */
	function solvedUntimed(g?: Grade) {
		if (!current || loading || awaitingGrade) return;
		if (mode === 'learn' && !g) return;
		const { c, scramble, slot } = current;
		history = [{ c, scramble, slot, timeMs: null, untimed: true }, ...history].slice(0, 12);
		run.untimed++;
		if (mode === 'learn') {
			lastResult = { c, scramble, slot, timeMs: null, untimed: true, suggested: g!, graded: null, prevCard: null, attempt: null };
			grade(g!);
		} else {
			lastResult = { c, scramble, slot, timeMs: null, untimed: true, suggested: 3, graded: null, prevCard: null, attempt: record(c, null, null, true) };
			next();
		}
	}

	function grade(g: Grade, dnf = false) {
		if (!lastResult || lastResult.attempt) return;
		const c = lastResult.c;
		if (dnf) setLastTime(null);
		// optimistic local schedule; server stores the same
		const prevCard = cards.get(c.id) ?? newCard(c.id);
		cards = new Map(cards).set(c.id, schedule(prevCard, g));
		lastResult.graded = g;
		lastResult.prevCard = prevCard;
		lastResult.attempt = record(c, lastResult.timeMs, g, lastResult.untimed);
		awaitingGrade = false;
		next();
	}

	function setLastTime(t: number | null) {
		if (!lastResult) return;
		if (t === null && lastResult.timeMs !== null) {
			const i = run.times.lastIndexOf(lastResult.timeMs);
			if (i >= 0) run.times.splice(i, 1);
			run.dnfs++;
		} else if (t === null && lastResult.untimed) {
			run.untimed--;
			run.dnfs++;
		}
		lastResult.timeMs = t;
		lastResult.untimed = false;
		if (history[0]?.c === lastResult.c) {
			history[0].timeMs = t;
			history[0].untimed = false;
		}
	}

	/** Change the last, already stored attempt: drop its time and/or give it another grade. */
	async function amend(patch: { dnf?: boolean; grade?: Grade }) {
		const lr = lastResult;
		if (!lr?.attempt) return;
		if (patch.dnf) setLastTime(null);
		if (patch.grade && lr.graded && lr.prevCard) {
			cards = new Map(cards).set(lr.c.id, schedule(lr.prevCard, patch.grade));
			lr.graded = patch.grade;
		}
		const id = await lr.attempt;
		const res = await send<{ stats: CaseStat | null }>('result', 'PATCH', `/api/train/${set}`, { id, ...patch });
		if (res.stats) stats = new Map(stats).set(lr.c.id, res.stats);
	}

	/** The solve went wrong: no time, and in Learn mode the case comes back soon. */
	function markWrong() {
		if (!lastResult) return;
		if (awaitingGrade) grade(1, true);
		else if (lastResult.attempt) amend(lastResult.graded ? { dnf: true, grade: 1 } : { dnf: true });
	}
	const canMarkWrong = $derived(
		!!lastResult &&
			(awaitingGrade ||
				(!!lastResult.attempt && (lastResult.timeMs !== null || lastResult.untimed || (!!lastResult.graded && lastResult.graded > 1))))
	);

	function dontKnow() {
		if (!current || awaitingGrade) return;
		const { c, scramble, slot } = current;
		history = [{ c, scramble, slot, timeMs: null }, ...history].slice(0, 12);
		run.dnfs++;
		lastResult = { c, scramble, slot, timeMs: null, untimed: false, suggested: 1, graded: null, prevCard: null, attempt: null };
		if (settings.autoGrade) grade(1);
		else awaitingGrade = true;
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
			recentIds = [];
			run = { times: [], dnfs: 0, untimed: 0 };
			runStart = new Map([...cards].map(([id, c]) => [id, status(c)]));
			next();
		});
	});

	onMount(() => {
		const key = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement;
			if (['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
			if (document.documentElement.dataset.timing === 'true') return;
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			if (e.key.toLowerCase() === 'd' && canMarkWrong) {
				markWrong();
				return;
			}
			if (awaitingGrade) {
				if (['1', '2', '3', '4'].includes(e.key)) grade(+e.key as Grade);
				else if (e.code === 'Space' || e.key === 'Enter') {
					e.preventDefault();
					if (lastResult) grade(lastResult.suggested);
				}
				return;
			}
			if (!timed && current && !loading) {
				if (mode === 'learn' && ['1', '2', '3', '4'].includes(e.key)) {
					solvedUntimed(+e.key as Grade);
					return;
				}
				if (e.code === 'Space' || e.key === 'Enter') {
					e.preventDefault();
					solvedUntimed(mode === 'learn' ? untimedGrade : undefined);
					return;
				}
			}
			if (mode === 'learn' && lastResult?.graded && ['1', '2', '3', '4'].includes(e.key) && +e.key !== lastResult.graded) {
				amend({ grade: +e.key as Grade });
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
			<nav use:pill class="segmented" aria-label="Mode">
				<a href={setMode('random')} aria-current={mode === 'random' ? 'page' : undefined}>Random</a>
				<a href={setMode('learn')} aria-current={mode === 'learn' ? 'page' : undefined}>Learn</a>
				<a href={setMode('selected')} aria-current={mode === 'selected' ? 'page' : undefined}>Selected · {selected.length}</a>
			</nav>
			<a class="btn btn--secondary btn--sm" href="/train/{set}/stats">Times and progress</a>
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
					<div class="case-card__text" aria-live="polite">
						<p class="label">Scramble{current?.slot ? ` · ${SLOT_NAME[current.slot]} slot` : ''}{loading ? ' · loading' : ''}</p>
						<p class="scramble">{current?.scramble ?? ' '}</p>
						{#if mode === 'learn' && current && peeked && !awaitingGrade}
							<p class="peek alg"><strong>{current.c.name}:</strong> {algsFor(current.c, current.slot)[0]}</p>
						{/if}
					</div>
				</div>

				<div class="toolbar fade-when-timing">
					{#if set === 'f2l'}
						<div class="slots" role="group" aria-label="Slots to practise">
							<span class="label" aria-hidden="true">Slots</span>
							<div class="segmented">
								{#each SLOTS as sl (sl)}
									<button aria-pressed={settings.f2lSlots.includes(sl)} onclick={() => toggleSlot(sl)} title="{SLOT_LABEL[sl]} slot">
										<span aria-hidden="true">{sl}</span><span class="sr-only">{SLOT_LABEL[sl]}</span>
									</button>
								{/each}
							</div>
						</div>
					{/if}
					<span class="spacer"></span>
					{#if mode === 'learn'}
						<button class="btn btn--secondary btn--sm" onclick={() => (peeked = true)} disabled={peeked || awaitingGrade}>Show alg <kbd>H</kbd></button>
						<button class="btn btn--secondary btn--sm" onclick={dontKnow} disabled={awaitingGrade}>I don't know it</button>
					{:else}
						<button class="btn btn--secondary btn--sm" onclick={() => next()} disabled={loading}>Skip <kbd>N</kbd></button>
					{/if}
				</div>

				{#if !timed}
					<div class="untimed" aria-label="Solve without the timer">
						{#if mode === 'learn'}
							<p class="untimed__q">Solved it? Say how it went.</p>
							<div class="grades">
								{#each [1, 2, 3, 4] as const as g (g)}
									<button
										class="btn {g === untimedGrade ? 'btn--primary' : 'btn--secondary'}"
										onclick={() => solvedUntimed(g)}
										disabled={awaitingGrade || !current || loading}
									>
										{GRADE_LABEL[g]} <kbd>{g}</kbd>
									</button>
								{/each}
							</div>
							<p class="label untimed__hint">
								<span class="fine"><kbd>Space</kbd> gives {GRADE_LABEL[untimedGrade]}</span><span class="coarse">No timer: grade each case yourself</span>
							</p>
						{:else}
							<p class="untimed__q">Solve the case at your own pace.</p>
							<button class="btn btn--primary untimed__done" onclick={() => solvedUntimed()} disabled={!current || loading}>
								Solved, next case <kbd>Space</kbd>
							</button>
						{/if}
					</div>
				{:else}
				<Timer
					size="lg"
					holdMs={settings.holdMs}
					inspection={false}
					display={settings.timerDisplay}
					enabled={!awaitingGrade && !!current && !loading}
					shown={lastResult ? (lastResult.timeMs ?? 0) : null}
					shownPenalty={lastResult && lastResult.timeMs === null ? 'dnf' : 'none'}
					{onstop}
				/>
				{/if}

				{#if canMarkWrong && !awaitingGrade}
					<button class="btn btn--secondary btn--sm wrong wrong-inline" onclick={markWrong}>Solved it wrong · DNF</button>
				{/if}

				{#if mode === 'learn' && awaitingGrade && lastResult}
					<div class="grade-inline panel">
						<p><strong>{lastResult.c.name}</strong> <span class="alg">{algsFor(lastResult.c, lastResult.slot)[0]}</span></p>
						<div class="grades">
							{#each [1, 2, 3, 4] as const as g (g)}
								<button class="btn btn--sm {g === lastResult.suggested ? 'btn--primary' : 'btn--secondary'}" onclick={() => grade(g)}>{GRADE_LABEL[g]}</button>
							{/each}
						</div>
						<button class="btn btn--secondary btn--sm wrong" onclick={markWrong}>Solved it wrong · DNF</button>
					</div>
				{/if}
			</section>

			<aside class="side fade-when-timing" aria-label="Result">
				{#if mode === 'learn'}
					<div class="progress panel" data-enter="3">
						<div class="progress__head">
							<p><span class="mono progress__n">{mastery.review}</span> <span class="muted">of {pool.length} known</span></p>
							<div use:pill class="segmented pool" role="group" aria-label="Learn from">
								<button aria-pressed={settings.learnPool === 'all'} onclick={() => updateSettings({ learnPool: 'all' })}>All</button>
								<button
									aria-pressed={settings.learnPool === 'selected'}
									onclick={() => updateSettings({ learnPool: 'selected' })}
									disabled={!selected.length}
									title={selected.length ? undefined : 'No cases selected yet'}>Selected · {selected.length}</button
								>
							</div>
						</div>
						<p class="label">{counts.due ? `${counts.due} due now` : 'Nothing due'}</p>
						<MasteryBar counts={mastery} />
						<ul class="case-map" aria-label="Cases by status">
							{#each pool as c (c.id)}
								{@const st = status(cards.get(c.id))}
								{@const rec = stats.get(c.id)?.recent}
								{@const isLast = lastResult?.c.id === c.id}
								<li
									data-tone={st}
									class:last={isLast}
									class:moved={isLast && !!lastResult?.prevCard && status(lastResult.prevCard) !== st}
									title="{c.name} · {statusLabel[st]}{rec ? ` · ${formatTime(rec)}` : ''}{isLast ? ' · just solved' : ''}"
								>
									<span class="sr-only">{c.name}: {statusLabel[st]}{isLast ? ', just solved' : ''}</span>
								</li>
							{/each}
						</ul>
						<dl class="run">
							<div><dt class="label">This run</dt><dd class="mono">{run.times.length + run.dnfs + run.untimed}</dd></div>
							<div><dt class="label">Mean</dt><dd class="mono">{formatTime(runMean)}</dd></div>
							<div><dt class="label">Started</dt><dd class="mono">{progress.started.length}</dd></div>
							<div><dt class="label">Now known</dt><dd class="mono" class:up={progress.mastered.length}>{progress.mastered.length}</dd></div>
						</dl>
					</div>
				{/if}

				{#if lastResult}
					{@const st = statFor(lastResult.c.id)}
					<div class="panel result">
						<div class="result__head">
							<span class="label">Last case</span>
							<span class="mono time">{lastResult.untimed ? 'no timer' : lastResult.timeMs === null ? 'not solved' : formatTime(lastResult.timeMs)}</span>
						</div>
						<!-- the grade comes first: it is what the next step waits for, so it must not sit below the fold -->
						{#if mode === 'learn' && (awaitingGrade || lastResult.graded)}
							<div class="grade-block">
								{#if awaitingGrade}
									<p class="label grade-q">How did it go? Target {formatTime(target)} s</p>
									<div class="grades">
										{#each [1, 2, 3, 4] as const as g (g)}
											<button class="btn btn--sm {g === lastResult.suggested ? 'btn--primary' : 'btn--secondary'}" onclick={() => grade(g)}>
												{GRADE_LABEL[g]} <kbd>{g}</kbd>
											</button>
										{/each}
									</div>
									<button class="btn btn--secondary btn--sm wrong" onclick={markWrong}>Solved it wrong · DNF <kbd>D</kbd></button>
									<p class="label">Space accepts the highlighted grade</p>
								{:else if lastResult.graded}
									<div class="graded">
										<p class="label">
											{lastResult.timeMs === null && lastResult.graded === 1 ? 'Marked wrong' : `Graded ${GRADE_LABEL[lastResult.graded]}`}, {dueText(cards.get(lastResult.c.id))}
										</p>
										<div use:pill class="segmented regrade" role="group" aria-label="Change grade">
											{#each [1, 2, 3, 4] as const as g (g)}
												<button aria-pressed={lastResult.graded === g} onclick={() => lastResult?.graded !== g && amend({ grade: g })}>
													{GRADE_LABEL[g]} <kbd>{g}</kbd>
												</button>
											{/each}
										</div>
									</div>
								{/if}
							</div>
						{/if}
						<div class="last-scramble">
							<p class="label">Scramble</p>
							<p class="scramble scramble--sm">{lastResult.scramble}</p>
						</div>
						<CaseInfo c={lastResult.c} slot={lastResult.slot} size={120} />
						<dl class="mini">
							<div><dt class="label">Best</dt><dd class="mono">{formatTime(st?.best)}</dd></div>
							<div><dt class="label">Last 5</dt><dd class="mono">{formatTime(st?.recent)}</dd></div>
							<div><dt class="label">Attempts</dt><dd class="mono">{st?.count ?? 0}</dd></div>
						</dl>
						{#if st && st.last.length > 1}
							{@const tr = recentVsPrev(st.last)}
							<div class="trend">
								<Sparkline times={st.last} width={160} height={36} target={target} label="{lastResult.c.name}, last {st.last.length} attempts" />
								<p class="trend__text">
									{#if tr.delta === null}
										<span class="muted">Trend after 6 solved attempts</span>
									{:else if Math.abs(tr.delta) < 50}
										<span class="muted">Steady against the 5 before</span>
									{:else}
										<span class="mono" class:up={tr.delta < 0} class:down={tr.delta > 0}>{tr.delta < 0 ? '−' : '+'}{formatTime(Math.abs(tr.delta))} s</span>
										<span class="muted">against the 5 before</span>
									{/if}
								</p>
							</div>
						{/if}
						{#if canMarkWrong && !awaitingGrade}
							<button class="btn btn--secondary btn--sm wrong" onclick={markWrong}>Solved it wrong · DNF <kbd>D</kbd></button>
						{/if}
					</div>
				{:else}
					<div class="panel result placeholder">
						<p class="muted">Solve the case. Its scramble, name, algorithms and note show up here.</p>
					</div>
				{/if}

				{#if history.length > 1}
					<div class="panel recent">
						<p class="label">This run</p>
						<ol>
							{#each history.slice(1) as h, i (i)}
								<li title={h.scramble}><span>{h.c.name}</span><span class="mono">{h.untimed ? 'done' : h.timeMs === null ? '–' : formatTime(h.timeMs)}</span></li>
							{/each}
						</ol>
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
	.case-card__text {
		min-width: 0;
		display: grid;
		gap: var(--s-1);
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
	.untimed {
		display: grid;
		justify-items: center;
		align-content: center;
		gap: var(--s-4);
		min-height: 220px;
		padding: var(--s-5) 0;
	}
	.untimed__q {
		font-size: var(--t-h3);
		font-weight: 500;
		text-align: center;
	}
	.untimed .grades {
		width: min(100%, 520px);
	}
	.untimed .grades .btn {
		height: 52px;
	}
	.untimed__done {
		min-width: 200px;
	}
	.untimed__done kbd,
	.untimed .btn--primary kbd {
		background: transparent;
		color: inherit;
		border-color: color-mix(in oklab, currentColor 40%, transparent);
	}
	.untimed__hint .coarse {
		display: none;
	}
	@media (pointer: coarse) {
		.untimed__hint .fine {
			display: none;
		}
		.untimed__hint .coarse {
			display: inline;
		}
	}
	.slots {
		display: flex;
		align-items: center;
		gap: var(--s-2);
	}
	.side {
		display: grid;
		gap: var(--s-4);
	}
	.progress {
		padding: var(--s-4) var(--s-5) var(--s-5);
		display: grid;
		gap: var(--s-3);
	}
	.progress__head {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: var(--s-3);
	}
	.progress__n {
		font-size: var(--t-stat);
		font-weight: 500;
		letter-spacing: -0.03em;
	}
	.case-map {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(14px, 1fr));
		gap: 3px;
	}
	.case-map li {
		aspect-ratio: 1;
		border-radius: 3px;
		background: color-mix(in oklab, var(--ink) 12%, transparent);
		transition: background-color 300ms var(--ease);
	}
	.case-map li[data-tone='learning'] {
		background: var(--p-warn);
	}
	.case-map li[data-tone='review'] {
		background: var(--p-ready);
	}
	/* the case just solved, so its new status can be read off right after grading */
	.case-map li.last {
		outline: 2px solid var(--action);
		outline-offset: 1px;
	}
	/* its status changed with this grade: one short pop as the colour moves */
	.case-map li.moved {
		position: relative;
		z-index: 1;
		animation: case-moved 420ms var(--ease);
	}
	@keyframes case-moved {
		40% {
			transform: scale(1.35);
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.case-map li {
			transition: none;
		}
		.case-map li.moved {
			animation: none;
		}
	}
	.run {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		margin: 0;
		padding-top: var(--s-3);
		border-top: 1px solid var(--line);
	}
	.run dd {
		margin: 2px 0 0;
		font-size: 17px;
	}
	.up {
		color: var(--p-ready);
	}
	.down {
		color: var(--p-hold);
	}
	.trend {
		display: flex;
		align-items: center;
		gap: var(--s-4);
		margin-top: calc(-1 * var(--s-1));
	}
	.trend__text {
		font-size: var(--t-small);
		display: grid;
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
	.grade-block {
		display: grid;
		gap: var(--s-3);
		padding-bottom: var(--s-4);
		border-bottom: 1px solid var(--line);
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
	.wrong {
		justify-self: start;
	}
	.graded {
		display: grid;
		gap: var(--s-2);
	}
	.regrade {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
	}
	.regrade button {
		justify-content: center;
		height: 44px;
		padding: 0 var(--s-2);
	}
	.regrade kbd {
		margin-left: 2px;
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
	.progress__head .pool {
		flex: none;
	}
	.scramble--sm {
		font-size: 15px;
	}
	.last-scramble {
		display: grid;
		gap: var(--s-1);
		padding-bottom: var(--s-3);
		border-bottom: 1px solid var(--line);
	}
	.empty {
		padding: var(--s-7) var(--s-6);
		display: grid;
		gap: var(--s-4);
		justify-items: start;
	}
	.wrong-inline {
		display: none;
		width: fit-content;
		margin: var(--s-3) auto 0;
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
		.wrong-inline {
			display: flex;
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
