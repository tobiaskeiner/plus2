<script lang="ts">
	import { formatTime, type sessionStats } from '#lib/stats.ts';
	import RollingNumber from './RollingNumber.svelte';

	let { stats }: { stats: ReturnType<typeof sessionStats> } = $props();
</script>

<div class="panel stats">
	<table>
		<thead>
			<tr>
				<th scope="col"><span class="sr-only">Statistic</span></th>
				<th scope="col" class="label">Current</th>
				<th scope="col" class="label">Best</th>
			</tr>
		</thead>
		<tbody>
			{#each stats.lines as l (l.key)}
				<tr>
					<th scope="row">{l.label}</th>
					<td class="mono tabular"><RollingNumber value={formatTime(l.current)} /></td>
					<td class="mono tabular best"><RollingNumber value={formatTime(l.best)} /></td>
				</tr>
			{/each}
		</tbody>
	</table>
	<p class="foot label">
		<span>{stats.count} solves{stats.dnfs ? ` · ${stats.dnfs} DNF` : ''}</span>
		<span>Mean <span class="mono tabular"><RollingNumber value={formatTime(stats.mean)} /></span></span>
	</p>
</div>

<style>
	.stats {
		padding: var(--s-3) var(--s-4) var(--s-3);
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 15px;
	}
	th,
	td {
		text-align: right;
		padding: 5px 0;
		font-weight: 400;
	}
	th[scope='row'] {
		text-align: left;
		font-weight: 500;
		color: var(--ink);
	}
	thead th {
		padding-bottom: var(--s-2);
	}
	tbody tr + tr {
		border-top: 1px solid var(--line);
	}
	.best {
		color: var(--ink);
		font-weight: 500;
	}
	td {
		color: var(--muted);
	}
	.foot {
		display: flex;
		justify-content: space-between;
		margin-top: var(--s-2);
		padding-top: var(--s-2);
		border-top: 1px solid var(--line);
	}
</style>
