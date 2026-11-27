<script lang="ts">
	import { untrack } from 'svelte';
	import Timer, { type TimerResult } from '#lib/components/Timer.svelte';
	import CubeNet from '#lib/components/CubeNet.svelte';
	import SessionPicker from '#lib/components/SessionPicker.svelte';
	import StatsTable from '#lib/components/StatsTable.svelte';
	import SolveList from '#lib/components/SolveList.svelte';
	import SolveDialog from '#lib/components/SolveDialog.svelte';
	import { api, fetchScramble } from '#lib/api.ts';
	import { settings, updateSettings } from '#lib/state.svelte.ts';
	import { sessionStats, type Penalty } from '#lib/stats.ts';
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

	const init = untrack(() => data);
	let sessions = $state(init.sessions);
	let activeId = $state(init.activeId);
	let solves = $state<Solve[]>(init.solves as Solve[]);
	let scramble = $state(init.first.scramble);
	let cubeState = $state(init.first.state);
	let loadingScramble = $state(false);
	let showNet = $state(true);

	let detail = $state<Solve | null>(null);
	let detailIndex = $state(0);

	const stats = $derived(sessionStats(solves));
	const last = $derived(solves.length ? solves[solves.length - 1] : null);

	async function nextScramble() {
		loadingScramble = true;
		try {
			const r = await fetchScramble();
			scramble = r.scramble;
			cubeState = r.state;
		} finally {
			loadingScramble = false;
		}
	}

	async function onstop(r: TimerResult) {
		const used = scramble;
		const temp: Solve = {
			id: -Date.now(),
			session_id: activeId,
			time_ms: r.timeMs,
			penalty: r.penalty,
			scramble: used,
			comment: '',
			created_at: Date.now()
		};
		solves = [...solves, temp];
		nextScramble();
		const saved = await api.post<Solve>(`/api/sessions/${activeId}/solves`, {
			time_ms: r.timeMs,
			penalty: r.penalty,
			scramble: used
		});
		solves = solves.map((s) => (s.id === temp.id ? saved : s));
	}

	async function switchSession(id: number) {
		activeId = id;
		updateSettings({ activeSession: id });
		solves = await api.get<Solve[]>(`/api/sessions/${id}/solves`);
	}

	async function setPenalty(s: Solve, penalty: Penalty) {
		const p = s.penalty === penalty ? 'none' : penalty;
		solves = solves.map((x) => (x.id === s.id ? { ...x, penalty: p } : x));
		if (detail?.id === s.id) detail = { ...detail, penalty: p };
		if (s.id > 0) await api.patch(`/api/solves/${s.id}`, { penalty: p });
	}

	async function remove(s: Solve) {
		solves = solves.filter((x) => x.id !== s.id);
		detail = null;
		if (s.id > 0) await api.del(`/api/solves/${s.id}`);
	}

	async function saveComment(s: Solve, comment: string) {
		solves = solves.map((x) => (x.id === s.id ? { ...x, comment } : x));
		if (s.id > 0) await api.patch(`/api/solves/${s.id}`, { comment });
	}

	function openDetail(i: number) {
		detailIndex = i;
		detail = solves[i];
	}
</script>

<svelte:head>
	<title>Solve · plus2</title>
</svelte:head>

