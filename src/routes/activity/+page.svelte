<script lang="ts">
	import { pill } from '#lib/motion.ts';
	import { onMount } from 'svelte';
	import {
		byDay,
		yearGrid,
		streaks,
		weekly,
		milestone,
		thirds,
		total,
		dayStart,
		addDays,
		weekStart,
		type ActivityEvent,
		type ActivityKind,
		type Milestone,
		lastWeekSoFar
	} from '#lib/activity.ts';
	import { effective, sessionBests, formatTime, RECORD_KEYS, RECORD_LABEL, type Best, type RecordKey } from '#lib/stats.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();

	// "today" is the browser's: the server may sit in another time zone
	let now = $state(Date.now());
	onMount(() => {
		now = Date.now();
		const t = setInterval(() => (now = Date.now()), 60_000);
		return () => clearInterval(t);
	});

	const events = $derived<ActivityEvent[]>([
		...data.solves.map((s) => ({ t: s.created_at, kind: 'solve' as const, ms: s.penalty === 'dnf' ? null : effective(s) })),
		...data.attempts.map((a) => ({ t: a.created_at, kind: 'train' as const, ms: a.time_ms })),
		...data.cross.map((c) => ({ t: c.created_at, kind: 'cross' as const, ms: c.time_ms }))
	]);
	const days = $derived(byDay(events));

	let filter = $state<ActivityKind | 'all'>('all');
	// a phone shows half a year, so the days stay big enough to read
	let narrow = $state(false);
	onMount(() => {
		const mq = matchMedia('(max-width: 639px)');
		const on = () => (narrow = mq.matches);
		on();
		mq.addEventListener('change', on);
		return () => mq.removeEventListener('change', on);
	});
	const span = $derived(narrow ? 26 : 53);
	const grid = $derived(yearGrid(days, now, filter, span));
	const spanName = $derived(narrow ? 'six months' : 'year');
	// when the grid is wider than the screen, show the newest weeks: today sits at the right edge
	let yearScroll = $state<HTMLElement>();
	$effect(() => {
		void span;
		if (yearScroll) yearScroll.scrollLeft = yearScroll.scrollWidth;
	});
	const streak = $derived(streaks(days, now));
	const weeks = $derived(weekly(days, now, 12));
	const thisWeek = $derived(weeks[weeks.length - 1]);
	const weekCount = (w: (typeof weeks)[number]) => total(w);
	// a week in progress is compared with last week up to the same weekday, not all of it
	const lastWeekToDate = $derived(lastWeekSoFar(days, now));
	const weekDelta = $derived(weekCount(thisWeek) - lastWeekToDate);
	const sameDay = $derived(new Date(now).toLocaleDateString('en', { weekday: 'long' }));

	const monthStart = $derived.by(() => {
		const d = new Date(now);
		return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
	});
	const monthMs = $derived(events.reduce((a, e) => (e.t >= monthStart && e.ms !== null ? a + e.ms : a), 0));

	// ---------- records ----------
	const sessionName = $derived(new Map(data.sessions.map((s) => [s.id, s.name])));
	const records = $derived.by(() => {
		const by = new Map<number, typeof data.solves>();
		for (const s of data.solves) {
			const l = by.get(s.session_id);
			if (l) l.push(s);
			else by.set(s.session_id, [s]);
		}
		const best: Partial<Record<RecordKey, Best & { session: number }>> = {};
		for (const [id, list] of by) {
			const b = sessionBests(list);
			for (const k of RECORD_KEYS) {
				const v = b[k];
				if (v && (!best[k] || v.value < best[k].value)) best[k] = { ...v, session: id };
			}
		}
		return RECORD_KEYS.map((k) => ({ key: k, label: RECORD_LABEL[k], best: best[k] ?? null }));
	});

	// ---------- milestones ----------
	const solvedCount = $derived(data.solves.length);
	const milestones = $derived<Milestone[]>(
		[
			{ id: 'solves', title: 'Solves', tiers: [100, 500, 1000, 2500, 5000, 10000], value: solvedCount, unit: 'count' as const },
			{ id: 'streak', title: 'Longest streak', tiers: [3, 7, 14, 30, 100, 365], value: streak.longest, unit: 'days' as const },
			{ id: 'reps', title: 'Training reps', tiers: [100, 500, 1000, 2500, 5000], value: data.attempts.length, unit: 'count' as const },
			{
				id: 'single',
				title: 'Best single',
				tiers: [60_000, 30_000, 20_000, 15_000, 12_000, 10_000],
				value: records[0].best?.value ?? null,
				lower: true,
				unit: 'time' as const
			},
			{
				id: 'ao12',
				title: 'Best ao12',
				tiers: [60_000, 40_000, 30_000, 20_000, 15_000, 12_000],
				value: records.find((r) => r.key === 'ao12')?.best?.value ?? null,
				lower: true,
				unit: 'time' as const
			},
			{ id: 'cross', title: 'Crosses planned', tiers: [25, 100, 500, 1000], value: data.cross.length, unit: 'count' as const },
			...(['pll', 'oll', 'f2l'] as const).map((set) => ({
				id: set,
				title: `${set.toUpperCase()} cases known`,
				tiers: thirds(data.known[set].total),
				value: data.known[set].known,
				unit: 'cases' as const
			}))
		].map(milestone)
	);
	const rungsReached = $derived(milestones.reduce((a, m) => a + m.level, 0));
	const rungsTotal = $derived(milestones.reduce((a, m) => a + m.tiers.length, 0));

	function rung(m: Milestone, v: number) {
		if (m.unit === 'time') return `Sub-${Math.round(v / 1000)}`;
		if (m.unit === 'days') return `${v} days`;
		if (m.unit === 'cases') return `${v}`;
		return v.toLocaleString('en');
	}
	function standing(m: Milestone) {
		if (m.value === null) return 'Not set yet';
		if (m.unit === 'time') return formatTime(m.value);
		if (m.unit === 'days') return `${m.value} ${m.value === 1 ? 'day' : 'days'}`;
		if (m.unit === 'cases') return `${m.value} of ${m.tiers[m.tiers.length - 1]}`;
		return m.value.toLocaleString('en');
	}

	// ---------- formatting ----------
	const fmtDay = (t: number) => new Date(t).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
	const fmtDate = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
	const fmtMonth = (t: number) => new Date(t).toLocaleDateString('en-GB', { month: 'short' });
	const fmtShort = (t: number) => new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
	function fmtDuration(ms: number) {
		const min = Math.round(ms / 60_000);
		if (min < 60) return `${min} min`;
		const h = Math.floor(min / 60);
		return `${h} h ${String(min % 60).padStart(2, '0')} min`;
	}
	const plural = (n: number, one: string, many = one + 's') => `${n.toLocaleString('en')} ${n === 1 ? one : many}`;
	function describeDay(day: number) {
		const d = days.get(day);
		if (!total(d)) return `${fmtDay(day)} · nothing`;
		const parts = [];
		if (d!.solve) parts.push(plural(d!.solve, 'solve'));
		if (d!.train) parts.push(plural(d!.train, 'training rep'));
		if (d!.cross) parts.push(plural(d!.cross, 'cross', 'crosses'));
		return `${fmtDay(day)} · ${parts.join(', ')}`;
	}

	// ---------- heatmap ----------
	let hovered = $state<number | null>(null);
	const readout = $derived(describeDay(hovered ?? dayStart(now)));
	const FILTERS: { id: ActivityKind | 'all'; label: string }[] = [
		{ id: 'all', label: 'Everything' },
		{ id: 'solve', label: 'Solves' },
		{ id: 'train', label: 'Training' },
		{ id: 'cross', label: 'Cross' }
	];
	const weekdayRows = ['Mon', '', 'Wed', '', 'Fri', '', ''];

	// ---------- weekly bars ----------
	const weekMax = $derived(Math.max(1, ...weeks.map(weekCount)));
	const thisWeekStart = $derived(weekStart(now));
	const KIND_LABEL: Record<ActivityKind, string> = { solve: 'Solves', train: 'Training reps', cross: 'Crosses' };
