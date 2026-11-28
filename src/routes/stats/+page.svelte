<script lang="ts">
	import { goto } from '$app/navigation';
	import TimeChart from '#lib/components/TimeChart.svelte';
	import StatsTable from '#lib/components/StatsTable.svelte';
	import SolveList from '#lib/components/SolveList.svelte';
	import SolveDialog from '#lib/components/SolveDialog.svelte';
	import { api } from '#lib/api.ts';
	import { sessionStats, formatTime, type Penalty } from '#lib/stats.ts';
	import { OLL, PLL } from '#lib/cube/algs.ts';
	import type { PageProps } from './$types';

	interface Solve {
		id: number;
		session_id: number;
		time_ms: number;
		penalty: Penalty;
		scramble: string;
		comment: string;
		created_at: number;
	}
	let { data }: PageProps = $props();
	let solves = $state<Solve[]>([]);
	$effect.pre(() => {
		solves = data.solves as Solve[];
	});
	const stats = $derived(sessionStats(solves));
	const line = (k: string) => stats.lines.find((l) => l.key === k);

	let detail = $state<Solve | null>(null);
	let detailIndex = $state(0);

	async function setPenalty(s: Solve, p: Penalty) {
		solves = solves.map((x) => (x.id === s.id ? { ...x, penalty: p } : x));
		detail = detail && { ...detail, penalty: p };
		await api.patch(`/api/solves/${s.id}`, { penalty: p });
	}
	async function remove(s: Solve) {
		solves = solves.filter((x) => x.id !== s.id);
		detail = null;
		await api.del(`/api/solves/${s.id}`);
	}
	async function saveComment(s: Solve, comment: string) {
		solves = solves.map((x) => (x.id === s.id ? { ...x, comment } : x));
		await api.patch(`/api/solves/${s.id}`, { comment });
	}

	function trainSummary(set: 'oll' | 'pll') {
		const t = data.training[set];
		const total = set === 'oll' ? OLL.length : PLL.length;
		const withTimes = t.stats.filter((s) => s.recent !== null);
		const avg = withTimes.length ? withTimes.reduce((a, s) => a + (s.recent ?? 0), 0) / withTimes.length : null;
		const slowest = withTimes
			.slice()
			.sort((a, b) => (b.recent ?? 0) - (a.recent ?? 0))
			.slice(0, 3)
			.map((s) => (set === 'oll' ? OLL : PLL).find((c) => c.id === s.case_id)?.name)
			.filter(Boolean);
		return { total, practised: t.stats.length, learning: t.cards, avg, slowest };
	}
	const tiles = $derived([
		{ label: 'Best single', v: line('single')?.best },
		{ label: 'Best ao5', v: line('ao5')?.best },
		{ label: 'Best ao12', v: line('ao12')?.best },
		{ label: 'Session mean', v: stats.mean }
	]);
</script>

<svelte:head>
	<title>Statistics · plus2</title>
</svelte:head>

<div class="wrap page">
	<div class="page-head" data-enter>
		<div>
			<h1>Statistics</h1>
			<p class="muted">{stats.count} solves in this session{stats.dnfs ? `, ${stats.dnfs} DNF` : ''}.</p>
		</div>
		<div class="field inline">
			<label for="stat-session" class="label">Session</label>
			<select id="stat-session" class="input" value={data.activeId} onchange={(e) => goto(`/stats?session=${e.currentTarget.value}`)}>
				{#each data.sessions as s (s.id)}
					<option value={s.id}>{s.name} · {s.count}</option>
				{/each}
			</select>
		</div>
	</div>

	<dl class="tiles" data-enter="2">
		{#each tiles as t (t.label)}
			<div class="panel tile">
				<dt class="label">{t.label}</dt>
				<dd class="mono tabular">{formatTime(t.v)}</dd>
			</div>
		{/each}
	</dl>

	<section class="panel chart-card" aria-labelledby="chart-h" data-enter="3">
		<h2 id="chart-h" class="h3">Times in this session</h2>
		<TimeChart {solves} />
	</section>

	<div class="cols">
		<section aria-labelledby="avg-h">
			<h2 id="avg-h" class="h3">Averages</h2>
			<StatsTable {stats} />
		</section>
		<section aria-labelledby="list-h" class="list-col">
			<h2 id="list-h" class="h3">All solves</h2>
			<SolveList
				{solves}
				onopen={(i) => {
					detailIndex = i;
					detail = solves[i];
				}}
			/>
		</section>
		<section aria-labelledby="train-h">
			<h2 id="train-h" class="h3">Last-layer training</h2>
			<div class="train">
				{#each ['oll', 'pll'] as const as set (set)}
					{@const t = trainSummary(set)}
					<a class="card is-linked train__card" href="/train/{set}/stats">
						<div class="train__head">
							<h3>{set.toUpperCase()}</h3>
							<span class="mono">{formatTime(t.avg)}</span>
						</div>
						<p class="muted small">{t.practised} of {t.total} cases practised · {t.learning} in learning</p>
						{#if t.slowest.length}
							<p class="small">Slowest lately: {t.slowest.join(', ')}</p>
						{/if}
						<span class="link small">See {set.toUpperCase()} times and progress</span>
					</a>
				{/each}
			</div>
		</section>
	</div>
</div>

{#if detail}
	<SolveDialog
		solve={detail}
		index={detailIndex}
		onclose={() => (detail = null)}
		onpenalty={(p) => detail && setPenalty(detail, p)}
		ondelete={() => detail && remove(detail)}
		oncomment={(c) => detail && saveComment(detail, c)}
	/>
{/if}

<style>
	.inline {
		min-width: 240px;
	}
	.h3 {
		font-size: var(--t-h3);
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
	}
	.tile dd {
		margin: var(--s-1) 0 0;
		font-size: var(--t-stat);
		font-weight: 500;
		letter-spacing: -0.03em;
	}
	.chart-card {
		padding: var(--s-5);
	}
	.cols {
		display: grid;
		grid-template-columns: 1fr 1fr 1fr;
		gap: var(--s-5);
		margin-top: var(--s-7);
		align-items: start;
	}
	.list-col {
		display: flex;
		flex-direction: column;
	}
	.train {
		display: grid;
		gap: var(--s-4);
	}
	.train__card {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-5);
		color: var(--ink);
		text-decoration: none;
	}
	.train__head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
	}
	.train__head .mono {
		font-size: 20px;
	}
	.small {
		font-size: 15px;
	}
	.train__card .link {
		justify-self: start;
	}
	@media (hover: hover) {
		.train__card:hover .link {
			background-size:
				100% 1px,
				100% 1px;
		}
	}
	@media (max-width: 1023px) {
		.cols {
			grid-template-columns: 1fr;
		}
		.tiles {
			grid-template-columns: repeat(2, 1fr);
		}
	}
</style>
