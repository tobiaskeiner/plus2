/**
 * Numbers behind the OLL / PLL progress views. Pure functions over stored attempts,
 * so the trainer, the case list and the insights page all read the same figures.
 */
import { status, type Card, type CardStatus } from './srs';
import type { AlgCase } from './cube/algs';

export interface AttemptLike {
	case_id: string;
	mode: string;
	/** null: not solved (DNF or "I don't know it"), or solved without the timer */
	time_ms: number | null;
	grade: number | null;
	/** 1: solved without the timer; counts as a try, not as a DNF */
	untimed?: number;
	created_at: number;
}

/** Not solved: no time, and not because the timer was off. */
export const isDnf = (a: AttemptLike) => a.time_ms === null && !a.untimed;

const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);

/**
 * Mean of the newest `n` solved times against the `n` before them.
 * `delta` < 0 means the case got faster; it needs 3 or more times on each side.
 */
export function recentVsPrev(times: (number | null)[], n = 5) {
	const solved = times.filter((t): t is number => t !== null);
	const recentT = solved.slice(-n);
	const prevT = solved.slice(-2 * n, -n);
	const recent = mean(recentT);
	const prev = mean(prevT);
	const delta = recent !== null && prev !== null && recentT.length >= 3 && prevT.length >= 3 ? recent - prev : null;
	return { recent, prev, delta };
}

export interface CaseInsight {
	id: string;
	/** every attempt, DNFs and untimed ones included */
	tries: number;
	dnfs: number;
	best: number | null;
	mean: number | null;
	/** mean of the last 5 solved */
	recent: number | null;
	/** change of `recent` against the 5 before (ms, negative = faster) */
	delta: number | null;
	/** newest 20 timed attempts, oldest first, null for a DNF */
	last: (number | null)[];
	lastAt: number | null;
}

/** Attempts oldest first. */
export function caseInsights(attempts: AttemptLike[]): Map<string, CaseInsight> {
	const by = new Map<string, AttemptLike[]>();
	for (const a of attempts) {
		const l = by.get(a.case_id);
		if (l) l.push(a);
		else by.set(a.case_id, [a]);
	}
	const out = new Map<string, CaseInsight>();
	for (const [id, list] of by) {
		const times = list.filter((a) => !a.untimed).map((a) => a.time_ms);
		const solved = times.filter((t): t is number => t !== null);
		const rv = recentVsPrev(times);
		out.set(id, {
			id,
			tries: list.length,
			dnfs: times.length - solved.length,
			best: solved.length ? Math.min(...solved) : null,
			mean: mean(solved),
			recent: rv.recent,
			delta: rv.delta,
			last: times.slice(-20),
			lastAt: list[list.length - 1].created_at
		});
	}
	return out;
}

export interface DayPoint {
	/** local midnight, epoch ms */
	day: number;
	tries: number;
	dnfs: number;
	mean: number | null;
	cases: number;
}

/** One point per local day that has attempts, oldest first. */
export function dailyMeans(attempts: AttemptLike[]): DayPoint[] {
	const by = new Map<number, AttemptLike[]>();
	for (const a of attempts) {
		const d = new Date(a.created_at);
		const day = new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
		const l = by.get(day);
		if (l) l.push(a);
		else by.set(day, [a]);
	}
	return [...by.entries()]
		.sort((a, b) => a[0] - b[0])
		.map(([day, list]) => {
			const solved = list.map((a) => a.time_ms).filter((t): t is number => t !== null);
			return { day, tries: list.length, dnfs: list.filter(isDnf).length, mean: mean(solved), cases: new Set(list.map((a) => a.case_id)).size };
		});
}

export interface StatusCounts {
	new: number;
	learning: number;
	review: number;
}
export function statusCounts(ids: string[], cards: Map<string, Card>): StatusCounts {
	const c: StatusCounts = { new: 0, learning: 0, review: 0 };
	for (const id of ids) c[status(cards.get(id))]++;
	return c;
}

/**
 * Expected last-layer time: each case's recent mean weighted by how often it comes up.
 * PLL cases carry 1/prob; OLL cases count equally. Only practised cases take part.
 */
export function expectedTime(cases: AlgCase[], ins: Map<string, CaseInsight>): { ms: number | null; cover: number } {
	let w = 0,
		sum = 0,
		total = 0;
	for (const c of cases) {
		const weight = c.prob ? 1 / c.prob : 1;
		total += weight;
		const r = ins.get(c.id)?.recent;
		if (r == null) continue;
		w += weight;
		sum += r * weight;
	}
	return { ms: w ? sum / w : null, cover: total ? w / total : 0 };
}

export interface GroupInsight {
	group: string;
	total: number;
	practised: number;
	recent: number | null;
	known: number;
}
export function groupInsights(groups: string[], cases: AlgCase[], ins: Map<string, CaseInsight>, cards: Map<string, Card>): GroupInsight[] {
	return groups.map((g) => {
		const cs = cases.filter((c) => c.group === g);
		const rec = cs.map((c) => ins.get(c.id)?.recent).filter((r): r is number => r != null);
		return {
			group: g,
			total: cs.length,
			practised: rec.length,
			recent: mean(rec),
			known: cs.filter((c) => status(cards.get(c.id)) === 'review').length
		};
	});
}

/** What changed since `before`, a snapshot of statuses taken when the run started. */
export function runProgress(before: Map<string, CardStatus>, cards: Map<string, Card>): { started: string[]; mastered: string[] } {
	const started: string[] = [];
	const mastered: string[] = [];
	for (const [id, card] of cards) {
		const was = before.get(id) ?? 'new';
		const now = status(card);
		if (was === 'new' && now !== 'new') started.push(id);
		if (was !== 'review' && now === 'review') mastered.push(id);
	}
	return { started, mastered };
}
