/**
 * Camera analysis of a solve: what `cubevision serve` answers, kept with the solve, and the CFOP splits
 * read from it. Pure, so the server can check what it stores and the page can draw it.
 */

export interface AnalysisStep {
	/** cross, f2l1..f2l4, oll, pll */
	step: string;
	/** ms from the timer's start to the step's last move */
	end: number;
	/** ms from the step before's end to this step's end */
	duration: number;
	/** ms still before the step's first turn */
	recognition: number;
	moves: number;
	alg: string;
}

export interface SolveAnalysis {
	solved: boolean;
	warning: string | null;
	/** share of the frames read that the moves found explain */
	agreement: number | null;
	/** ms from the timer's start to the first turn */
	firstMove: number;
	/** ms from the first turn to the last */
	time: number;
	moves: number;
	tps: number | null;
	/** ms spent still between turns (pauses of 0.5 s or more) */
	pause: number;
	solution: string | null;
	steps: AnalysisStep[];
}

const STEP_NAMES = ['cross', 'f2l1', 'f2l2', 'f2l3', 'f2l4', 'oll', 'pll'];

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const str = (v: unknown, max = 400) => (typeof v === 'string' ? v.slice(0, max) : null);

/** The analysis in its stored shape, or null when `raw` is not one */
export function parseAnalysis(raw: unknown): SolveAnalysis | null {
	if (!raw || typeof raw !== 'object') return null;
	const r = raw as Record<string, unknown>;
	const steps = Array.isArray(r.steps) ? r.steps : [];
	const parsed: AnalysisStep[] = [];
	for (const s of steps.slice(0, STEP_NAMES.length)) {
		if (!s || typeof s !== 'object') return null;
		const o = s as Record<string, unknown>;
		const step = str(o.step, 8);
		const end = num(o.end);
		const duration = num(o.duration);
		if (!step || !STEP_NAMES.includes(step) || end === null || duration === null) return null;
		parsed.push({
			step,
			end,
			duration,
			recognition: num(o.recognition) ?? 0,
			moves: Math.max(0, Math.round(num(o.moves) ?? 0)),
			alg: str(o.alg) ?? ''
		});
	}
	const firstMove = num(r.firstMove);
	const time = num(r.time);
	if (firstMove === null || time === null) return null;
	return {
		solved: r.solved === true,
		warning: str(r.warning, 200),
		agreement: num(r.agreement),
		firstMove,
		time,
		moves: Math.max(0, Math.round(num(r.moves) ?? 0)),
		tps: num(r.tps),
		pause: num(r.pause) ?? 0,
		solution: str(r.solution, 2000),
		steps: parsed
	};
}

export type Phase = 'cross' | 'f2l' | 'oll' | 'pll';
export const PHASES: { key: Phase; label: string }[] = [
	{ key: 'cross', label: 'Cross' },
	{ key: 'f2l', label: 'F2L' },
	{ key: 'oll', label: 'OLL' },
	{ key: 'pll', label: 'PLL' }
];

export interface PhaseSplit {
	key: Phase;
	label: string;
	/** ms the phase took on the timer; the cross counts from the timer's start */
	ms: number;
	moves: number;
	/** ms still before the phase's first turn (F2L: the four pairs' pauses together) */
	recognition: number;
	/** turns per second while turning: moves over the phase's time less its recognition */
	tps: number | null;
	/** cubevision found no moves for it (an OLL or PLL skip) */
	skipped: boolean;
}

/** The four CFOP phases of a solve the moves were followed to the end in, or null */
export function cfopSplits(a: SolveAnalysis | null | undefined): PhaseSplit[] | null {
	if (!a || !a.solved || !a.steps.length) return null;
	const by = new Map(a.steps.map((s) => [s.step, s]));
	const endOf = (names: string[], fallback: number) => {
		const found = names.map((n) => by.get(n)).filter((s) => s !== undefined);
		return found.length ? Math.max(...found.map((s) => s.end)) : fallback;
	};
	const groups: Record<Phase, string[]> = { cross: ['cross'], f2l: ['f2l1', 'f2l2', 'f2l3', 'f2l4'], oll: ['oll'], pll: ['pll'] };
	let before = 0;
	return PHASES.map(({ key, label }) => {
		const steps = groups[key].map((n) => by.get(n)).filter((s) => s !== undefined);
		const end = endOf(groups[key], before);
		const ms = Math.max(0, end - before);
		before = end;
		const moves = steps.reduce((n, s) => n + s.moves, 0);
		const recognition = key === 'cross' ? 0 : steps.reduce((n, s) => n + s.recognition, 0);
		const turning = ms - recognition - (key === 'cross' ? a.firstMove : 0);
		return {
			key,
			label,
			ms,
			moves,
			recognition,
			tps: moves && turning > 0 ? (moves * 1000) / turning : null,
			skipped: moves === 0
		};
	});
}

/** The four pairs of F2L, each its time and moves, in the order solved */
export function f2lPairs(a: SolveAnalysis | null | undefined): { ms: number; moves: number; recognition: number }[] {
	if (!a?.solved) return [];
	return a.steps.filter((s) => s.step.startsWith('f2l')).map((s) => ({ ms: s.duration, moves: s.moves, recognition: s.recognition }));
}

/** The mean of each phase over the solves analysed to the end (null where fewer than two are) */
export function meanSplits(analyses: (SolveAnalysis | null | undefined)[]): Record<Phase, number> | null {
	const all = analyses.map(cfopSplits).filter((s) => s !== null);
	if (all.length < 2) return null;
	const mean = (k: Phase) => all.reduce((n, s) => n + s.find((p) => p.key === k)!.ms, 0) / all.length;
	return { cross: mean('cross'), f2l: mean('f2l'), oll: mean('oll'), pll: mean('pll') };
}

/** A few plain facts about one solve, the most telling first */
export function solveInsights(a: SolveAnalysis, mean: Record<Phase, number> | null): string[] {
	const splits = cfopSplits(a);
	if (!splits) return [];
	const out: string[] = [];
	const s = (ms: number) => (ms / 1000).toFixed(2);
	if (mean) {
		// The phase furthest over its session mean, when one is over by a tenth of a second or more
		const worst = splits.map((p) => ({ p, over: p.ms - mean[p.key] })).sort((x, y) => y.over - x.over)[0];
		if (worst.over >= 100) out.push(`${worst.p.label} was ${s(worst.over)} s slower than your session mean.`);
		const best = splits.map((p) => ({ p, under: mean[p.key] - p.ms })).sort((x, y) => y.under - x.under)[0];
		if (best.under >= 100) out.push(`${best.p.label} was ${s(best.under)} s faster than your session mean.`);
	}
	const pairs = f2lPairs(a);
	if (pairs.length === 4) {
		const slow = pairs.reduce((m, p, i) => (p.ms > pairs[m].ms ? i : m), 0);
		out.push(`Pair ${slow + 1} was your slowest pair: ${s(pairs[slow].ms)} s and ${pairs[slow].moves} moves.`);
	}
	const lookahead = splits.reduce((n, p) => n + p.recognition, 0);
	if (lookahead >= 500) out.push(`You paused ${s(lookahead)} s in total before F2L pairs, OLL and PLL.`);
	const cross = splits[0];
	if (cross.moves > 8) out.push(`The cross took ${cross.moves} moves. Most crosses can be done in 8 or fewer.`);
	const skipped = splits.filter((p) => p.skipped && (p.key === 'oll' || p.key === 'pll'));
	for (const p of skipped) out.push(`${p.label} skip.`);
	return out.slice(0, 4);
}
