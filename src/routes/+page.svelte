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
	import RollingNumber from '#lib/components/RollingNumber.svelte';
	import SolveDialog from '#lib/components/SolveDialog.svelte';
	import RecordToast from '#lib/components/RecordToast.svelte';
	import { api, fetchScramble } from '#lib/api.ts';
	import { persist, send, sent, amendWaiting, dropWaiting, waitingWrites } from '#lib/sync.svelte.ts';
	import { settings, updateSettings } from '#lib/state.svelte.ts';
	import { SCRAMBLE_TYPES, type ScrambleType } from '#lib/cube/scramble-types.ts';
	import { sessionStats, sessionBests, newBests, formatSolve, RECORD_KEYS, type Penalty, type RecordKey } from '#lib/stats.ts';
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

	// ---------- records ----------
	/** each session's records as the server had them; the active one's are read from `solves` */
	let bests = $state<Record<number, Partial<Record<RecordKey, number>>>>(init.bests);
	/** the best of every session but the active one */
	const elsewhere = $derived.by(() => {
		const out: Partial<Record<RecordKey, number>> = {};
		for (const [id, b] of Object.entries(bests)) {
			if (Number(id) === activeId) continue;
			for (const k of RECORD_KEYS) {
				const v = b[k];
				if (v !== undefined && (out[k] === undefined || v < out[k])) out[k] = v;
			}
		}
		return out;
	});
	/** the solve whose records are shown (by when it was done: its id changes once saved) */
	let celebrating = $state<number | null>(null);
	let celebrateTimer: ReturnType<typeof setTimeout> | undefined;
	// worked out again from the solves, so a +2, DNF or delete takes a record back at once
	const records = $derived(last && celebrating === last.created_at ? newBests(solves.slice(0, -1), solves, elsewhere) : []);
	function celebrate(at: number | null) {
		clearTimeout(celebrateTimer);
		celebrating = at;
		if (at !== null) celebrateTimer = setTimeout(() => (celebrating = null), 9000);
	}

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
		if (p !== 'idle' && p !== 'stopped') celebrate(null);
		if (p === 'running') startSolve();
		else if (p === 'idle') cancelSolve();
	}

	function toggleCamera() {
		setCamera({ enabled: !camera.enabled });
		if (!camera.enabled) reading = null;
	}

	async function nextScramble() {
		const type = settings.scrambleType;
		loadingScramble = true;
		try {
			const r = await persist('scramble', () => fetchScramble(type));
			if (type !== settings.scrambleType) return; // switched meanwhile: that one's on its way
			scramble = r.scramble;
			cubeState = r.state;
		} finally {
			if (type === settings.scrambleType) loadingScramble = false;
		}
	}

	function setScrambleType(type: ScrambleType) {
		updateSettings({ scrambleType: type });
		nextScramble();
	}

	// ---------- saving ----------
	// A solve shows at once with a temporary (negative) id and is kept in the browser until the
	// server has it (src/lib/sync.svelte.ts); then it gets the server's id. Changes made before
	// that go into the waiting write, or are sent after it when it was already on its way.
	const outboxId = (tempId: number) => `solve:${-tempId}`;
	/** a solve's delete, by when it was done: the same before and after the server gave it an id */
	const deleteId = (createdAt: number) => `delete:${createdAt}`;
	const solvesUrl = (sessionId: number) => `/api/sessions/${sessionId}/solves`;
	/** temporary id → the server's, for code that held on to the temporary one */
	const savedIds = new Map<number, number>();
	/** solves deleted before the server had them: deleted there once it does */
	const removedUnsaved = new Set<number>();
	const settling = new Set<number>();

	/** Swap a waiting solve for the stored one when the server answers, and send what changed meanwhile. */
	function settle(tempId: number) {
		if (settling.has(tempId)) return;
		const saving = sent<Solve>(outboxId(tempId));
		if (!saving) return;
		settling.add(tempId);
		saving.then((saved) => {
			settling.delete(tempId);
			savedIds.set(tempId, saved.id);
			if (removedUnsaved.delete(tempId)) {
				send('solve', 'DELETE', `/api/solves/${saved.id}`, undefined, { id: deleteId(-tempId) });
				return;
			}
			const local = solves.find((s) => s.id === tempId);
			if (!local) return;
			const current: Solve = { ...saved, penalty: local.penalty, comment: local.comment, analysis: local.analysis ?? saved.analysis };
			solves = solves.map((s) => (s.id === tempId ? current : s));
			if (detail?.id === tempId) detail = current;
			if (reading?.id === tempId) reading = { ...reading, id: saved.id };
			const patch: Record<string, unknown> = {};
			if (local.penalty !== saved.penalty) patch.penalty = local.penalty;
			if (local.comment !== saved.comment) patch.comment = local.comment;
			if (local.analysis && !saved.analysis) patch.analysis = local.analysis;
			if (Object.keys(patch).length) send('solve', 'PATCH', `/api/solves/${saved.id}`, patch);
		});
	}

	/** Store a change to a solve: with the solve while it waits, else on the server. */
	function saveFields(id: number, patch: Partial<Pick<Solve, 'penalty' | 'comment' | 'analysis'>>, what: 'solve' | 'note' = 'solve') {
		if (id < 0) amendWaiting(outboxId(id), patch); // settle() sends it if the solve was already on its way
		else send(what, 'PATCH', `/api/solves/${id}`, patch);
	}

	/** `list` plus the solves of that session still waiting for the server, oldest first. */
	function withWaiting(list: Solve[], sessionId: number): Solve[] {
		const have = new Set(list.map((s) => `${s.created_at}:${s.time_ms}`));
		const waiting: Solve[] = [];
		for (const o of waitingWrites()) {
			const b = o.body as Partial<Solve> | undefined;
			if (o.method !== 'POST' || o.url !== solvesUrl(sessionId) || !o.id.startsWith('solve:') || !b) continue;
			if (typeof b.created_at !== 'number' || typeof b.time_ms !== 'number' || have.has(`${b.created_at}:${b.time_ms}`)) continue;
			waiting.push({
				id: -b.created_at,
				session_id: sessionId,
				time_ms: b.time_ms,
				penalty: b.penalty ?? 'none',
				scramble: b.scramble ?? '',
				comment: b.comment ?? '',
				created_at: b.created_at,
				analysis: b.analysis ?? null
			});
		}
		for (const s of waiting) settle(s.id);
		return waiting.length ? [...list, ...waiting].sort((a, b) => a.created_at - b.created_at) : list;
	}
	// after hydration: the server's page can't know what this browser still holds
	onMount(() => {
		solves = withWaiting(solves, activeId);
		// offline, this page came from the cache, scramble and all: don't hand out that one again
		if (!navigator.onLine) nextScramble();
	});

	async function onstop(r: TimerResult) {
		const used = scramble;
		const filming = stopSolve();
		const created_at = Date.now();
		const temp: Solve = {
			id: -created_at,
			session_id: activeId,
			time_ms: r.timeMs,
			penalty: r.penalty,
			scramble: used,
			comment: '',
			created_at,
			analysis: null
		};
		solves = [...solves, temp];
		offerUndo(null);
		celebrate(created_at);
		if (filming) reading = { id: temp.id, pending: true, error: '' };
		nextScramble();
		const body = { time_ms: r.timeMs, penalty: r.penalty, scramble: used, created_at };
		send<Solve>('solve', 'POST', solvesUrl(activeId), body, { id: outboxId(temp.id) });
		settle(temp.id);
		if (!filming) return;
		try {
			const analysis = await filming;
			const id = savedIds.get(temp.id) ?? temp.id;
			if (reading?.id === id) reading = null;
			if (!solves.some((s) => s.id === id)) return; // deleted meanwhile
			solves = solves.map((s) => (s.id === id ? { ...s, analysis } : s));
			if (detail?.id === id) detail = { ...detail, analysis };
			saveFields(id, { analysis });
		} catch (e) {
			const id = savedIds.get(temp.id) ?? temp.id;
			if (reading?.id === id) reading = { id, pending: false, error: e instanceof Error ? e.message : String(e) };
		}
	}

	const bestsOf = (list: Solve[]): Partial<Record<RecordKey, number>> =>
		Object.fromEntries(Object.entries(sessionBests(list)).map(([k, v]) => [k, v.value]));

	async function switchSession(id: number) {
		// keep the session being left in the records, as it is now
		bests[activeId] = bestsOf(solves);
		celebrate(null);
		activeId = id;
		updateSettings({ activeSession: id });
		const list = await persist('session', () => api.get<Solve[]>(solvesUrl(id)));
		if (activeId === id) solves = withWaiting(list, id); // a later switch wins
	}

	function setPenalty(s: Solve, penalty: Penalty) {
		const p = s.penalty === penalty ? 'none' : penalty;
		solves = solves.map((x) => (x.id === s.id ? { ...x, penalty: p } : x));
		if (detail?.id === s.id) detail = { ...detail, penalty: p };
		saveFields(s.id, { penalty: p });
	}

	/** The last deleted solve, for a few seconds: Undo puts it back */
	let deleted = $state<Solve | null>(null);
	let deletedTimer: ReturnType<typeof setTimeout> | undefined;
	function offerUndo(s: Solve | null) {
		clearTimeout(deletedTimer);
		deleted = s;
		if (s) deletedTimer = setTimeout(() => (deleted = null), 10_000);
	}

	function remove(s: Solve) {
		solves = solves.filter((x) => x.id !== s.id);
		detail = null;
		offerUndo(s);
		if (s.id < 0) {
			// still waiting: taken back; already on its way: deleted once it's there
			dropWaiting(outboxId(s.id));
			removedUnsaved.add(s.id);
			return;
		}
		send('solve', 'DELETE', `/api/solves/${s.id}`, undefined, { id: deleteId(s.created_at) });
	}

	/** Put the last deleted solve back in its session, as it was (one the server had comes back with a new id). */
	function undoDelete() {
		const s = deleted;
		offerUndo(null);
		if (!s || !sessions.some((x) => x.id === s.session_id)) return;
		const body = { time_ms: s.time_ms, penalty: s.penalty, scramble: s.scramble, comment: s.comment, analysis: s.analysis, created_at: s.created_at };
		/** in the list, when its session is the one shown */
		const show = (back: Solve) => {
			if (s.session_id !== activeId || solves.some((x) => x.created_at === s.created_at && x.time_ms === s.time_ms)) return;
			solves = [...solves, back].sort((x, y) => x.created_at - y.created_at);
		};
		const post = (back: Solve) => {
			show(back); // its session may have been opened while the delete was on its way
			const saved = send<Solve>('solve', 'POST', solvesUrl(s.session_id), body, { id: outboxId(back.id) });
			settling.delete(back.id); // follow this write, not the one taken back
			settle(back.id);
			saved.then(() => refreshBests(s.session_id));
		};
		if (s.id < 0 && removedUnsaved.delete(s.id)) {
			// the server never had it, or gets it any moment with nothing deleted yet: send it (again; the server
			// knows a solve sent twice by its time and when it was done)
			post(s);
			return;
		}
		// deleted on the server, or about to be: sent again once that delete is through, never before it
		const back: Solve = { ...s, id: -s.created_at };
		show(back);
		(sent(deleteId(s.created_at)) ?? Promise.resolve()).then(() => post(back));
	}

	/** A session in the background got a solve back: its records, noted when it was left, may have changed. */
	async function refreshBests(id: number) {
		if (id === activeId) return; // read from `solves`
		const list = await api.get<Solve[]>(solvesUrl(id)).catch(() => null);
		if (list && id !== activeId) bests[id] = bestsOf(list);
	}

	// ---------- keyboard ----------
	onMount(() => {
		const key = (e: KeyboardEvent) => {
			const t = e.target as HTMLElement;
			if (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName)) return;
			if (document.documentElement.dataset.timing === 'true' || document.querySelector('dialog[open]')) return;
			if (e.repeat || e.altKey) return;
			const k = e.key.toLowerCase();
			if (k === 'z' && (e.ctrlKey || e.metaKey) && !e.shiftKey && deleted) {
				e.preventDefault();
				undoDelete();
				return;
			}
			if (e.ctrlKey || e.metaKey) return;
			if (k === 'n') nextScramble();
			else if (k === 'z') undoDelete();
			else if (!last) return;
			else if (k === '2') setPenalty(last, '+2');
			else if (k === 'd') setPenalty(last, 'dnf');
			else if (e.key === 'Backspace' || e.key === 'Delete') {
				e.preventDefault();
				remove(last);
			}
		};
		window.addEventListener('keydown', key);
		return () => window.removeEventListener('keydown', key);
	});

	function saveComment(s: Solve, comment: string) {
		solves = solves.map((x) => (x.id === s.id ? { ...x, comment } : x));
		saveFields(s.id, { comment }, 'note');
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
				<div class="scramble-card__title">
					<h1 id="scramble-h" class="label">Scramble</h1>
					<select
						class="input scramble-type"
						aria-label="Scramble type"
						value={settings.scrambleType}
						onchange={(e) => setScrambleType(e.currentTarget.value as ScrambleType)}
					>
						{#each SCRAMBLE_TYPES as t (t.id)}
							<option value={t.id}>{t.label}</option>
						{/each}
					</select>
				</div>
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
					<button class="btn btn--secondary btn--sm" onclick={nextScramble} disabled={loadingScramble}>New scramble <kbd>N</kbd></button>
				</div>
			</div>
			<div class="scramble-card__body">
				<p class="scramble" aria-live="polite">{scramble}</p>
				{#if showNet}
					<div class="net"><CubeNet state={cubeState} width={196} /></div>
				{/if}
			</div>
		</div>

		<div class="timer-zone" data-enter="2" data-record={records.length ? (records.some((r) => r.scope === 'all') ? 'all' : 'session') : undefined}>
			<div class="fade-when-timing"><RecordToast hits={records} /></div>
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
				{#if deleted}
					<button class="btn btn--secondary btn--sm" onclick={undoDelete}>
						Undo delete · <span class="mono tabular">{formatSolve(deleted)}</span> <kbd>Z</kbd>
					</button>
				{:else if last}
					<button class="btn btn--secondary btn--sm" aria-pressed={last.penalty === '+2'} onclick={() => setPenalty(last, '+2')}>+2 <kbd>2</kbd></button>
					<button class="btn btn--secondary btn--sm" aria-pressed={last.penalty === 'dnf'} onclick={() => setPenalty(last, 'dnf')}>DNF <kbd>D</kbd></button>
					<button class="btn btn--secondary btn--sm" onclick={() => remove(last)} aria-keyshortcuts="Backspace Delete">Delete <kbd aria-hidden="true">⌫</kbd></button>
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
					<dd class="mono tabular"><RollingNumber value={l.current === null ? '–' : l.current === Infinity ? 'DNF' : (l.current / 1000).toFixed(2)} /></dd>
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
	.scramble-card__title {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-width: 0;
	}
	.scramble-type {
		height: var(--btn-h-sm);
		padding: 0 var(--s-2);
		font-size: var(--t-small);
		max-width: 100%;
	}
	/* on touch screens (phones on their side too), smaller and iOS zooms in on focus */
	@media (pointer: coarse) {
		.scramble-type {
			font-size: 16px;
		}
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
		position: relative;
		flex: 1;
		display: flex;
		flex-direction: column;
		justify-content: center;
		min-height: 360px;
	}
	.timer-zone[data-record='all'] :global(.pad[data-phase='stopped'] .digits),
	.timer-zone[data-record='all'] :global(.pad[data-phase='idle'] .digits) {
		color: var(--action);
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
			grid-template-columns: minmax(0, 1fr);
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
	/* short screens (small phones, phones on their side): keep the clock above the fold */
	@media (max-width: 639px) and (max-height: 740px), (max-height: 500px) {
		.scramble-card {
			padding: var(--s-4);
		}
		.scramble-card__body {
			gap: var(--s-3);
		}
		.net :global(svg) {
			width: 132px;
			height: auto;
		}
		.timer-zone {
			min-height: 220px;
		}
	}
</style>
