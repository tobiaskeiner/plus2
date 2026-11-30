<script lang="ts">
	import { onMount } from 'svelte';
	import CubeNet from './CubeNet.svelte';
	import SolveInsights from './SolveInsights.svelte';
	import type { Phase, SolveAnalysis } from '#lib/analysis.ts';
	import { formatSolve, type Penalty } from '#lib/stats.ts';
	import { applyAlg, SOLVED } from '#lib/cube/cube.ts';

	interface Props {
		solve: {
			id: number;
			time_ms: number;
			penalty: Penalty;
			scramble: string;
			comment: string;
			created_at: number;
			analysis?: SolveAnalysis | null;
		};
		index: number;
		/** the session's mean splits, to compare with */
		mean?: Record<Phase, number> | null;
		/** the camera is still reading this solve */
		pending?: boolean;
		onclose: () => void;
		onpenalty: (p: Penalty) => void;
		ondelete: () => void;
		oncomment: (c: string) => void;
	}
	let { solve, index, mean = null, pending = false, onclose, onpenalty, ondelete, oncomment }: Props = $props();
	let dialog: HTMLDialogElement;
	let comment = $state('');
	let copied = $state(false);

	onMount(() => {
		comment = solve.comment;
		dialog.showModal();
	});

	const cubeState = $derived.by(() => {
		try {
			return applyAlg(SOLVED, solve.scramble);
		} catch {
			return SOLVED;
		}
	});

	function close() {
		dialog.close();
	}
	/** Every way out (button, backdrop, Escape) keeps the note. */
	function onDialogClose() {
		if (comment !== solve.comment) oncomment(comment);
		onclose();
	}

	async function copy() {
		await navigator.clipboard?.writeText(`${formatSolve(solve)}   ${solve.scramble}`);
		copied = true;
		setTimeout(() => (copied = false), 1400);
	}
</script>

<dialog bind:this={dialog} class="dlg panel" onclose={onDialogClose} onclick={(e) => e.target === dialog && close()}>
	<div class="head">
		<div>
			<p class="label">Solve {index + 1} · {new Date(solve.created_at).toLocaleString()}</p>
			<h2 class="mono tabular time">{formatSolve(solve)}</h2>
		</div>
		<button class="icon-btn" aria-label="Close" onclick={close}>
			<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
		</button>
	</div>
	{#if solve.scramble}
		<p class="alg scr">{solve.scramble}</p>
		<div class="net"><CubeNet state={cubeState} width={200} /></div>
	{/if}
	{#if solve.analysis || pending}
		<div class="splits">
			<SolveInsights analysis={solve.analysis ?? null} {pending} {mean} details />
		</div>
	{/if}
	<div class="field">
		<label for="solve-comment">Note</label>
		<input id="solve-comment" class="input" bind:value={comment} maxlength="500" placeholder="Lockup on the last pair" />
	</div>
	<div class="row">
		<button class="btn btn--secondary btn--sm" aria-pressed={solve.penalty === 'none'} onclick={() => onpenalty('none')}>No penalty</button>
		<button class="btn btn--secondary btn--sm" aria-pressed={solve.penalty === '+2'} onclick={() => onpenalty('+2')}>+2</button>
		<button class="btn btn--secondary btn--sm" aria-pressed={solve.penalty === 'dnf'} onclick={() => onpenalty('dnf')}>DNF</button>
		<span class="spacer"></span>
		<button class="btn btn--secondary btn--sm" onclick={copy}>{copied ? 'Copied' : 'Copy'}</button>
		<button class="btn btn--secondary btn--sm danger" onclick={ondelete}>Delete</button>
	</div>
</dialog>

<style>
	.head {
		display: flex;
		justify-content: space-between;
		align-items: start;
		margin: -8px -8px var(--s-4) 0;
	}
	.time {
		font-size: 40px;
		letter-spacing: -0.04em;
		margin-top: var(--s-1);
		font-family: var(--font-mono);
	}
	.scr {
		margin-bottom: var(--s-4);
	}
	.net {
		margin-bottom: var(--s-5);
	}
	.splits {
		margin-bottom: var(--s-5);
		padding-top: var(--s-4);
		border-top: 1px solid var(--line);
	}
	.row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-5);
	}
	.row :global(.btn[aria-pressed='true']) {
		background: var(--ink);
		color: var(--bg);
	}
	.spacer {
		flex: 1;
	}
	.danger {
		color: var(--p-hold);
	}
</style>
