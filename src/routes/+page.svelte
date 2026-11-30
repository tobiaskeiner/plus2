<script lang="ts">
	import { onMount, untrack } from 'svelte';
	import Timer, { type TimerPhase, type TimerResult } from '#lib/components/Timer.svelte';
	import SolveInsights from '#lib/components/SolveInsights.svelte';
	import CameraPreview from '#lib/components/CameraPreview.svelte';
	import { camera, loadCamera, setCamera, arm, startSolve, stopSolve, cancelSolve } from '#lib/camera.svelte.ts';
	import { meanSplits, type SolveAnalysis } from '#lib/analysis.ts';
	import CubeNet from '#lib/components/CubeNet.svelte';
	import SessionPicker from '#lib/components/SessionPicker.svelte';
	import StatsTable from '#lib/components/StatsTable.svelte';
	import SolveList from '#lib/components/SolveList.svelte';
	import SolveDialog from '#lib/components/SolveDialog.svelte';
	import { api, fetchScramble } from '#lib/api.ts';
	import { persist } from '#lib/sync.svelte.ts';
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
		analysis: SolveAnalysis | null;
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

	// ---------- camera ----------
	/** The filmed solve being read, or why it could not be */
	let reading = $state<{ id: number; pending: boolean; error: string } | null>(null);
	const meanWithout = (id: number) => meanSplits(solves.filter((s) => s.id !== id).map((s) => s.analysis));
	const lastMean = $derived(last ? meanWithout(last.id) : null);
	const showInsights = $derived(!!last && (last.analysis !== null || reading?.id === last.id));

	onMount(loadCamera);
	$effect(() => {
		const s = scramble;
		if (camera.enabled) untrack(() => arm(s));
	});

	function onphase(p: TimerPhase) {
		if (p === 'running') startSolve();
		else if (p === 'idle') cancelSolve();
	}

	function toggleCamera() {
		setCamera({ enabled: !camera.enabled });
		if (!camera.enabled) reading = null;
	}

	async function nextScramble() {
		loadingScramble = true;
		try {
			const r = await persist('scramble', () => fetchScramble());
			scramble = r.scramble;
			cubeState = r.state;
		} finally {
			loadingScramble = false;
		}
	}

	async function onstop(r: TimerResult) {
		const used = scramble;
		const filming = stopSolve();
		const temp: Solve = {
			id: -Date.now(),
			session_id: activeId,
			time_ms: r.timeMs,
			penalty: r.penalty,
			scramble: used,
			comment: '',
			created_at: Date.now(),
			analysis: null
		};
		solves = [...solves, temp];
		if (filming) reading = { id: temp.id, pending: true, error: '' };
		nextScramble();
		const sessionId = activeId;
		const saved = await persist('solve', () =>
			api.post<Solve>(`/api/sessions/${sessionId}/solves`, {
				time_ms: r.timeMs,
				penalty: r.penalty,
				scramble: used
			})
		);
		// a delete, +2, DNF or comment made while the solve was being saved still counts
		if (removedUnsaved.delete(temp.id)) {
			if (reading?.id === temp.id) reading = null;
			await persist('solve', () => api.del(`/api/solves/${saved.id}`));
			return;
		}
		const local = solves.find((s) => s.id === temp.id);
		if (local) {
			const current = { ...saved, penalty: local.penalty, comment: local.comment };
			solves = solves.map((s) => (s.id === temp.id ? current : s));
			if (detail?.id === temp.id) detail = current;
			if (local.penalty !== saved.penalty || local.comment !== saved.comment)
				await persist('solve', () => api.patch(`/api/solves/${saved.id}`, { penalty: local.penalty, comment: local.comment }));
		}
		if (!filming) return;
		if (reading?.id === temp.id) reading = { ...reading, id: saved.id };
		try {
			const analysis = await filming;
			solves = solves.map((s) => (s.id === saved.id ? { ...s, analysis } : s));
			if (detail?.id === saved.id) detail = { ...detail, analysis };
			if (reading?.id === saved.id) reading = null;
			if (!removedSaved.has(saved.id)) await persist('solve', () => api.patch(`/api/solves/${saved.id}`, { analysis }));
		} catch (e) {
			if (reading?.id === saved.id) reading = { id: saved.id, pending: false, error: e instanceof Error ? e.message : String(e) };
		}
	}

	async function switchSession(id: number) {
		activeId = id;
		updateSettings({ activeSession: id });
		const list = await persist('session', () => api.get<Solve[]>(`/api/sessions/${id}/solves`));
		if (activeId === id) solves = list; // a later switch wins
	}

	async function setPenalty(s: Solve, penalty: Penalty) {
		const p = s.penalty === penalty ? 'none' : penalty;
		solves = solves.map((x) => (x.id === s.id ? { ...x, penalty: p } : x));
		if (detail?.id === s.id) detail = { ...detail, penalty: p };
		if (s.id > 0) await persist('solve', () => api.patch(`/api/solves/${s.id}`, { penalty: p }));
	}

	/** solves deleted before they were saved (temporary ids), and saved ones deleted while still being filmed */
	const removedUnsaved = new Set<number>();
	const removedSaved = new Set<number>();
	async function remove(s: Solve) {
		solves = solves.filter((x) => x.id !== s.id);
		detail = null;
		if (s.id < 0) {
			removedUnsaved.add(s.id);
			return;
		}
		removedSaved.add(s.id);
		await persist('solve', () => api.del(`/api/solves/${s.id}`));
	}

	async function saveComment(s: Solve, comment: string) {
		solves = solves.map((x) => (x.id === s.id ? { ...x, comment } : x));
		if (s.id > 0) await persist('note', () => api.patch(`/api/solves/${s.id}`, { comment }));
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
					<button
						class="btn btn--secondary btn--sm cam"
						data-status={camera.enabled ? camera.status : 'off'}
						aria-pressed={camera.enabled}
						title={camera.status === 'error' ? camera.error : camera.enabled ? `Camera splits on (${camera.device || 'connecting'})` : 'Film solves for CFOP splits'}
						onclick={toggleCamera}
					>
						<span class="cam__dot" aria-hidden="true"></span>Camera
					</button>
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
				{onphase}
			/>
			<div class="last-actions fade-when-timing" aria-label="Last solve">
				{#if last}
					<button class="btn btn--secondary btn--sm" aria-pressed={last.penalty === '+2'} onclick={() => setPenalty(last, '+2')}>+2</button>
					<button class="btn btn--secondary btn--sm" aria-pressed={last.penalty === 'dnf'} onclick={() => setPenalty(last, 'dnf')}>DNF</button>
					<button class="btn btn--secondary btn--sm" onclick={() => remove(last)}>Delete</button>
				{/if}
			</div>
		</div>

		{#if camera.enabled && camera.status === 'error'}
			<p class="cam-error fade-when-timing" role="alert">
				{camera.error} <a class="link" href="/settings#camera-h">Camera settings</a>
			</p>
		{/if}
		{#if showInsights && last}
			<div class="panel insights-card fade-when-timing">
				<SolveInsights
					analysis={last.analysis}
					pending={reading?.id === last.id && reading.pending}
					error={reading?.id === last.id ? reading.error : ''}
					mean={lastMean}
				/>
			</div>
		{/if}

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
		{#if camera.enabled}
			<CameraPreview />
		{/if}
		<SessionPicker {sessions} {activeId} onchange={switchSession} onsessions={(s) => (sessions = s as typeof sessions)} />
		<StatsTable {stats} />
		<SolveList {solves} onopen={openDetail} />
	</aside>
</div>

{#if detail}
	<SolveDialog
		solve={detail}
		mean={meanWithout(detail.id)}
		pending={reading?.id === detail.id && reading.pending}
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
	.cam__dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--c-off);
		transition: background-color var(--m-out) var(--ease);
	}
	.cam[data-status='ready'] .cam__dot {
		background: var(--p-ready);
	}
	.cam[data-status='connecting'] .cam__dot {
		background: var(--p-warn);
	}
	.cam[data-status='error'] .cam__dot {
		background: var(--p-hold);
	}
	.cam-error {
		font-size: var(--t-small);
		color: var(--p-hold);
		text-align: center;
		margin-top: var(--s-3);
	}
	.cam-error .link {
		color: var(--ink);
		margin-left: var(--s-2);
	}
	.insights-card {
		padding: var(--s-5);
		margin-top: var(--s-5);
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
		.scramble-card__tools {
			flex-wrap: wrap;
		}
	}
</style>
