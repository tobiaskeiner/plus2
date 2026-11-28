<script lang="ts">
	import { goto } from '$app/navigation';
	import LastLayer from '#lib/components/LastLayer.svelte';
	import MasteryBar from '#lib/components/MasteryBar.svelte';
	import Sparkline from '#lib/components/Sparkline.svelte';
	import DayChart from '#lib/components/DayChart.svelte';
	import { casesFor, OLL_GROUPS, PLL_GROUPS, type AlgCase } from '#lib/cube/algs.ts';
	import { caseStateCached } from '#lib/cube/cases.ts';
	import { caseInsights, dailyMeans, expectedTime, groupInsights, statusCounts, type CaseInsight } from '#lib/insights.ts';
	import { status, type Card, type CardStatus } from '#lib/srs.ts';
	import { settings, updateSettings } from '#lib/state.svelte.ts';
	import { formatTime } from '#lib/stats.ts';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const set = $derived(data.set);
	const SET = $derived(set.toUpperCase());
	const cases = $derived(casesFor(set));
	const groups = $derived(set === 'oll' ? OLL_GROUPS : PLL_GROUPS);
	const cards = $derived(new Map<string, Card>(data.cards.map((c) => [c.case_id, c])));
	const target = $derived(set === 'oll' ? settings.ollTargetMs : settings.pllTargetMs);

	type ModeF = 'all' | 'random' | 'learn' | 'selected';
	type Period = 'all' | '30' | '7';
	let modeF = $state<ModeF>('all');
	let period = $state<Period>('all');

	const attempts = $derived.by(() => {
		const since = period === 'all' ? 0 : Date.now() - Number(period) * 86_400_000;
		return data.attempts.filter((a) => a.created_at >= since && (modeF === 'all' || a.mode === modeF));
	});
	const ins = $derived(caseInsights(attempts));
	const days = $derived(dailyMeans(attempts));
	const practised = $derived(cases.filter((c) => ins.get(c.id)?.recent != null));
	const avg = $derived(practised.length ? practised.reduce((a, c) => a + ins.get(c.id)!.recent!, 0) / practised.length : null);
	const expected = $derived(expectedTime(cases, ins));
	const underTarget = $derived(practised.filter((c) => ins.get(c.id)!.recent! <= target).length);
	const dnfs = $derived(attempts.filter((a) => a.time_ms === null).length);
	const mastery = $derived(statusCounts(cases.map((c) => c.id), cards));
	const groupRows = $derived(groupInsights(groups, cases, ins, cards));
	const groupMax = $derived(Math.max(target, ...groupRows.map((g) => g.recent ?? 0)));

	/** Slowest against the target, DNFs counted as a miss. */
	const weakest = $derived(
		practised
			.map((c) => {
				const i = ins.get(c.id)!;
				return { c, i, score: i.recent! / target + (i.dnfs / i.tries) * 0.8 };
			})
			.sort((a, b) => b.score - a.score)
			.slice(0, 5)
	);

	function practise(ids: string[]) {
		updateSettings({ selected: { ...settings.selected, [set]: ids } });
		goto(`/train/${set}?mode=selected`);
	}

	// ---------- table ----------
	type Key = 'name' | 'status' | 'tries' | 'dnf' | 'best' | 'recent' | 'delta';
	let sortKey = $state<Key>('recent');
	let sortDir = $state<1 | -1>(-1);
	const rank: Record<CardStatus, number> = { new: 0, learning: 1, review: 2 };
	const val = (c: AlgCase, i: CaseInsight | undefined, k: Key): number | string | null => {
		switch (k) {
			case 'name':
				return c.name;
			case 'status':
				return rank[status(cards.get(c.id))];
			case 'tries':
				return i?.tries ?? 0;
			case 'dnf':
				return i ? i.dnfs / i.tries : null;
			case 'best':
				return i?.best ?? null;
			case 'recent':
				return i?.recent ?? null;
			case 'delta':
				return i?.delta ?? null;
		}
	};
	const rows = $derived(
		cases
			.map((c) => ({ c, i: ins.get(c.id) }))
			.sort((a, b) => {
				const va = val(a.c, a.i, sortKey);
				const vb = val(b.c, b.i, sortKey);
				// empty values always last
				if (va === null && vb === null) return 0;
				if (va === null) return 1;
				if (vb === null) return -1;
				if (typeof va === 'string') return va.localeCompare(vb as string) * sortDir;
				return ((va as number) - (vb as number)) * sortDir;
			})
	);
	function sortBy(k: Key) {
		if (sortKey === k) sortDir = sortDir === 1 ? -1 : 1;
		else {
			sortKey = k;
			sortDir = k === 'name' ? 1 : -1;
		}
	}
	const cols: { k: Key; label: string; num?: boolean }[] = [
		{ k: 'name', label: 'Case' },
		{ k: 'status', label: 'Status' },
		{ k: 'tries', label: 'Tries', num: true },
		{ k: 'dnf', label: 'DNF', num: true },
		{ k: 'best', label: 'Best', num: true },
		{ k: 'recent', label: 'Last 5', num: true },
		{ k: 'delta', label: 'Trend', num: true }
	];
	const statusLabel: Record<CardStatus, string> = { new: 'New', learning: 'Learning', review: 'Known' };
	const dayCount = $derived(days.length);
	const pct = (x: number) => `${Math.round(x * 100)}%`;
