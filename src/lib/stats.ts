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
	// round first, so 59.996 s reads 1:00.00 and not 60.00
	const scale = 10 ** digits;
	const total = Math.round((ms / 1000) * scale) / scale;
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

/** The records plus2 celebrates and lists: the best single and the best of each longer average. */
export const RECORD_KEYS = ['single', 'ao5', 'ao12', 'ao50', 'ao100'] as const;
export type RecordKey = (typeof RECORD_KEYS)[number];
export const RECORD_LABEL: Record<RecordKey, string> = { single: 'Single', ao5: 'ao5', ao12: 'ao12', ao50: 'ao50', ao100: 'ao100' };
const WINDOW: Record<RecordKey, number> = { single: 1, ao5: 5, ao12: 12, ao50: 50, ao100: 100 };

export interface Best {
	value: number;
	/** when it was set: the time of the solve that completed it */
	at: number;
}

/**
 * The best single and averages of one session, with when each was set. Solves oldest first.
 * Averages never span sessions, as in csTimer and at competitions. DNF results are not records.
 */
export function sessionBests(solves: (SolveLike & { created_at: number })[]): Partial<Record<RecordKey, Best>> {
	const times = solves.map(effective);
	const out: Partial<Record<RecordKey, Best>> = {};
	for (const key of RECORD_KEYS) {
		const n = WINDOW[key];
		const values = n === 1 ? times : rolling(times, n);
		let best: Best | undefined;
		values.forEach((v, i) => {
			if (v === null || v === DNF) return;
			if (!best || v < best.value) best = { value: v, at: solves[i].created_at };
		});
		if (best) out[key] = best;
	}
	return out;
}

export interface NewBest {
	key: RecordKey;
	label: string;
	value: number;
	/** the record it beat */
	prev: number;
	/** 'all': best in every session; 'session': best in this one */
	scope: 'all' | 'session';
}

/** Faster by at least the hundredth the times are shown in: 9.871 against 9.874 is a tie. */
const faster = (a: number, b: number) => Math.round(a / 10) < Math.round(b / 10);

/** A session needs this many solves before beating its own best is worth a mention. */
export const SESSION_BEST_FROM = 12;

/**
 * The records the newest solve set: compares the session without it (`before`) with the session
 * with it (`after`), and `elsewhere`, the bests of every other session. A first single or a first
 * ao5 is no record: there has to be one to beat.
 */
export function newBests(before: SolveLike[], after: SolveLike[], elsewhere: Partial<Record<RecordKey, number>>): NewBest[] {
	const was = sessionStats(before).lines;
	const now = sessionStats(after).lines;
	const out: NewBest[] = [];
	for (const key of RECORD_KEYS) {
		const b = now.find((l) => l.key === key);
		if (!b || b.best === null || b.best === DNF || b.current !== b.best) continue;
		const inSession = was.find((l) => l.key === key)?.best ?? null;
		const prevSession = inSession === null || inSession === DNF ? null : inSession;
		const other = elsewhere[key] ?? null;
		const prevAll = prevSession === null ? other : other === null ? prevSession : Math.min(prevSession, other);
		if (prevAll !== null && faster(b.best, prevAll)) out.push({ key, label: RECORD_LABEL[key], value: b.best, prev: prevAll, scope: 'all' });
		else if (prevSession !== null && faster(b.best, prevSession) && before.length >= SESSION_BEST_FROM)
			out.push({ key, label: RECORD_LABEL[key], value: b.best, prev: prevSession, scope: 'session' });
	}
	return out;
}