<div class="wrap page solve">
	<section class="main-col" aria-labelledby="scramble-h">
		<div class="scramble-card panel fade-when-timing" data-enter>
			<div class="scramble-card__head">
				<h1 id="scramble-h" class="label">Scramble</h1>
				<div class="scramble-card__tools">
					<button class="btn btn--secondary btn--sm" onclick={() => (showNet = !showNet)} aria-pressed={showNet}>
						{showNet ? 'Hide preview' : 'Show preview'}
					</button>
					<button class="btn btn--secondary btn--sm" onclick={nextScramble} disabled={loadingScramble}>New scramble</button>
				</div>
			</div>
			<div class="scramble-card__body">
				<p class="scramble" aria-live="polite">{scramble}</p>
				{#if showNet}
					<div class="net"><CubeNet state={cubeState} width={196} /></div>
				{/if}
			</div>
		</div>

		<div class="timer-zone" data-enter="2">
			<Timer
				holdMs={settings.holdMs}
				inspection={settings.inspection}
				inspectionAlerts={settings.inspectionAlerts}
				display={settings.timerDisplay}
				shown={last?.time_ms ?? null}
				shownPenalty={last?.penalty ?? 'none'}
				{onstop}
			/>
			<div class="last-actions fade-when-timing" aria-label="Last solve">
				{#if last}
					<button class="btn btn--secondary btn--sm" aria-pressed={last.penalty === '+2'} onclick={() => setPenalty(last, '+2')}>+2</button>
					<button class="btn btn--secondary btn--sm" aria-pressed={last.penalty === 'dnf'} onclick={() => setPenalty(last, 'dnf')}>DNF</button>
					<button class="btn btn--secondary btn--sm" onclick={() => remove(last)}>Delete</button>
				{/if}
			</div>
		</div>

		<dl class="quick fade-when-timing" data-enter="3">
			{#each stats.lines.slice(1, 4) as l (l.key)}
				<div>
					<dt class="label">{l.label}</dt>
					<dd class="mono tabular">{l.current === null ? '–' : l.current === Infinity ? 'DNF' : (l.current / 1000).toFixed(2)}</dd>
				</div>
			{/each}
		</dl>
	</section>

	<aside class="side fade-when-timing" aria-label="Session" data-enter="2">
		<SessionPicker {sessions} {activeId} onchange={switchSession} onsessions={(s) => (sessions = s as typeof sessions)} />
		<StatsTable {stats} />
		<SolveList {solves} onopen={openDetail} />
	</aside>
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
	.solve {
		display: grid;
		grid-template-columns: minmax(0, 1fr) 360px;
		gap: var(--s-6);
		min-height: 100dvh;
	}
	.main-col {
		display: flex;
		flex-direction: column;
		min-width: 0;
	}
	.scramble-card {
		padding: var(--s-5);
	}
	.scramble-card__head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-3);
		margin-bottom: var(--s-3);
	}
	.scramble-card__head h1 {
		font-family: var(--font-text);
		letter-spacing: 0;
	}
	.scramble-card__tools {
		display: flex;
		gap: var(--s-2);
	}
	.scramble-card__body {
		display: flex;
		gap: var(--s-6);
		align-items: center;
		justify-content: space-between;
	}
	.net {
		flex: none;
	}
	.timer-zone {
		flex: 1;
		display: flex;
		flex-direction: column;
		justify-content: center;
		min-height: 360px;
	}
	.last-actions {
		display: flex;
		justify-content: center;
		gap: var(--s-2);
		min-height: var(--btn-h-sm);
	}
	.last-actions :global(.btn[aria-pressed='true']) {
		background: var(--ink);
		color: var(--bg);
	}
	.quick {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		gap: var(--s-4);
		margin: var(--s-6) 0 0;
		padding-top: var(--s-5);
		border-top: 1px solid var(--line);
	}
	.quick div {
		text-align: center;
	}
	.quick dd {
		margin: var(--s-1) 0 0;
		font-size: var(--t-stat);
		font-weight: 500;
		letter-spacing: -0.03em;
	}
	.side {
		display: flex;
		flex-direction: column;
		gap: var(--s-4);
		position: sticky;
		top: calc(var(--nav) + var(--s-6));
		align-self: start;
		max-height: calc(100dvh - var(--nav) - var(--s-7));
	}
	@media (max-width: 1023px) {
		.solve {
			grid-template-columns: 1fr;
		}
		.side {
			position: static;
			max-height: none;
		}
	}
	@media (max-width: 639px) {
		.scramble-card__body {
			flex-direction: column;
			align-items: stretch;
		}
		.net {
			align-self: center;
		}
		.timer-zone {
			min-height: 300px;
		}
		.scramble-card__head {
			flex-wrap: wrap;
		}
	}
</style>