</script>

<svelte:head>
	<title>Activity · plus2</title>
</svelte:head>

<div class="wrap page">
	<div class="page-head" data-enter>
		<div>
			<h1>Activity</h1>
			<p class="muted">
				{plural(grid.activeDays, 'day')} at the cube in the last {spanName}{#if filter !== 'all'}&nbsp;({FILTERS.find((f) => f.id === filter)?.label.toLowerCase()}){/if}.
			</p>
		</div>
	</div>

	<dl class="tiles" data-enter="2">
		<div class="panel tile tile--streak" data-live={streak.current > 0 || undefined}>
			<dt class="label">Current streak</dt>
			<dd>
				<span class="big tabular">{streak.current}</span>
				<span class="unit">{streak.current === 1 ? 'day' : 'days'}</span>
			</dd>
			<p class="sub">
				{#if streak.current > 0 && !streak.activeToday}
					Practise today to keep it going
				{:else if streak.longest > 0}
					Longest {plural(streak.longest, 'day')}
				{:else}
					Do a solve to start one
				{/if}
			</p>
		</div>
		<div class="panel tile">
			<dt class="label">This week</dt>
			<dd>
				<span class="big tabular">{weekCount(thisWeek).toLocaleString('en')}</span>
				<span class="unit">{weekCount(thisWeek) === 1 ? 'activity' : 'activities'}</span>
			</dd>
			<p class="sub">
				{#if lastWeekToDate === 0 && weekCount(thisWeek) === 0}
					Nothing by this point last week either
				{:else if weekDelta === 0}
					Same as last week by {sameDay}
				{:else}
					<span class="delta" data-up={weekDelta > 0 || undefined}>{weekDelta > 0 ? '+' : '−'}{Math.abs(weekDelta).toLocaleString('en')}</span>
					on last week by {sameDay}
				{/if}
			</p>
		</div>
		<div class="panel tile">
			<dt class="label">On the clock this month</dt>
			<dd>
				<span class="big tabular">{fmtDuration(monthMs)}</span>
			</dd>
			<p class="sub">Timed solves, cases and crosses</p>
		</div>
		<div class="panel tile">
			<dt class="label">All-time solves</dt>
			<dd>
				<span class="big tabular">{solvedCount.toLocaleString('en')}</span>
			</dd>
			<p class="sub">{plural(data.attempts.length, 'training rep')}, {plural(data.cross.length, 'cross', 'crosses')}</p>
		</div>
	</dl>

	<section class="panel year" aria-labelledby="year-h" data-enter="3">
		<div class="year__head">
			<h2 id="year-h" class="h3">The last {spanName}</h2>
			<div use:pill class="segmented" role="group" aria-label="Show">
				{#each FILTERS as f (f.id)}
					<button aria-pressed={filter === f.id} onclick={() => (filter = f.id)}>{f.label}</button>
				{/each}
			</div>
		</div>
		<div class="year__scroll" style:--weeks={span} bind:this={yearScroll}>
			<div class="heat" role="img" aria-label="{plural(grid.count, 'activity', 'activities')} on {plural(grid.activeDays, 'day')} in the last {spanName}">
				<div class="heat__months" aria-hidden="true">
					{#each grid.months as m (m.day)}
						<span style:grid-column={m.col + 1}>{fmtMonth(m.day)}</span>
					{/each}
				</div>
				<div class="heat__days" aria-hidden="true">
					{#each weekdayRows as d, i (i)}<span>{d}</span>{/each}
				</div>
				<div
					class="heat__grid"
					role="presentation"
					aria-hidden="true"
					onpointerover={(e) => (hovered = Number((e.target as HTMLElement).dataset.day) || null)}
					onpointerleave={() => (hovered = null)}
				>
					{#each grid.weeks as col, w (w)}
						{#each col as c, i (i)}
							{#if c}
								<span
									class="cell"
									data-level={c.level}
									data-today={c.day === dayStart(now) || undefined}
									style:grid-column={w + 1}
									style:--w={w}
									style:grid-row={i + 1}
									data-day={c.day}
									title={describeDay(c.day)}
								></span>
							{/if}
						{/each}
					{/each}
				</div>
			</div>
		</div>
		<div class="year__foot">
			<p class="readout tabular" aria-live="off">{readout}</p>
			<div class="legend" aria-hidden="true">
				<span>Less</span>
				{#each [0, 1, 2, 3, 4] as l (l)}<span class="cell" data-level={l}></span>{/each}
				<span>More</span>
			</div>
		</div>
	</section>

	<div class="cols">
		<section class="panel weeks" aria-labelledby="weeks-h">
			<div class="weeks__head">
				<h2 id="weeks-h" class="h3">Twelve weeks</h2>
				<ul class="key" aria-label="Colours">
					{#each ['solve', 'train', 'cross'] as const as k (k)}
						<li><span class="swatch" data-kind={k}></span>{KIND_LABEL[k]}</li>
					{/each}
				</ul>
			</div>
			<ol class="bars">
				{#each weeks as w, i (w.start)}
					<li
						class="bar"
						data-current={w.start === thisWeekStart || undefined}
						aria-label="Week of {fmtShort(w.start)}: {plural(w.solve, 'solve')}, {plural(w.train, 'training rep')}, {plural(w.cross, 'cross', 'crosses')}, {plural(
							w.activeDays,
							'active day'
						)}"
					>
						<span class="bar__stack" style:height="{(weekCount(w) / weekMax) * 100}%">
							{#each ['cross', 'train', 'solve'] as const as k (k)}
								{#if w[k]}<span class="seg" data-kind={k} style:flex-grow={w[k]}></span>{/if}
							{/each}
						</span>
						<span class="bar__label" aria-hidden="true">{i % 3 === 2 || i === weeks.length - 1 ? (w.start === thisWeekStart ? 'Now' : fmtShort(w.start)) : ''}</span>
					</li>
				{/each}
			</ol>
			<p class="weeks__foot muted">
				Busiest of the twelve: {plural(Math.max(...weeks.map(weekCount)), 'activity', 'activities')} · this week {plural(
					thisWeek.activeDays,
					'active day'
				)} of 7
			</p>
		</section>

		<section class="panel recs" aria-labelledby="recs-h">
			<h2 id="recs-h" class="h3">Personal records</h2>
			<ul class="recs__list">
				{#each records as r (r.key)}
					<li>
						<span class="recs__key">{r.label}</span>
						<span class="recs__time mono tabular" data-empty={!r.best || undefined}>{r.best ? formatTime(r.best.value) : '–'}</span>
						<span class="recs__when muted">
							{#if r.best}{fmtDate(r.best.at)} · {sessionName.get(r.best.session) ?? 'Deleted session'}{:else}Not set yet{/if}
						</span>
					</li>
				{/each}
			</ul>
			<a class="link small" href="/stats">See every session's statistics</a>
		</section>
	</div>

	<section class="ms" aria-labelledby="ms-h">
		<div class="ms__head">
			<h2 id="ms-h" class="h3">Milestones</h2>
			<p class="muted tabular">{rungsReached} of {rungsTotal} reached</p>
		</div>
		<ul class="ms__grid">
			{#each milestones as m (m.id)}
				<li class="panel ms__card" data-done={m.next === null || undefined}>
					<div class="ms__top">
						<h3 class="ms__title">{m.title}</h3>
						<ol class="ms__rungs" aria-label="{m.level} of {m.tiers.length} reached">
							{#each m.tiers as t, i (t)}
								<li data-reached={i < m.level || undefined} title={rung(m, t)}></li>
							{/each}
						</ol>
					</div>
					<p class="ms__value tabular" class:mono={m.unit === 'time'}>{standing(m)}</p>
					<div class="ms__bar" aria-hidden="true"><span style:width="{m.progress * 100}%"></span></div>
					<p class="ms__next muted">
						{#if m.next === null}
							Every rung reached
						{:else}
							Next: {rung(m, m.next)}{m.unit === 'cases' ? ' known' : ''}
						{/if}
					</p>
				</li>
			{/each}
		</ul>
	</section>
</div>

<style>
	.h3 {
		font-size: var(--t-h3);
	}
	.small {
		font-size: var(--t-small);
	}

	/* ---------- tiles ---------- */
	.tiles {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: var(--s-4);
		margin: 0 0 var(--s-4);
	}
	.tile {
		display: grid;
		align-content: start;
		gap: var(--s-1);
		padding: var(--s-4) var(--s-5) var(--s-5);
	}
	.tile dd {
		display: flex;
		align-items: baseline;
		gap: var(--s-2);
		margin: var(--s-1) 0 0;
	}
	.big {
		font-family: var(--font-display);
		font-size: clamp(28px, 1.4vw + 20px, 40px);
		font-weight: 500;
		letter-spacing: -0.04em;
		line-height: 1;
	}
	.unit {
		color: var(--muted);
		font-size: var(--t-small);
	}
	.sub {
		font-size: var(--t-small);
		color: var(--muted);
	}
	.tile--streak[data-live] .big {
		color: var(--action);
	}
	.delta {
		font-weight: 600;
		color: var(--ink);
	}
	.delta[data-up] {
		color: var(--p-ready);
	}

	/* ---------- year ---------- */
	.year {
		padding: var(--s-5);
	}
	.year__head,
	.weeks__head,
	.ms__head {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		margin-bottom: var(--s-4);
	}
	.year__scroll {
		overflow-x: auto;
		scrollbar-width: thin;
		padding-bottom: var(--s-1);
	}
	.heat {
		--cell: minmax(10px, 1fr);
		display: grid;
		grid-template-columns: 30px 1fr;
		grid-template-rows: auto auto;
		gap: 6px var(--s-2);
		min-width: 640px;
	}
	@media (max-width: 639px) {
		/* 26 weeks of 8px days with 2px gaps fit a 360px phone */
		.heat {
			--cell: minmax(8px, 1fr);
			min-width: 0;
		}
		.heat__months {
			column-gap: 2px;
		}
		.heat__grid {
			gap: 2px;
		}
		.heat__days {
			row-gap: 2px;
		}
	}
	.heat__months {
		grid-column: 2;
		display: grid;
		grid-template-columns: repeat(var(--weeks), var(--cell));
		column-gap: 3px;
		font-size: 12px;
		color: var(--muted);
		line-height: 1;
	}
	.heat__months span {
		white-space: nowrap;
	}
	.heat__days {
		grid-column: 1;
		grid-row: 2;
		display: grid;
		grid-template-rows: repeat(7, 1fr);
		row-gap: 3px;
		font-size: 11px;
		color: var(--muted);
		line-height: 1;
		align-items: center;
	}
	.heat__grid {
		grid-column: 2;
		grid-row: 2;
		display: grid;
		grid-template-columns: repeat(var(--weeks), var(--cell));
		grid-auto-rows: auto;
		gap: 3px;
	}
	.cell {
		display: block;
		aspect-ratio: 1;
		border-radius: 3px;
		background: color-mix(in oklab, var(--ink) 7%, transparent);
		transition: transform var(--m-out) var(--ease);
	}
	.cell[data-level='1'] {
		background: color-mix(in oklab, var(--action) 28%, var(--raised));
	}
	.cell[data-level='2'] {
		background: color-mix(in oklab, var(--action) 50%, var(--raised));
	}
	.cell[data-level='3'] {
		background: color-mix(in oklab, var(--action) 75%, var(--raised));
	}
	.cell[data-level='4'] {
		background: var(--action);
	}
	/* on load the practised days fill in, week by week, left to right */
	.heat__grid .cell:not([data-level='0']) {
		animation: cell-in 380ms calc(120ms + var(--w) * 9ms) var(--ease-enter) backwards;
	}
	@keyframes cell-in {
		from {
			opacity: 0;
			transform: scale(0.4);
		}
	}
	.heat__grid .cell[data-today] {
		outline: 1.5px solid var(--ink);
		outline-offset: 1px;
	}
	@media (hover: hover) {
		.heat__grid .cell:hover {
			transform: scale(1.35);
			transition-duration: var(--m-in);
		}
	}
	.year__foot {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		align-items: center;
		gap: var(--s-3);
		margin-top: var(--s-4);
		font-size: var(--t-small);
	}
	.readout {
		color: var(--ink);
	}
	.legend {
		display: inline-flex;
		align-items: center;
		gap: 4px;
		color: var(--muted);
		font-size: 12px;
	}
	.legend .cell {
		width: 11px;
	}
	.legend span:first-child {
		margin-right: 4px;
	}
	.legend span:last-child {
		margin-left: 4px;
	}

	/* ---------- weeks and records ---------- */
	.cols {
		display: grid;
		grid-template-columns: 3fr 2fr;
		gap: var(--s-4);
		margin-top: var(--s-4);
		align-items: stretch;
	}
	.weeks,
	.recs {
		padding: var(--s-5);
		display: flex;
		flex-direction: column;
	}
	.key {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-4);
		list-style: none;
		margin: 0;
		padding: 0;
		font-size: var(--t-label);
		color: var(--muted);
	}
	.key li {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.swatch {
		width: 10px;
		height: 10px;
		border-radius: 3px;
	}
	[data-kind='solve'] {
		background: var(--viz-1);
	}
	[data-kind='train'] {
		background: var(--viz-2);
	}
	[data-kind='cross'] {
		background: color-mix(in oklab, var(--ink) 45%, var(--raised));
	}
	.bars {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(12, 1fr);
		gap: var(--s-2);
		list-style: none;
		margin: 0;
		padding: 0;
		min-height: 200px;
	}
	.bar {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: 1fr 20px;
		gap: var(--s-2);
		min-width: 0;
	}
	.bar__stack {
		align-self: end;
		display: flex;
		flex-direction: column;
		gap: 2px;
		min-height: 0;
		border-radius: 4px;
		overflow: hidden;
		background: color-mix(in oklab, var(--ink) 7%, transparent);
		transition: opacity var(--m-out) var(--ease);
	}
	.bar__stack:empty {
		height: 3px !important;
	}
	.seg {
		flex-basis: 0;
		min-height: 2px;
	}
	.bar:not([data-current]) .seg {
		opacity: 0.82;
	}
	@media (hover: hover) {
		.bar:hover .seg {
			opacity: 1;
		}
	}
	.bar__label {
		font-size: 11px;
		color: var(--muted);
		white-space: nowrap;
		text-align: center;
		overflow: visible;
		justify-self: center;
	}
	.bar[data-current] .bar__label {
		color: var(--ink);
		font-weight: 600;
	}
	.weeks__foot {
		margin-top: var(--s-4);
		font-size: var(--t-small);
	}
	.recs__list {
		list-style: none;
		margin: 0 0 var(--s-4);
		padding: 0;
		flex: 1;
	}
	.recs__list li {
		display: grid;
		grid-template-columns: 4.5em 1fr;
		grid-template-areas: 'key time' 'key when';
		column-gap: var(--s-4);
		padding: var(--s-3) 0;
		border-bottom: 1px solid var(--line);
	}
	.recs__list li:first-child {
		padding-top: 0;
	}
	.recs__key {
		grid-area: key;
		font-size: var(--t-small);
		color: var(--muted);
		padding-top: 4px;
	}
	.recs__time {
		grid-area: time;
		font-size: 22px;
		font-weight: 500;
		letter-spacing: -0.03em;
		line-height: 1.2;
	}
	.recs__time[data-empty] {
		color: var(--muted);
	}
	.recs__when {
		grid-area: when;
		font-size: var(--t-label);
	}
	.recs h2 {
		margin-bottom: var(--s-4);
	}
	.recs .link {
		align-self: start;
	}

	/* ---------- milestones ---------- */
	.ms {
		margin-top: var(--s-7);
	}
	.ms__head {
		align-items: baseline;
	}
	.ms__grid {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--s-4);
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.ms__card {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-4) var(--s-5) var(--s-5);
	}
	.ms__top {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
	}
	.ms__title {
		font-family: var(--font-text);
		font-size: var(--t-small);
		font-weight: 500;
		letter-spacing: 0;
		color: var(--muted);
	}
	.ms__rungs {
		display: flex;
		gap: 3px;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.ms__rungs li {
		width: 10px;
		height: 10px;
		border-radius: 3px;
		background: color-mix(in oklab, var(--ink) 10%, transparent);
	}
	.ms__rungs li[data-reached] {
		background: var(--action);
	}
	.ms__value {
		font-size: 22px;
		font-weight: 500;
		letter-spacing: -0.03em;
		line-height: 1.2;
	}
	.ms__bar {
		height: 6px;
		border-radius: 999px;
		background: color-mix(in oklab, var(--ink) 8%, transparent);
		overflow: hidden;
	}
	.ms__bar span {
		display: block;
		height: 100%;
		border-radius: inherit;
		background: var(--action);
		transform-origin: left;
		animation: fill 700ms 200ms var(--ease-enter) both;
	}
	.ms__card[data-done] .ms__bar span {
		background: var(--p-ready);
	}
	.ms__next {
		font-size: var(--t-label);
	}
	@keyframes fill {
		from {
			transform: scaleX(0);
		}
	}

	@media (max-width: 1023px) {
		.tiles {
			grid-template-columns: repeat(2, 1fr);
		}
		.cols {
			grid-template-columns: 1fr;
		}
		.ms__grid {
			grid-template-columns: repeat(2, 1fr);
		}
	}
	@media (max-width: 639px) {
		.ms__grid {
			gap: var(--s-3);
		}
		.ms__card {
			padding: var(--s-3) var(--s-4) var(--s-4);
		}
		.ms__top {
			flex-direction: column;
			align-items: flex-start;
			gap: var(--s-2);
		}
		.ms__value {
			font-size: 19px;
		}
		.year__head .segmented {
			width: 100%;
		}
		.year__head .segmented button {
			flex: 1;
			justify-content: center;
			padding: 0 var(--s-2);
		}
		.tile {
			padding: var(--s-3) var(--s-4) var(--s-4);
		}
		.year,
		.weeks,
		.recs {
			padding: var(--s-4);
		}
		.bars {
			gap: 4px;
			min-height: 160px;
		}
	}
</style>
