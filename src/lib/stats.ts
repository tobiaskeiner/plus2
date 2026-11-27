export type Penalty = 'none' | '+2' | 'dnf';

export interface SolveLike {
	time_ms: number;
	penalty: Penalty;
}

export const DNF = Infinity;

export function effective(s: SolveLike): number {
	if (s.penalty === 'dnf') return DNF;
	return s.time_ms + (s.penalty === '+2' ? 2000 : 0);
}

/**
 * WCA-style average of the given times (already effective).
 * n=3 is a mean of 3. Otherwise trims ceil(5%) on each side (ao5/ao12: 1, ao50: 3, ao100: 5).
 */
export function averageOf(times: number[]): number | null {
	const n = times.length;
	if (n === 0) return null;
	if (n <= 3) {
		if (times.some((t) => t === DNF)) return DNF;
		return times.reduce((a, b) => a + b, 0) / n;
	}
	const trim = Math.ceil(n * 0.05);
	const dnfs = times.filter((t) => t === DNF).length;
	if (dnfs > trim) return DNF;
	const sorted = times.slice().sort((a, b) => a - b);
	const kept = sorted.slice(trim, n - trim);
	return kept.reduce((a, b) => a + b, 0) / kept.length;
}

/** Rolling averages of window n, aligned to index (null where not enough solves). */
export function rolling(times: number[], n: number): (number | null)[] {
	return times.map((_, i) => (i + 1 < n ? null : averageOf(times.slice(i + 1 - n, i + 1))));
}

export interface StatLine {
	key: string;
	label: string;
	current: number | null;
	best: number | null;
}

export const WINDOWS = [3, 5, 12, 50, 100];

/** Solves in chronological order (oldest first). */
export function sessionStats(solves: SolveLike[]) {
	const times = solves.map(effective);
	const valid = times.filter((t) => t !== DNF);
	const single: StatLine = {
		key: 'single',
		label: 'Single',
		current: times.length ? times[times.length - 1] : null,
		best: valid.length ? Math.min(...valid) : null
	};
	const lines: StatLine[] = [single];
	for (const n of WINDOWS) {
		const r = rolling(times, n).filter((x): x is number => x !== null);
		if (!r.length) {
			lines.push({ key: 'ao' + n, label: 'ao' + n, current: null, best: null });
			continue;
		}
		lines.push({ key: 'ao' + n, label: 'ao' + n, current: r[r.length - 1], best: Math.min(...r) });
	}
	const mean = valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
	const worst = valid.length ? Math.max(...valid) : null;
	return {
		count: solves.length,
		dnfs: times.length - valid.length,
		mean,
		worst,
		lines
	};
}

export function formatTime(ms: number | null | undefined, digits = 2): string {
	if (ms === null || ms === undefined) return '–';
	if (ms === DNF) return 'DNF';
	const total = ms / 1000;
	const m = Math.floor(total / 60);
	const s = total - m * 60;
	const sec = s.toFixed(digits);
	if (m === 0) return sec;
	return `${m}:${s < 10 ? '0' : ''}${sec}`;
}

export function formatSolve(s: SolveLike): string {
	if (s.penalty === 'dnf') return `DNF`;
	const t = formatTime(effective(s));
	return s.penalty === '+2' ? `${t}+` : t;
}

export function median(xs: number[]): number | null {
	if (!xs.length) return null;
	const s = xs.slice().sort((a, b) => a - b);
	const m = s.length >> 1;
	return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
