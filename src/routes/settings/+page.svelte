<script lang="ts">
	import { pill } from '#lib/motion.ts';
	import { settings, updateSettings, initSettings } from '#lib/state.svelte.ts';
	import { COLOR_OF } from '#lib/cube/cross.ts';
	import type { Face } from '#lib/cube/cube.ts';
	import { invalidateAll } from '$app/navigation';
	import { countBackup, ImportError, parseImport, type ImportCounts, type ParsedImport } from '#lib/backup.ts';
	import type { Settings } from '#lib/settings.ts';
	import { onMount } from 'svelte';
	import { camera, loadCamera, setCamera, arm, streamUrl, DEFAULT_HELPER } from '#lib/camera.svelte.ts';

	// ---------- camera ----------
	let helperUrl = $state(DEFAULT_HELPER);
	let preview = $state('');
	let previewTimer: ReturnType<typeof setTimeout> | undefined;
	let checking = $state(false);
	onMount(() => {
		loadCamera();
		helperUrl = camera.url;
		return () => clearTimeout(previewTimer);
	});
	function saveUrl() {
		const url = helperUrl.trim() || DEFAULT_HELPER;
		helperUrl = url;
		if (url !== camera.url) setCamera({ url });
	}
	async function checkCamera() {
		saveUrl();
		checking = true;
		clearTimeout(previewTimer);
		preview = '';
		// the helper only opens the camera for a solve: a scramble stands in
		await arm("R U R' U'", true);
		checking = false;
		if (camera.error) return;
		preview = streamUrl(Date.now());
		previewTimer = setTimeout(() => (preview = ''), 30_000);
	}

	const faces: (Face | 'all')[] = ['U', 'D', 'F', 'B', 'R', 'L', 'all'];
	let saved = $state(false);
	let t: ReturnType<typeof setTimeout>;
	function set(patch: Parameters<typeof updateSettings>[0]) {
		updateSettings(patch);
		saved = true;
		clearTimeout(t);
		t = setTimeout(() => (saved = false), 1200);
	}

	// ---------- import ----------
	type Picked = { file: string; parsed: ParsedImport; counts: ImportCounts };
	let fileInput: HTMLInputElement;
	let picked = $state<Picked | null>(null);
	let mode = $state<'merge' | 'replace'>('merge');
	let confirmReplace = $state(false);
	let busy = $state(false);
	let error = $state('');
	let done = $state('');

	const n = (v: number, one: string, many = one + 's') => `${v.toLocaleString()} ${v === 1 ? one : many}`;
	function describe(c: ImportCounts) {
		const parts = [];
		if (c.sessions) parts.push(n(c.sessions, 'session'));
		parts.push(n(c.solves, 'solve'));
		if (c.attempts) parts.push(n(c.attempts, 'training attempt'));
		if (c.cross_attempts) parts.push(n(c.cross_attempts, 'cross attempt'));
		return parts.join(', ');
	}

	async function pick(e: Event & { currentTarget: HTMLInputElement }) {
		const f = e.currentTarget.files?.[0];
		e.currentTarget.value = '';
		if (!f) return;
		error = done = '';
		picked = null;
		mode = 'merge';
		confirmReplace = false;
		try {
			const parsed = parseImport(JSON.parse(await f.text()));
			picked = { file: f.name, parsed, counts: countBackup(parsed.backup) };
		} catch (err) {
			error = err instanceof ImportError ? err.message : `${f.name} is not a JSON file.`;
		}
	}

	function cancel() {
		picked = null;
		confirmReplace = false;
	}

	async function runImport() {
		if (!picked) return;
		if (mode === 'replace' && !confirmReplace) {
			confirmReplace = true;
			return;
		}
		busy = true;
		error = '';
		try {
			const res = await fetch('/api/import', {
				method: 'POST',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ mode, data: picked.parsed.backup })
			});
			if (!res.ok) {
				const msg = res.status === 413 ? 'The file is larger than the server accepts. Raise BODY_SIZE_LIMIT.' : (await res.json().catch(() => null))?.message;
				throw new Error(msg ?? `The import failed (${res.status}).`);
			}
			const r: { mode: string; added: ImportCounts; savedAs: string | null; settings: Settings } = await res.json();
			initSettings(r.settings);
			await invalidateAll();
			done =
				r.mode === 'replace'
					? `Restored ${describe(r.added)}. Your old data is in backups/${r.savedAs}.`
					: r.added.solves || r.added.attempts || r.added.cross_attempts
						? `Added ${describe(r.added)}.`
						: 'Nothing new: every solve in the file is already here.';
			picked = null;
			confirmReplace = false;
		} catch (err) {
			error = err instanceof Error ? err.message : 'The import failed.';
		} finally {
			busy = false;
		}
	}
