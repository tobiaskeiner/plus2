<script lang="ts">
	import { settings, updateSettings } from '#lib/state.svelte.ts';
	import { COLOR_OF } from '#lib/cube/cross.ts';
	import type { Face } from '#lib/cube/cube.ts';

	const faces: (Face | 'all')[] = ['U', 'D', 'F', 'B', 'R', 'L', 'all'];
	let saved = $state(false);
	let t: ReturnType<typeof setTimeout>;
	function set(patch: Parameters<typeof updateSettings>[0]) {
		updateSettings(patch);
		saved = true;
		clearTimeout(t);
		t = setTimeout(() => (saved = false), 1200);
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
			<div class="segmented" role="group" aria-label="While solving show">
				<button aria-pressed={settings.timerDisplay === 'live'} onclick={() => set({ timerDisplay: 'live' })}>Live time</button>
				<button aria-pressed={settings.timerDisplay === 'seconds'} onclick={() => set({ timerDisplay: 'seconds' })}>Seconds</button>
				<button aria-pressed={settings.timerDisplay === 'hidden'} onclick={() => set({ timerDisplay: 'hidden' })}>Nothing</button>
			</div>
		</div>
	</section>

	<section class="group" aria-labelledby="train-h">
		<h2 id="train-h">OLL and PLL training</h2>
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
				<label class="name" for="oll-target">OLL target time</label>
				<p class="muted desc">In Learn mode, faster than the target earns Good, under 75% of it Easy.</p>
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
			<div class="segmented" role="group" aria-label="Theme">
				<button aria-pressed={settings.theme === 'system'} onclick={() => set({ theme: 'system' })}>System</button>
				<button aria-pressed={settings.theme === 'light'} onclick={() => set({ theme: 'light' })}>Light</button>
				<button aria-pressed={settings.theme === 'dark'} onclick={() => set({ theme: 'dark' })}>Dark</button>
			</div>
		</div>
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
		width: 64px;
		text-align: right;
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
			width: 100%;
		}
		.range {
			width: 100%;
		}
	}
</style>
