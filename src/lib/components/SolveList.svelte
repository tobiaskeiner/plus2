<script lang="ts">
	import { flip } from 'svelte/animate';
	import { formatSolve, formatTime, rolling, effective, type Penalty } from '#lib/stats.ts';
	import { reduced, rowIn, easeEnter } from '#lib/motion.ts';

	interface Props {
		solves: { id: number; time_ms: number; penalty: Penalty; comment?: string; created_at?: number }[];
		onopen: (index: number) => void;
	}
	let { solves, onopen }: Props = $props();

	const ao5 = $derived(rolling(solves.map(effective), 5));
	const best = $derived(Math.min(...solves.map(effective)));
	// a long session would render thousands of rows (and on a phone, where the list doesn't scroll on its own, a page
	// as tall as the session): show the newest ones and more on request
	const PAGE = 50;
	let shown = $state(PAGE);
	const rows = $derived(solves.map((s, i) => ({ s, i, ao5: ao5[i] })).reverse());
	const visible = $derived(rows.slice(0, shown));
	// only a solve just done slides in: a session switch or "show more" just shows its rows
	const fresh = (node: Element, { at }: { at?: number }) => (at !== undefined && Date.now() - at < 4000 ? rowIn(node) : { duration: 0 });
	// rows are keyed by id, which changes once the server has a solve: that must not look like a new row
	const key = (r: (typeof rows)[number]) => (r.s.created_at === undefined ? `id:${r.s.id}` : `${r.s.created_at}:${r.s.time_ms}`);
</script>

<div class="panel list">
	<div class="list__head label">
		<span>#</span><span>Time</span><span>ao5</span>
	</div>
	{#if rows.length === 0}
		<p class="empty muted">No solves in this session yet. Hold space to start your first one.</p>
	{:else}
		<ol reversed>
			{#each visible as r (key(r))}
				<li in:fresh={{ at: r.s.created_at }} animate:flip={{ duration: reduced() ? 0 : 320, easing: easeEnter }}>
					<button onclick={() => onopen(r.i)} aria-label="Solve {r.i + 1}: {formatSolve(r.s)}">
						<span class="idx label tabular">{r.i + 1}</span>
						<span class="mono tabular t" class:pb={effective(r.s) === best && r.s.penalty !== 'dnf'}>{formatSolve(r.s)}</span>
						<span class="mono tabular a">{formatTime(r.ao5)}</span>
					</button>
				</li>
			{/each}
		</ol>
		{#if rows.length > shown}
			<button class="more" onclick={() => (shown += PAGE)}>
				Show {Math.min(PAGE, rows.length - shown)} more <span class="muted">· {rows.length - shown} older</span>
			</button>
		{/if}
	{/if}
</div>

<style>
	.list {
		display: flex;
		flex-direction: column;
		min-height: 0;
		flex: 1;
		overflow: hidden;
	}
	.list__head,
	li button {
		display: grid;
		grid-template-columns: 48px 1fr 1fr;
		align-items: center;
		padding: 0 var(--s-4);
	}
	.list__head {
		height: 36px;
		border-bottom: 1px solid var(--line);
	}
	.list__head span:not(:first-child),
	.t,
	.a {
		text-align: right;
	}
	ol {
		list-style: none;
		margin: 0;
		padding: 0;
		overflow-y: auto;
		max-height: 420px;
		overscroll-behavior: contain;
	}
	li + li {
		border-top: 1px solid var(--line);
	}
	li button {
		width: 100%;
		min-height: 40px;
		border: 0;
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: 15px;
		cursor: pointer;
		text-align: left;
		transition: background-color var(--m-out) var(--ease);
	}
	@media (hover: hover) {
		li button:hover {
			background: color-mix(in oklab, var(--ink) 5%, transparent);
			transition-duration: var(--m-in);
		}
	}
	.a {
		color: var(--muted);
	}
	.pb {
		color: var(--action);
		font-weight: 600;
	}
	.more {
		flex: none;
		min-height: 44px;
		border: 0;
		border-top: 1px solid var(--line);
		background: transparent;
		color: var(--ink);
		font: inherit;
		font-size: 14px;
		cursor: pointer;
		transition: background-color var(--m-out) var(--ease);
	}
	@media (hover: hover) {
		.more:hover {
			background: color-mix(in oklab, var(--ink) 5%, transparent);
			transition-duration: var(--m-in);
		}
	}
	.more:active {
		background: color-mix(in oklab, var(--ink) 9%, transparent);
	}
	.empty {
		padding: var(--s-5) var(--s-4);
		font-size: 15px;
	}
	@media (max-width: 1023px) {
		ol {
			max-height: none;
		}
	}
</style>