</script>

<svelte:head>
	<title>Settings · plus2</title>
</svelte:head>

<div class="wrap page narrow">
	<div class="page-head" data-enter>
		<div>
			<h1>Settings</h1>
			<p class="muted">Saved on the server, so every device behind your tunnel uses the same setup.</p>
		</div>
		<p class="label status" role="status">{saved ? 'Saved' : ''}</p>
	</div>

	<section class="group" aria-labelledby="timer-h" data-enter="2">
		<h2 id="timer-h">Timer</h2>
		<div class="row">
			<div>
				<p class="name">WCA inspection</p>
				<p class="muted desc">15 seconds to look before the solve. Starting late adds +2, after 17 seconds it is a DNF.</p>
			</div>
			<label class="switch"><input type="checkbox" checked={settings.inspection} onchange={(e) => set({ inspection: e.currentTarget.checked })} /><span class="sr-only">WCA inspection</span></label>
		</div>
		<div class="row">
			<div>
				<p class="name">Spoken warnings</p>
				<p class="muted desc">Says “eight seconds” and “twelve seconds” during inspection.</p>
			</div>
			<label class="switch"><input type="checkbox" checked={settings.inspectionAlerts} onchange={(e) => set({ inspectionAlerts: e.currentTarget.checked })} /><span class="sr-only">Spoken warnings</span></label>
		</div>
		<div class="row">
			<div>
				<label class="name" for="hold">Hold time</label>
				<p class="muted desc">How long you hold space or the screen before the timer turns green.</p>
			</div>
			<div class="range">
				<input id="hold" type="range" min="0" max="1000" step="50" value={settings.holdMs} oninput={(e) => set({ holdMs: +e.currentTarget.value })} />
				<span class="mono">{(settings.holdMs / 1000).toFixed(2)} s</span>
			</div>
		</div>
		<div class="row">
			<div>
				<p class="name">While solving show</p>
				<p class="muted desc">Some cubers solve calmer without a running clock.</p>
			</div>
			<div use:pill class="segmented" role="group" aria-label="While solving show">
				<button aria-pressed={settings.timerDisplay === 'live'} onclick={() => set({ timerDisplay: 'live' })}>Live time</button>
				<button aria-pressed={settings.timerDisplay === 'seconds'} onclick={() => set({ timerDisplay: 'seconds' })}>Seconds</button>
				<button aria-pressed={settings.timerDisplay === 'hidden'} onclick={() => set({ timerDisplay: 'hidden' })}>Nothing</button>
			</div>
		</div>
	</section>

	<section class="group" aria-labelledby="camera-h" id="camera">
		<h2 id="camera-h">Camera splits</h2>
		<div class="row">
			<div>
				<p class="name">Film solves</p>
				<p class="muted desc">
					The webcam on this computer films each solve, and your GPU reads the moves for cross, F2L, OLL and PLL times. Saved in this browser only.
				</p>
			</div>
			<label class="switch"><input type="checkbox" checked={camera.enabled} onchange={(e) => setCamera({ enabled: e.currentTarget.checked })} /><span class="sr-only">Film solves</span></label>
		</div>
		<div class="row">
			<div>
				<label class="name" for="helper-url">Helper address</label>
				<p class="muted desc">Where <span class="mono">cubevision serve</span> listens. Start it with <span class="mono">scripts/serve.sh</span> in the cubevision folder.</p>
			</div>
			<input id="helper-url" class="input url" type="url" bind:value={helperUrl} onchange={saveUrl} spellcheck="false" />
		</div>
		<div class="row">
			<div>
				<p class="name">Check the camera</p>
				<p class="muted desc">Shows what the camera sees for 30 seconds, so you can put the cube where it reads well. Keep the light in front and soft: glare reads as white.</p>
			</div>
			<button class="btn btn--secondary" onclick={checkCamera} disabled={checking}>{checking ? 'Opening…' : 'Show camera'}</button>
		</div>
		{#if camera.device}
			<div class="row">
				<div>
					<p class="name">Models run on</p>
					<p class="muted desc">MIGraphX is the AMD GPU; cpu means the helper found no GPU and reads slower than the camera films.</p>
				</div>
				<p class="mono">{camera.device}</p>
			</div>
		{/if}
		{#if camera.status === 'error' && camera.error}
			<p class="note note--error" role="alert">{camera.error}</p>
		{/if}
		{#if preview}
			<div class="preview">
				<img src={preview} alt="The camera's view of the cube" width="1280" height="720" />
			</div>
		{/if}
	</section>

	<section class="group" aria-labelledby="train-h">
		<h2 id="train-h">F2L, OLL and PLL training</h2>
		<div class="row">
			<div>
				<p class="name">Time trainer solves</p>
				<p class="muted desc">Off: solve each case at your own pace and say how it went yourself. Untimed solves move Learn mode on but leave your times and DNF counts alone.</p>
			</div>
			<label class="switch"><input type="checkbox" checked={settings.trainTimer} onchange={(e) => set({ trainTimer: e.currentTarget.checked })} /><span class="sr-only">Time trainer solves</span></label>
		</div>
		<div class="row">
			<div>
				<p class="name">Grade Learn solves automatically</p>
				<p class="muted desc">Takes the grade your time earns and moves straight to the next case. You can still change it or mark the solve wrong until the next solve.</p>
			</div>
			<label class="switch"><input type="checkbox" checked={settings.autoGrade} onchange={(e) => set({ autoGrade: e.currentTarget.checked })} /><span class="sr-only">Grade Learn solves automatically</span></label>
		</div>
		<div class="row">
			<div>
				<p class="name">Mix the PLL into OLL scrambles</p>
				<p class="muted desc">Closer to a real solve, but scrambles grow from about 11 to about 15 moves.</p>
			</div>
			<label class="switch"><input type="checkbox" checked={settings.ollRandomPll} onchange={(e) => set({ ollRandomPll: e.currentTarget.checked })} /><span class="sr-only">Mix the PLL into OLL scrambles</span></label>
		</div>
		<div class="row">
			<div>
				<label class="name" for="f2l-target">F2L target time</label>
				<p class="muted desc">In Learn mode, faster than the target earns Good, under 75% of it Easy.</p>
			</div>
			<div class="range">
				<input id="f2l-target" type="range" min="1000" max="8000" step="250" value={settings.f2lTargetMs} oninput={(e) => set({ f2lTargetMs: +e.currentTarget.value })} />
				<span class="mono">{(settings.f2lTargetMs / 1000).toFixed(2)} s</span>
			</div>
		</div>
		<div class="row">
			<div>
				<label class="name" for="oll-target">OLL target time</label>
				<p class="muted desc">The same rule for OLL cases.</p>
			</div>
			<div class="range">
				<input id="oll-target" type="range" min="1000" max="8000" step="250" value={settings.ollTargetMs} oninput={(e) => set({ ollTargetMs: +e.currentTarget.value })} />
				<span class="mono">{(settings.ollTargetMs / 1000).toFixed(2)} s</span>
			</div>
		</div>
		<div class="row">
			<div>
				<label class="name" for="pll-target">PLL target time</label>
				<p class="muted desc">The same rule for PLL cases.</p>
			</div>
			<div class="range">
				<input id="pll-target" type="range" min="1000" max="8000" step="250" value={settings.pllTargetMs} oninput={(e) => set({ pllTargetMs: +e.currentTarget.value })} />
				<span class="mono">{(settings.pllTargetMs / 1000).toFixed(2)} s</span>
			</div>
		</div>
		<div class="row">
			<div>
				<label class="name" for="max-learning">New cases at a time</label>
				<p class="muted desc">Learn mode adds a new case only while fewer than this many cases are still being learned.</p>
			</div>
			<div class="range">
				<input id="max-learning" type="range" min="1" max="12" step="1" value={settings.maxLearning} oninput={(e) => set({ maxLearning: +e.currentTarget.value })} />
				<span class="mono">{settings.maxLearning}</span>
			</div>
		</div>
	</section>

	<section class="group" aria-labelledby="cross-h">
		<h2 id="cross-h">Cross trainer</h2>
		<div class="row">
			<div>
				<label class="name" for="cross-face">Cross colour</label>
				<p class="muted desc">Colour neutral compares the optimal cross on all six colours.</p>
			</div>
			<select id="cross-face" class="input" value={settings.crossFace} onchange={(e) => set({ crossFace: e.currentTarget.value as Face | 'all' })}>
				{#each faces as f (f)}
					<option value={f}>{f === 'all' ? 'Colour neutral' : COLOR_OF[f][0].toUpperCase() + COLOR_OF[f].slice(1)}</option>
				{/each}
			</select>
		</div>
	</section>

	<section class="group" aria-labelledby="look-h">
		<h2 id="look-h">Appearance</h2>
		<div class="row">
			<p class="name">Theme</p>
			<div use:pill class="segmented" role="group" aria-label="Theme">
				<button aria-pressed={settings.theme === 'system'} onclick={() => set({ theme: 'system' })}>System</button>
				<button aria-pressed={settings.theme === 'light'} onclick={() => set({ theme: 'light' })}>Light</button>
				<button aria-pressed={settings.theme === 'dark'} onclick={() => set({ theme: 'dark' })}>Dark</button>
			</div>
		</div>
	</section>

	<section class="group" aria-labelledby="data-h">
		<h2 id="data-h">Your data</h2>
		<div class="row">
			<div>
				<p class="name">Export a backup</p>
				<p class="muted desc">Every session, solve, training attempt and setting in one JSON file.</p>
			</div>
			<a class="btn btn--secondary" href="/api/export" download data-sveltekit-reload>Download backup</a>
		</div>
		<div class="row">
			<div>
				<p class="name">Import a file</p>
				<p class="muted desc">A plus2 backup, or a csTimer export (Export, then Export to file).</p>
			</div>
			<input bind:this={fileInput} type="file" accept=".json,.txt,application/json,text/plain" class="sr-only" tabindex="-1" aria-hidden="true" onchange={pick} />
			<button class="btn btn--secondary" onclick={() => fileInput.click()} disabled={busy}>Choose file</button>
		</div>

		{#if picked}
			<div class="import" aria-live="polite">
				<div class="import-head">
					<p class="name">{picked.file}</p>
					<p class="muted desc">
						{picked.parsed.source === 'cstimer' ? 'csTimer export' : 'plus2 backup'} with {describe(picked.counts)}.
					</p>
				</div>
				{#if picked.parsed.source === 'plus2'}
					<div use:pill class="segmented" role="group" aria-label="How to import">
						<button aria-pressed={mode === 'merge'} onclick={() => ((mode = 'merge'), (confirmReplace = false))}>Add to my data</button>
						<button aria-pressed={mode === 'replace'} onclick={() => (mode = 'replace')}>Replace everything</button>
					</div>
				{/if}
				<p class="muted desc">
					{#if mode === 'merge'}
						Sessions with the same name are joined, and solves you already have are skipped. Your settings stay as they are.
					{:else}
						Deletes every session, solve, training attempt and setting here, then restores the backup. A copy of the current data is saved to the data folder first.
					{/if}
				</p>
				<div class="actions">
					<button class="btn btn--primary" class:danger={confirmReplace} onclick={runImport} disabled={busy}>
						{busy ? 'Importing…' : mode === 'merge' ? `Import ${n(picked.counts.solves, 'solve')}` : confirmReplace ? 'Yes, replace my data' : 'Replace my data'}
					</button>
					<button class="btn btn--secondary" onclick={cancel} disabled={busy}>Cancel</button>
				</div>
			</div>
		{/if}
		{#if error}<p class="note note--error" role="alert">{error}</p>{/if}
		{#if done}<p class="note" role="status">{done}</p>{/if}
	</section>
</div>

<style>
	.narrow {
		max-width: calc(820px + 2 * var(--gut));
	}
	.status {
		min-height: 20px;
	}
	.group {
		margin-top: var(--s-7);
	}
	.group h2 {
		font-size: var(--t-h3);
		padding-bottom: var(--s-3);
		border-bottom: 1px solid var(--line);
	}
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--s-5);
		padding: var(--s-4) 0;
		border-bottom: 1px solid var(--line);
	}
	.name {
		font-weight: 500;
		display: block;
	}
	.desc {
		font-size: 15px;
		max-width: 52ch;
	}
	.range {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		flex: none;
	}
	.range input {
		width: 180px;
		accent-color: var(--action);
		height: 44px;
	}
	.range .mono {
		flex: none;
		width: 64px;
		text-align: right;
		white-space: nowrap;
	}
	.row > .btn {
		flex: none;
	}
	.import {
		display: grid;
		gap: var(--s-4);
		justify-items: start;
		padding: var(--s-5) 0;
		border-bottom: 1px solid var(--line);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
	}
	.btn--primary.danger {
		background: var(--p-hold);
		color: #fff;
	}
	:global([data-theme='dark']) .btn--primary.danger {
		color: var(--bg);
	}
	.note {
		margin-top: var(--s-4);
		font-size: 15px;
	}
	.note--error {
		color: var(--p-hold);
	}
	.url {
		flex: none;
		width: 260px;
	}
	.preview {
		display: grid;
		gap: var(--s-2);
		padding: var(--s-4) 0;
		border-bottom: 1px solid var(--line);
	}
	.preview img {
		width: 100%;
		height: auto;
		border-radius: var(--r-md);
		background: var(--surface);
	}
	select.input {
		flex: none;
		min-width: 180px;
	}
	@media (max-width: 639px) {
		.row {
			flex-direction: column;
			align-items: flex-start;
		}
		.range input {
			flex: 1;
			min-width: 0;
			width: auto;
		}
		.range {
			width: 100%;
		}
		.url,
		.row > .btn,
		.actions,
		.actions .btn {
			width: 100%;
		}
	}
</style>
