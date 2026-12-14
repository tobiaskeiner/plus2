/**
 * Numbers behind the Activity page: days practised, streaks, weekly volume and milestones.
 * Pure functions over timestamps. Days are the browser's local days, weeks start on Monday.
 */

export type ActivityKind = 'solve' | 'train' | 'cross';
export const KINDS: ActivityKind[] = ['solve', 'train', 'cross'];

export interface ActivityEvent {
	t: number;
	kind: ActivityKind;
	/** time on the clock, null when there was none (DNF in a trainer, untimed) */
	ms: number | null;
}

export interface DayTotals {
	solve: number;
	train: number;
	cross: number;
	ms: number;
}

const empty = (): DayTotals => ({ solve: 0, train: 0, cross: 0, ms: 0 });
export const total = (d: DayTotals | undefined, kind: ActivityKind | 'all' = 'all') =>
	!d ? 0 : kind === 'all' ? d.solve + d.train + d.cross : d[kind];

/** Midnight (local) of the day `t` falls on. */
export function dayStart(t: number): number {
	const d = new Date(t);
	d.setHours(0, 0, 0, 0);
	return d.getTime();
}
/** `n` calendar days after `day`, right across daylight saving changes. */
export function addDays(day: number, n: number): number {
	const d = new Date(day);
	d.setDate(d.getDate() + n);
	return d.getTime();
}
/** Midnight of the Monday that starts `t`'s week. */
export function weekStart(t: number): number {
	const d = new Date(dayStart(t));
	return addDays(d.getTime(), -((d.getDay() + 6) % 7));
}

/** Totals per day, keyed by `dayStart`. */
export function byDay(events: ActivityEvent[]): Map<number, DayTotals> {
	const m = new Map<number, DayTotals>();
	for (const e of events) {
		const k = dayStart(e.t);
		let d = m.get(k);
		if (!d) m.set(k, (d = empty()));
		d[e.kind]++;
		if (e.ms !== null) d.ms += e.ms;
	}
	return m;
}

export interface Cell {
	day: number;
	count: number;
	/** 0 nothing, 1–4 by rank among the active days shown */
	level: number;
}
export interface YearGrid {
	/** columns, Monday first; null for days after today */
	weeks: (Cell | null)[][];
	/** the column each month starts in, for the labels above */
	months: { col: number; day: number }[];
	activeDays: number;
	count: number;
}

/** The GitHub-style year: `weeks` columns ending with the week of `today`. */
export function yearGrid(days: Map<number, DayTotals>, today: number, kind: ActivityKind | 'all' = 'all', weeks = 53): YearGrid {
	const end = dayStart(today);
	const first = addDays(weekStart(end), -7 * (weeks - 1));
	const cols: (Cell | null)[][] = [];
	const counts: number[] = [];
	const months: { col: number; day: number }[] = [];
	let lastMonth = -1;
	for (let w = 0; w < weeks; w++) {
		const col: (Cell | null)[] = [];
		for (let i = 0; i < 7; i++) {
			const day = addDays(first, w * 7 + i);
			if (day > end) {
				col.push(null);
				continue;
			}
			const count = total(days.get(day), kind);
			if (count) counts.push(count);
			col.push({ day, count, level: 0 });
			// a month is labelled at the first column that holds its 1st (or the grid's first column)
			const m = new Date(day).getMonth();
			if (m !== lastMonth && (new Date(day).getDate() <= 7 || w === 0) && i === 0) {
				months.push({ col: w, day });
				lastMonth = m;
			}
		}
		cols.push(col);
	}
	// graded by rank among the active days shown, so one huge day doesn't wash the rest out
	const sorted = counts.slice().sort((a, b) => a - b);
	const below = (c: number) => {
		let lo = 0;
		let hi = sorted.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (sorted[mid] < c) lo = mid + 1;
			else hi = mid;
		}
		return lo;
	};
	for (const col of cols)
		for (const c of col) if (c && c.count) c.level = sorted.length < 2 ? 4 : 1 + Math.floor((3 * below(c.count)) / (sorted.length - 1));
	// a label squeezed against the next one reads as clutter: drop the first if it has under 3 columns
	if (months.length > 1 && months[1].col - months[0].col < 3) months.shift();
	// and one in the last two columns has no room to be read
	if (months.length && months[months.length - 1].col > weeks - 3) months.pop();
	return { weeks: cols, months, activeDays: counts.length, count: counts.reduce((a, b) => a + b, 0) };
}

