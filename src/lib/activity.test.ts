import { describe, it, expect } from 'vitest';
import { addDays, byDay, dayStart, lastWeekSoFar, milestone, streaks, thirds, weekStart, weekly, yearGrid, type ActivityEvent } from './activity';

// Wed 2 Dec 2026, mid-afternoon local time
const NOW = new Date(2026, 11, 2, 15, 0).getTime();
const at = (daysAgo: number, h = 12) => addDays(dayStart(NOW), -daysAgo) + h * 3600_000;
const ev = (daysAgo: number, kind: ActivityEvent['kind'] = 'solve', ms: number | null = 10_000): ActivityEvent => ({ t: at(daysAgo), kind, ms });

describe('days and weeks', () => {
	it('weeks start on Monday', () => expect(new Date(weekStart(NOW)).getDay()).toBe(1));
	it('adds calendar days across a DST change', () => {
		const before = new Date(2026, 2, 28).getTime(); // the day before EU summer time
		expect(new Date(addDays(before, 1)).getHours()).toBe(0);
		expect(new Date(addDays(before, 1)).getDate()).toBe(29);
	});
	it('counts per day and kind', () => {
		const d = byDay([ev(0), ev(0, 'train', null), ev(1, 'cross', 2000)]);
		expect(d.get(dayStart(NOW))).toEqual({ solve: 1, train: 1, cross: 0, ms: 10_000 });
		expect(d.get(addDays(dayStart(NOW), -1))?.cross).toBe(1);
	});
});

describe('streaks', () => {
	it('counts up to today', () => {
		const s = streaks(byDay([ev(0), ev(1), ev(2), ev(5)]), NOW);
		expect(s).toMatchObject({ current: 3, longest: 3, activeToday: true });
	});
	it('stays alive until today is over', () => {
		const s = streaks(byDay([ev(1), ev(2)]), NOW);
		expect(s).toMatchObject({ current: 2, activeToday: false });
	});
	it('breaks after a missed day and keeps the longest', () => {
		const s = streaks(byDay([ev(2), ev(10), ev(11), ev(12), ev(13)]), NOW);
		expect(s.current).toBe(0);
		expect(s.longest).toBe(4);
		expect(s.longestEnd).toBe(dayStart(at(10)));
	});
	it('is zero with no activity', () => expect(streaks(new Map(), NOW)).toMatchObject({ current: 0, longest: 0, longestEnd: null }));
});

describe('year grid', () => {
	it('ends on today with later days empty', () => {
		const g = yearGrid(byDay([ev(0)]), NOW);
		expect(g.weeks).toHaveLength(53);
		const last = g.weeks[52];
		expect(last[2]?.day).toBe(dayStart(NOW)); // Wednesday
		expect(last.slice(3).every((c) => c === null)).toBe(true);
		expect(g.weeks[0].every((c) => c !== null)).toBe(true);
	});
	it('grades days by quartile and filters by kind', () => {
		const events = [ev(0), ...Array(9).fill(0).map(() => ev(1)), ev(2, 'train')];
		const g = yearGrid(byDay(events), NOW);
		const cell = (daysAgo: number) => g.weeks.flat().find((c) => c?.day === dayStart(at(daysAgo)))!;
		expect(cell(1).level).toBe(4);
		expect(cell(0).level).toBeLessThan(4);
		expect(cell(5).level).toBe(0);
		expect(g.activeDays).toBe(3);
		expect(yearGrid(byDay(events), NOW, 'train').count).toBe(1);
	});
	it('labels each month once', () => {
		const g = yearGrid(new Map(), NOW);
		const names = g.months.map((m) => new Date(m.day).getMonth());
		expect(new Set(names).size).toBe(names.length);
		expect(g.months.length).toBeGreaterThanOrEqual(11);
	});
});

describe('weekly', () => {
	it('sums weeks, the current one last', () => {
		const w = weekly(byDay([ev(0), ev(0, 'train'), ev(7), ev(30)]), NOW, 4);
		expect(w).toHaveLength(4);
		expect(w[3].start).toBe(weekStart(NOW));
		expect(w[3]).toMatchObject({ solve: 1, train: 1, activeDays: 1 });
		expect(w[2].solve).toBe(1);
		expect(w.reduce((a, x) => a + x.solve, 0)).toBe(2); // 30 days ago is outside 4 weeks
	});
});

describe('milestones', () => {
	it('counts rungs and progress to the next', () => {
		const m = milestone({ id: 'n', title: 'Solves', tiers: [100, 500], value: 300, unit: 'count' });
		expect(m).toMatchObject({ level: 1, next: 500, progress: 0.5 });
	});
	it('times are better lower', () => {
		const m = milestone({ id: 't', title: 'Single', tiers: [30_000, 20_000], value: 25_000, lower: true, unit: 'time' });
		expect(m).toMatchObject({ level: 1, next: 20_000, progress: 0.5 });
	});
	it('a missing time has no progress', () =>
		expect(milestone({ id: 't', title: 'ao12', tiers: [30_000], value: null, lower: true, unit: 'time' })).toMatchObject({ level: 0, progress: 0 }));
	it('all rungs reached', () => expect(milestone({ id: 'n', title: 'x', tiers: [1, 2], value: 9, unit: 'count' })).toMatchObject({ level: 2, next: null, progress: 1 }));
	it('thirds of a set', () => {
		expect(thirds(21)).toEqual([7, 14, 21]);
		expect(thirds(57)).toEqual([19, 38, 57]);
	});
});

describe('lastWeekSoFar', () => {
	it('counts last week only up to the same weekday', () => {
		const wed = addDays(weekStart(new Date(2026, 11, 16, 15).getTime()), 2) + 15 * 3600_000;
		const lastMon = addDays(weekStart(wed), -7) + 3600_000;
		const lastWed = addDays(weekStart(wed), -5) + 3600_000;
		const lastThu = addDays(weekStart(wed), -4) + 3600_000;
		const ev: ActivityEvent[] = [lastMon, lastWed, lastThu, lastThu].map((t) => ({ t, kind: 'solve', ms: 1000 }));
		expect(lastWeekSoFar(byDay(ev), wed)).toBe(2);
		expect(lastWeekSoFar(byDay(ev), addDays(weekStart(wed), 6) + 3600_000)).toBe(4);
	});
});
