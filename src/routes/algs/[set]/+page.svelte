<script lang="ts">
	import { pill } from '#lib/motion.ts';
	import { untrack } from 'svelte';
	import CaseDiagram from '#lib/components/CaseDiagram.svelte';
	import { algsFor, casesFor, groupsFor, slotFor } from '#lib/cube/algs.ts';
	import { SLOT_LABEL, SLOTS, type Slot } from '#lib/cube/f2l.ts';
	import { settings, updateSettings } from '#lib/state.svelte.ts';
	import { formatTime } from '#lib/stats.ts';
	import { status, type Card } from '#lib/srs.ts';
	import { api } from '#lib/api.ts';
	import { persist } from '#lib/sync.svelte.ts';
	import { invalidateAll } from '$app/navigation';
	import type { PageProps } from './$types';

	let { data }: PageProps = $props();
	const set = $derived(data.set);
	const cases = $derived(casesFor(set));
	const groups = $derived(groupsFor(set));
	const cards = $derived(new Map<string, Card>(data.cards.map((c) => [c.case_id, c])));
	const stats = $derived(new Map(data.stats.map((s) => [s.case_id, s])));
	const selected = $derived(new Set(settings.selected[set]));

	let filter = $state<'all' | 'selected' | 'easy'>('all');
	/** F2L: which slot's diagrams and algorithms to show */
	let viewSlot = $state<Slot>(untrack(() => settings.f2lSlots[0] ?? 'FR'));
	let confirmReset = $state(false);

	function setSelected(ids: Set<string>) {
		updateSettings({ selected: { ...settings.selected, [set]: [...ids] } });
	}
	function toggle(id: string) {
		const s = new Set(selected);
		if (s.has(id)) s.delete(id);
		else s.add(id);
		setSelected(s);
	}
	function toggleGroup(g: string) {
		const ids = cases.filter((c) => c.group === g).map((c) => c.id);
		const s = new Set(selected);
		const allIn = ids.every((id) => s.has(id));
		ids.forEach((id) => (allIn ? s.delete(id) : s.add(id)));
		setSelected(s);
	}
	async function resetProgress() {
		if (!confirmReset) {
			confirmReset = true;
			return;
		}
		await persist('progress', () => api.del(`/api/train/${set}`));
		confirmReset = false;
		await invalidateAll();
	}

	const visible = (id: string, easy?: boolean) =>
		filter === 'all' || (filter === 'selected' && selected.has(id)) || (filter === 'easy' && easy);
	const statusLabel = { new: 'New', learning: 'Learning', review: 'Known' };
</script>

<svelte:head>
	<title>{set.toUpperCase()} algorithms · plus2</title>
</svelte:head>