export interface Streaks {
	/** days in a row up to today, or up to yesterday while today is still open */
	current: number;
	longest: number;
	/** the day the longest streak ended */
	longestEnd: number | null;
	activeToday: boolean;
}

export function streaks(days: Map<number, DayTotals>, today: number): Streaks {
	const active = [...days.entries()].filter(([, d]) => total(d) > 0).map(([k]) => k);
	active.sort((a, b) => a - b);
	let longest = 0;
	let longestEnd: number | null = null;
	let run = 0;
	let prev: number | null = null;
	for (const d of active) {
		run = prev !== null && addDays(prev, 1) === d ? run + 1 : 1;
		if (run > longest) {
			longest = run;
			longestEnd = d;
		}
		prev = d;
	}
	const set = new Set(active);
	const t = dayStart(today);
	const activeToday = set.has(t);
	let current = 0;
	for (let d = activeToday ? t : addDays(t, -1); set.has(d); d = addDays(d, -1)) current++;
	return { current, longest, longestEnd, activeToday };
}

export interface Week extends DayTotals {
	start: number;
	activeDays: number;
}

/** The last `n` weeks, oldest first, the current one last. */
export function weekly(days: Map<number, DayTotals>, today: number, n = 12): Week[] {
	const start = addDays(weekStart(today), -7 * (n - 1));
	const out: Week[] = [];
	for (let w = 0; w < n; w++) {
		const ws = addDays(start, 7 * w);
		const wk: Week = { start: ws, activeDays: 0, ...empty() };
		for (let i = 0; i < 7; i++) {
			const d = days.get(addDays(ws, i));
			if (!d) continue;
			if (total(d)) wk.activeDays++;
			wk.solve += d.solve;
			wk.train += d.train;
			wk.cross += d.cross;
			wk.ms += d.ms;
		}
		out.push(wk);
	}
	return out;
}

/** Everything done last week up to and including today's weekday, so a week in progress is compared fairly. */
export function lastWeekSoFar(days: Map<number, DayTotals>, today: number): number {
	const start = addDays(weekStart(today), -7);
	const upto = (new Date(today).getDay() + 6) % 7; // Monday 0
	let n = 0;
	for (let i = 0; i <= upto; i++) n += total(days.get(addDays(start, i)));
	return n;
}

// ---------- milestones ----------

export interface Ladder {
	id: string;
	title: string;
	/** rungs in the order they are reached */
	tiers: number[];
	/** where you stand; null when there is nothing yet (no single, no ao12) */
	value: number | null;
	/** true when a lower value is better (times) */
	lower?: boolean;
	/** how a value or rung is written */
	unit: 'count' | 'days' | 'time' | 'cases';
}

export interface Milestone extends Ladder {
	/** rungs reached */
	level: number;
	/** the next rung, null when all are reached */
	next: number | null;
	/** 0–1 of the way from the last rung (or zero) to the next */
	progress: number;
}

export function milestone(l: Ladder): Milestone {
	const reached = (tier: number) => l.value !== null && (l.lower ? l.value < tier : l.value >= tier);
	const level = l.tiers.filter(reached).length;
	const next = level < l.tiers.length ? l.tiers[level] : null;
	let progress = 1;
	if (next !== null) {
		if (l.value === null) progress = 0;
		else if (l.lower) {
			// a time: how far from the last rung (or twice the first) down to the next
			const from = level ? l.tiers[level - 1] : next * 2;
			progress = (from - l.value) / (from - next);
		} else {
			const from = level ? l.tiers[level - 1] : 0;
			progress = (l.value - from) / (next - from);
		}
	}
	return { ...l, level, next, progress: Math.max(0, Math.min(1, progress)) };
}

/** Thirds of a case set, ending on all of it, e.g. 7, 14, 21 for PLL. */
export const thirds = (n: number) => [...new Set([Math.round(n / 3), Math.round((2 * n) / 3), n])].filter((x) => x > 0);