</script>

<svelte:head>
	<title>{SET} times and progress · plus2</title>
</svelte:head>

<div class="wrap page">
	<div class="page-head" data-enter>
		<div>
			<h1>{SET} times and progress</h1>
			<p class="muted">
				{#if attempts.length}
					{attempts.length} attempts on {dayCount} {dayCount === 1 ? 'day' : 'days'}, {practised.length} of {cases.length} cases timed.
				{:else}
					No attempts {period === 'all' && modeF === 'all' ? 'yet' : 'for this filter'}.
				{/if}
			</p>
		</div>
		<div class="head-tools">
			<div class="segmented" role="group" aria-label="Mode">
				{#each [['all', 'All modes'], ['random', 'Random'], ['learn', 'Learn'], ['selected', 'Selected']] as const as [k, l] (k)}
					<button aria-pressed={modeF === k} onclick={() => (modeF = k)}>{l}</button>
				{/each}
			</div>
			<div class="segmented" role="group" aria-label="Period">
				{#each [['all', 'All time'], ['30', '30 days'], ['7', '7 days']] as const as [k, l] (k)}
					<button aria-pressed={period === k} onclick={() => (period = k)}>{l}</button>
				{/each}
			</div>
			<a class="btn btn--primary btn--sm" href="/train/{set}?mode=learn">Open {SET} trainer</a>
		</div>
	</div>

	<dl class="tiles" data-enter="2">
		<div class="panel tile">
			<dt class="label">Average, last 5 per case</dt>
			<dd class="mono tabular">{formatTime(avg)}</dd>
			{#if set === 'pll' && expected.ms !== null}
				<p class="sub muted">{formatTime(expected.ms)} weighted by how often each PLL comes up</p>
			{:else}
				<p class="sub muted">Target {formatTime(target)} s</p>
			{/if}
		</div>
		<div class="panel tile">
			<dt class="label">At or under target</dt>
			<dd class="mono tabular">{underTarget}<span class="of">&nbsp;/&nbsp;{practised.length}</span></dd>
			<p class="sub muted">Timed cases at {formatTime(target)} s or faster</p>
		</div>
		<div class="panel tile">
			<dt class="label">Attempts</dt>
			<dd class="mono tabular">{attempts.length}</dd>
			<p class="sub muted">{dnfs ? `${dnfs} not solved, ${pct(dnfs / attempts.length)}` : 'None marked wrong'}</p>
		</div>
		<div class="panel tile">
			<dt class="label">Known</dt>
			<dd class="mono tabular">{mastery.review}<span class="of">&nbsp;/&nbsp;{cases.length}</span></dd>
			<MasteryBar counts={mastery} />
		</div>
	</dl>

	<section class="panel chart-card" aria-labelledby="trend-h" data-enter="3">
		<div class="sec-head">
			<h2 id="trend-h" class="h3">Mean time per practice day</h2>
			<span class="label">Dashed line: your target</span>
		</div>
		<DayChart {days} {target} />
	</section>

	<div class="cols">
		<section aria-labelledby="weak-h">
			<div class="sec-head">
				<h2 id="weak-h" class="h3">Slowest cases</h2>
				{#if weakest.length}
					<button class="btn btn--secondary btn--sm" onclick={() => practise(weakest.map((w) => w.c.id))}>Practise these {weakest.length}</button>
				{/if}
			</div>
			{#if weakest.length}
				<ol class="weak">
					{#each weakest as w (w.c.id)}
						<li class="card weak__row">
							<LastLayer state={caseStateCached(w.c)} set={w.c.set} size={48} label="{w.c.name} diagram" />
							<div class="weak__name">
								<strong>{w.c.name}</strong>
								<span class="label">{w.c.group}</span>
							</div>
							<Sparkline times={w.i.last} {target} width={96} height={28} label="{w.c.name}, last attempts" />
							<div class="weak__t">
								<span class="mono" class:over={w.i.recent! > target}>{formatTime(w.i.recent)}</span>
								{#if w.i.dnfs}<span class="label">{w.i.dnfs} DNF</span>{/if}
							</div>
						</li>
					{/each}
				</ol>
			{:else}
				<p class="muted panel pad">Time a few cases in the trainer and the slowest show up here.</p>
			{/if}
		</section>

		<section aria-labelledby="group-h">
			<div class="sec-head">
				<h2 id="group-h" class="h3">By group</h2>
				<span class="label">Last-5 mean · known</span>
			</div>
			<ul class="panel groups">
				{#each groupRows as g (g.group)}
					<li>
						<span class="g__name">{g.group}</span>
						<span class="g__bar" aria-hidden="true">
							{#if g.recent !== null}
								<i style="width:{(g.recent / groupMax) * 100}%" class:over={g.recent > target}></i>
							{/if}
							<b style="left:{(target / groupMax) * 100}%"></b>
						</span>
						<span class="mono g__t">{formatTime(g.recent)}</span>
						<span class="mono g__k muted">{g.known}/{g.total}</span>
					</li>
				{/each}
			</ul>
		</section>
	</div>

	<section class="all" aria-labelledby="all-h">
		<div class="sec-head">
			<h2 id="all-h" class="h3">Every case</h2>
			<span class="label">Select a column to sort</span>
		</div>
		<div class="panel table-wrap">
			<table>
				<thead>
					<tr>
						{#each cols as col (col.k)}
							<th scope="col" class:num={col.num} aria-sort={sortKey === col.k ? (sortDir === 1 ? 'ascending' : 'descending') : undefined}>
								<button class="sort" onclick={() => sortBy(col.k)}>
									{col.label}
									<span class="arrow" aria-hidden="true">{sortKey === col.k ? (sortDir === 1 ? '↑' : '↓') : ''}</span>
								</button>
							</th>
						{/each}
						<th scope="col" class="label spark-col">Last 20</th>
					</tr>
				</thead>
				<tbody>
					{#each rows as { c, i } (c.id)}
						{@const st = status(cards.get(c.id))}
						<tr>
							<th scope="row">
								<span class="case">
									<LastLayer state={caseStateCached(c)} set={c.set} size={40} label="{c.name} diagram" />
									<span>
										<span class="case__name">{c.name}</span>
										<span class="label">{c.group}</span>
									</span>
								</span>
							</th>
							<td><span class="pill" data-tone={st}>{statusLabel[st]}</span></td>
							<td class="num mono">{i?.tries ?? 0}</td>
							<td class="num mono">{i?.dnfs ? pct(i.dnfs / i.tries) : '–'}</td>
							<td class="num mono">{formatTime(i?.best)}</td>
							<td class="num mono" class:over={i?.recent != null && i.recent > target}>{formatTime(i?.recent)}</td>
							<td class="num mono">
								{#if i?.delta == null}
									<span class="muted">–</span>
								{:else if Math.abs(i.delta) < 50}
									<span class="muted">±0.0</span>
								{:else}
									<span class:up={i.delta < 0} class:down={i.delta > 0}>{i.delta < 0 ? '−' : '+'}{formatTime(Math.abs(i.delta))}</span>
								{/if}
							</td>
							<td class="spark-col"><Sparkline times={i?.last ?? []} {target} width={112} height={28} label="{c.name}, last attempts" /></td>
						</tr>
					{/each}
				</tbody>
			</table>
		</div>
		<p class="label foot">Trend compares the last 5 solved attempts with the 5 before. Red times are slower than your target, set in Settings.</p>
	</section>
</div>

<style>
	.head-tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		align-items: center;
	}
	.h3 {
		font-size: var(--t-h3);
	}
	.sec-head {
		display: flex;
		justify-content: space-between;
		align-items: center;
		gap: var(--s-3);
		min-height: var(--btn-h-sm);
		margin-bottom: var(--s-4);
	}
	.tiles {
		display: grid;
		grid-template-columns: repeat(4, 1fr);
		gap: var(--s-4);
		margin: 0 0 var(--s-4);
	}
	.tile {
		padding: var(--s-4) var(--s-5);
		display: grid;
		align-content: start;
		gap: var(--s-1);
	}
	.tile dd {
		margin: 0 0 var(--s-1);
		font-size: var(--t-stat);
		font-weight: 500;
		letter-spacing: -0.03em;
	}
	.of {
		font-size: 0.6em;
		color: var(--muted);
		letter-spacing: 0;
	}
	.sub {
		font-size: var(--t-small);
	}
	.chart-card {
		padding: var(--s-5);
	}
	.cols {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--s-5);
		margin-top: var(--s-7);
		align-items: start;
	}
	.pad {
		padding: var(--s-5);
	}
	.weak {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.weak__row {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr) auto 64px;
		align-items: center;
		gap: var(--s-4);
		padding: var(--s-2) var(--s-4);
	}
	.weak__name {
		display: grid;
		min-width: 0;
	}
	.weak__t {
		display: grid;
		justify-items: end;
	}
	.weak__t .mono {
		font-size: 17px;
		font-weight: 500;
	}
	.groups {
		list-style: none;
		margin: 0;
		padding: var(--s-2) var(--s-5);
	}
	.groups li {
		display: grid;
		grid-template-columns: 11.5em minmax(60px, 1fr) 3.6em 3em;
		align-items: center;
		gap: var(--s-3);
		padding: 9px 0;
		font-size: 15px;
	}
	.groups li + li {
		border-top: 1px solid var(--line);
	}
	.g__bar {
		position: relative;
		height: 8px;
		border-radius: 999px;
		background: color-mix(in oklab, var(--ink) 8%, transparent);
	}
	.g__bar i {
		position: absolute;
		inset: 0 auto 0 0;
		border-radius: 999px;
		background: var(--viz-1);
	}
	.g__bar i.over {
		background: var(--p-hold);
	}
	.g__bar b {
		position: absolute;
		top: -4px;
		bottom: -4px;
		width: 2px;
		margin-left: -1px;
		background: var(--ink);
		border-radius: 1px;
	}
	.g__t,
	.g__k {
		text-align: right;
	}
	.all {
		margin-top: var(--s-7);
	}
	.table-wrap {
		overflow-x: auto;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 15px;
		min-width: 760px;
	}
	th,
	td {
		padding: 8px var(--s-3);
		text-align: left;
		font-weight: 400;
		white-space: nowrap;
	}
	thead th {
		position: sticky;
		top: 0;
		background: var(--raised);
		border-bottom: 1px solid var(--line);
		padding-top: var(--s-2);
		padding-bottom: var(--s-2);
	}
	tbody tr + tr {
		border-top: 1px solid var(--line);
	}
	tbody tr {
		transition: background-color 120ms var(--ease);
	}
	@media (hover: hover) {
		tbody tr:hover {
			background: color-mix(in oklab, var(--ink) 4%, transparent);
		}
	}
	.num {
		text-align: right;
	}
	.sort {
		all: unset;
		cursor: pointer;
		display: inline-flex;
		align-items: center;
		gap: 4px;
		min-height: 36px;
		font: 500 var(--t-label) var(--font-text);
		color: var(--muted);
		transition: color 120ms var(--ease);
	}
	.sort:hover,
	[aria-sort] .sort {
		color: var(--ink);
	}
	.sort:focus-visible {
		outline: 2px solid var(--action);
		outline-offset: 2px;
		border-radius: 4px;
	}
	.arrow {
		width: 1ch;
	}
	.num .sort {
		flex-direction: row-reverse;
	}
	th.num .sort {
		justify-content: flex-end;
	}
	.case {
		display: flex;
		align-items: center;
		gap: var(--s-3);
	}
	.case > span {
		display: grid;
	}
	.case__name {
		font-weight: 500;
		color: var(--ink);
	}
	.spark-col {
		width: 136px;
	}
	.over {
		color: var(--p-hold);
	}
	.up {
		color: var(--p-ready);
	}
	.down {
		color: var(--p-hold);
	}
	.foot {
		margin-top: var(--s-3);
	}
	@media (max-width: 1023px) {
		.tiles {
			grid-template-columns: repeat(2, 1fr);
		}
		.cols {
			grid-template-columns: 1fr;
		}
	}
	@media (max-width: 480px) {
		.tiles {
			grid-template-columns: 1fr;
		}
		.weak__row {
			grid-template-columns: auto minmax(0, 1fr) 64px;
		}
		.weak__row :global(.spark) {
			display: none;
		}
		.groups li {
			grid-template-columns: minmax(0, 1fr) 3.6em 3em;
		}
		.g__bar {
			grid-column: 1 / -1;
			grid-row: 2;
		}
	}
</style>