<div class="wrap page">
	<div class="page-head" data-enter>
		<div>
			<h1>{set.toUpperCase()} algorithms</h1>
			<p class="muted">
				{#if set === 'f2l'}
					{cases.length} cases from the F2L sheets by Feliks Zemdegs and Andy Klise, numbered in sheet order. Cases 42 to 51 take a second slot along. Tick cases to practise them in Selected mode.
				{:else}
					{cases.length} cases from the algorithm sheets{set === 'oll' ? ', with CubeHead names and notes' : ''}. Tick cases to practise them in Selected mode.
				{/if}
			</p>
		</div>
		<div class="head-tools">
			{#if set === 'f2l'}
				<div use:pill class="segmented" role="group" aria-label="Slot shown">
					{#each SLOTS as sl (sl)}
						<button aria-pressed={viewSlot === sl} onclick={() => (viewSlot = sl)} title="{SLOT_LABEL[sl]} slot">{sl}</button>
					{/each}
				</div>
			{/if}
			<div use:pill class="segmented" role="group" aria-label="Filter">
				<button aria-pressed={filter === 'all'} onclick={() => (filter = 'all')}>All</button>
				<button aria-pressed={filter === 'selected'} onclick={() => (filter = 'selected')}>Selected · {selected.size}</button>
				{#if set === 'oll'}
					<button aria-pressed={filter === 'easy'} onclick={() => (filter = 'easy')}>Easy algs</button>
				{/if}
			</div>
			<a class="btn btn--secondary btn--sm" href="/train/{set}/stats">Times and progress</a>
			<a class="btn btn--primary btn--sm" href="/train/{set}?mode=selected" aria-disabled={!selected.size}>Practise selected</a>
		</div>
	</div>

	{#each groups as g (g)}
		{@const items = cases.filter((c) => c.group === g && visible(c.id, c.easy))}
		{#if items.length}
			{@const allIn = cases.filter((c) => c.group === g).every((c) => selected.has(c.id))}
			<section class="group" aria-labelledby="g-{g}">
				<div class="group__head">
					<h2 id="g-{g}">{g}</h2>
					<button class="link small" onclick={() => toggleGroup(g)}>{allIn ? 'Clear group' : 'Select group'}</button>
				</div>
				<ul class="cases">
					{#each items as c (c.id)}
						{@const st = stats.get(c.id)}
						{@const s = status(cards.get(c.id))}
						{@const sl = slotFor(c, viewSlot)}
						{@const algs = algsFor(c, sl)}
						<li class="card case" class:on={selected.has(c.id)}>
							<label class="case__pick">
								<input type="checkbox" class="checkbox" checked={selected.has(c.id)} onchange={() => toggle(c.id)} />
								<span class="sr-only">Select {c.name}</span>
							</label>
							<div class="case__top">
								<CaseDiagram {c} slot={sl} size={96} />
								<div class="case__meta">
									<h3>{c.name}</h3>
									<div class="pills">
										<span class="pill" data-tone={s}>{statusLabel[s]}</span>
										{#if c.easy}<span class="pill">Easy</span>{/if}
										{#if c.prob}<span class="pill">1/{c.prob}</span>{/if}
										{#if sl && sl !== viewSlot}<span class="pill">{SLOT_LABEL[sl]} slot</span>{/if}
									</div>
								</div>
							</div>
							<p class="alg main">{algs[0]}</p>
							{#if algs.length > 1}
								<ul class="alts">
									{#each algs.slice(1) as a (a)}<li class="alg">{a}</li>{/each}
								</ul>
							{/if}
							{#if c.hint}<p class="hint">{c.hint}</p>{/if}
							<dl class="case__stats">
								<div><dt class="label">Best</dt><dd class="mono">{formatTime(st?.best)}</dd></div>
								<div><dt class="label">Last 5</dt><dd class="mono">{formatTime(st?.recent)}</dd></div>
								<div><dt class="label">Tries</dt><dd class="mono">{st?.count ?? 0}</dd></div>
							</dl>
						</li>
					{/each}
				</ul>
			</section>
		{/if}
	{/each}

	<div class="reset">
		<button class="btn btn--secondary btn--sm" onclick={resetProgress}>
			{confirmReset ? `Confirm: reset all ${set.toUpperCase()} learning progress` : 'Reset learning progress'}
		</button>
	</div>
</div>

<style>
	.head-tools {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-3);
		align-items: center;
	}
	a[aria-disabled='true'] {
		opacity: 0.45;
		pointer-events: none;
	}
	.group {
		margin-top: var(--s-7);
	}
	.group__head {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--s-4);
		margin-bottom: var(--s-5);
		padding-bottom: var(--s-3);
		border-bottom: 1px solid var(--line);
	}
	.group__head h2 {
		font-size: var(--t-h3);
	}
	.small {
		font: 500 var(--t-small) var(--font-text);
		border: 0;
		padding: 10px 0;
		color: var(--muted);
	}
	.cases {
		list-style: none;
		margin: 0;
		padding: 0;
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
		gap: var(--s-4);
	}
	.case {
		position: relative;
		padding: var(--s-5);
		display: flex;
		flex-direction: column;
		gap: var(--s-3);
	}
	.case.on {
		border-color: color-mix(in oklab, var(--action) 60%, transparent);
		box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--action) 60%, transparent);
	}
	.case__pick {
		position: absolute;
		top: 8px;
		right: 8px;
		width: 44px;
		height: 44px;
		display: grid;
		place-items: center;
		cursor: pointer;
	}
	.case__top {
		display: flex;
		gap: var(--s-4);
		align-items: center;
		padding-right: var(--s-6);
	}
	.case__meta h3 {
		margin-bottom: var(--s-2);
	}
	.pills {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-1);
	}
	.main {
		font-weight: 500;
	}
	.alts {
		list-style: none;
		margin: calc(-1 * var(--s-2)) 0 0;
		padding: 0;
		color: var(--muted);
	}
	.alts li {
		font-size: 14px;
	}
	.hint {
		font-size: 15px;
		padding-left: var(--s-3);
		border-left: 2px solid var(--line);
		white-space: pre-line;
	}
	.case__stats {
		display: grid;
		grid-template-columns: repeat(3, 1fr);
		margin: auto 0 0;
		padding-top: var(--s-3);
		border-top: 1px solid var(--line);
	}
	.case__stats dd {
		margin: 2px 0 0;
		font-size: 15px;
	}
	.reset {
		margin-top: var(--s-8);
		display: flex;
		justify-content: flex-end;
	}
</style>
