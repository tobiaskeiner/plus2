<script lang="ts">
	import { cfopSplits, f2lPairs, solveInsights, type Phase, type SolveAnalysis } from '#lib/analysis.ts';

	interface Props {
		analysis: SolveAnalysis | null;
		/** the camera helper is still reading the solve */
		pending?: boolean;
		/** why the solve could not be read */
		error?: string;
		/** each phase's session mean, to compare with */
		mean?: Record<Phase, number> | null;
		/** show every step's moves */
		details?: boolean;
	}
	let { analysis, pending = false, error = '', mean = null, details = false }: Props = $props();

	const splits = $derived(cfopSplits(analysis));
	const total = $derived(splits ? splits.reduce((n, p) => n + p.ms, 0) : 0);
	const insights = $derived(analysis && splits ? solveInsights(analysis, mean) : []);
	const pairs = $derived(f2lPairs(analysis));
	const s = (ms: number) => (ms / 1000).toFixed(2);
	const delta = (ms: number) => `${ms > 0 ? '+' : '−'}${Math.abs(ms / 1000).toFixed(2)}`;
	const stepLabel: Record<string, string> = {
		cross: 'Cross',
		f2l1: 'Pair 1',
		f2l2: 'Pair 2',
		f2l3: 'Pair 3',
		f2l4: 'Pair 4',
		oll: 'OLL',
		pll: 'PLL'
	};
</script>

<section class="insights" aria-label="Solve splits" aria-busy={pending}>
	<div class="head">
		<h2 class="label">Splits</h2>
		{#if splits && analysis}
			<p class="label tabular">{analysis.moves} moves · {analysis.tps?.toFixed(2) ?? '–'} TPS</p>
		{/if}
	</div>

	{#if pending}
		<div class="state">
			<span class="dot" aria-hidden="true"></span>
			<p class="muted">Reading the solve from the camera…</p>
		</div>
	{:else if splits && analysis}
		<div class="bar" aria-hidden="true">
			{#each splits as p (p.key)}
				<span class="seg seg--{p.key}" style:flex-grow={Math.max(p.ms, 1)} title="{p.label} {s(p.ms)} s"></span>
			{/each}
		</div>
		<dl class="phases">
			{#each splits as p (p.key)}
				<div class="phase">
					<dt><span class="swatch seg--{p.key}" aria-hidden="true"></span>{p.label}</dt>
					<dd class="mono tabular time">{p.skipped ? 'Skip' : s(p.ms)}</dd>
					<dd class="meta tabular">{p.skipped ? 'No moves' : `${p.moves} moves`}</dd>
					<dd class="meta tabular">{p.tps ? `${p.tps.toFixed(1)} TPS` : ' '}</dd>
					{#if mean}
						{@const d = p.ms - mean[p.key]}
						<dd class="meta tabular" class:faster={d < -50} class:slower={d > 50}>
							{delta(d)} <span class="muted">vs mean</span>
						</dd>
					{/if}
				</div>
			{/each}
		</dl>
		{#if insights.length}
			<ul class="notes">
				{#each insights as line (line)}
					<li>{line}</li>
				{/each}
			</ul>
		{/if}
		{#if details}
			<details class="steps">
				<summary>Moves per step</summary>
				<ol>
					{#each analysis.steps as st (st.step)}
						<li>
							<span class="label">{stepLabel[st.step] ?? st.step}</span>
							<span class="mono tabular when">{s(st.duration)}</span>
							<span class="alg mono">{st.alg || '–'}</span>
						</li>
					{/each}
				</ol>
				{#if pairs.length}
					<p class="muted small tabular">
						Recognition before each pair: {pairs.map((p) => s(p.recognition)).join(', ')} s
					</p>
				{/if}
			</details>
		{/if}
	{:else}
		<p class="muted state">
			{error || analysis?.warning || 'The camera could not follow this solve to the end.'}
		</p>
	{/if}
</section>

<style>
	.insights {
		display: grid;
		gap: var(--s-4);
	}
	.head {
		display: flex;
		justify-content: space-between;
		align-items: baseline;
		gap: var(--s-3);
	}
	.head h2 {
		font-family: var(--font-text);
		letter-spacing: 0;
		font-size: var(--t-label);
	}
	.state {
		display: flex;
		align-items: center;
		gap: var(--s-3);
		min-height: 92px;
		font-size: var(--t-small);
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--action);
		animation: pulse 1.2s var(--ease) infinite;
	}
	@keyframes pulse {
		50% {
			opacity: 0.25;
		}
	}
	@media (prefers-reduced-motion: reduce) {
		.dot {
			animation: none;
		}
	}
	.bar {
		display: flex;
		gap: 2px;
		height: 10px;
		border-radius: 999px;
		overflow: hidden;
	}
	.seg {
		flex-basis: 0;
		min-width: 3px;
	}
	.seg--cross {
		background: color-mix(in oklab, var(--viz-1) 40%, var(--bg));
	}
	.seg--f2l {
		background: var(--viz-1);
	}
	.seg--oll {
		background: color-mix(in oklab, var(--viz-2) 55%, var(--bg));
	}
	.seg--pll {
		background: var(--viz-2);
	}
	.phases {
		display: grid;
		grid-template-columns: repeat(4, minmax(0, 1fr));
		gap: var(--s-4);
		margin: 0;
	}
	.phase dt {
		display: flex;
		align-items: center;
		gap: 6px;
		font-size: var(--t-label);
		font-weight: 500;
		color: var(--muted);
	}
	.swatch {
		width: 8px;
		height: 8px;
		border-radius: 2px;
	}
	.phase dd {
		margin: 0;
	}
	.time {
		font-size: var(--t-stat);
		font-weight: 500;
		letter-spacing: -0.03em;
		margin-top: var(--s-1) !important;
	}
	.meta {
		font-size: var(--t-label);
		color: var(--muted);
	}
	.faster {
		color: var(--p-ready);
	}
	.slower {
		color: var(--p-hold);
	}
	.notes {
		margin: 0;
		padding: var(--s-3) 0 0;
		list-style: none;
		border-top: 1px solid var(--line);
		display: grid;
		gap: var(--s-1);
		font-size: var(--t-small);
	}
	.notes li::before {
		content: '';
		display: inline-block;
		width: 4px;
		height: 4px;
		border-radius: 50%;
		background: var(--muted);
		margin: 0 var(--s-2) 3px 0;
	}
	.steps summary {
		cursor: pointer;
		font-size: var(--t-small);
		font-weight: 500;
		min-height: 44px;
		display: flex;
		align-items: center;
	}
	.steps ol {
		list-style: none;
		margin: 0 0 var(--s-3);
		padding: 0;
		display: grid;
		gap: var(--s-2);
	}
	.steps li {
		display: grid;
		grid-template-columns: 56px 48px minmax(0, 1fr);
		gap: var(--s-3);
		align-items: baseline;
	}
	.when {
		font-size: var(--t-small);
		text-align: right;
	}
	.alg {
		font-size: var(--t-small);
		overflow-wrap: anywhere;
	}
	.small {
		font-size: var(--t-label);
	}
	@media (max-width: 639px) {
		.phases {
			grid-template-columns: repeat(2, minmax(0, 1fr));
		}
	}
</style>
