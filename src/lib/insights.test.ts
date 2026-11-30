import { describe, it, expect } from 'vitest';
import { recentVsPrev, caseInsights, dailyMeans, expectedTime, runProgress, statusCounts } from './insights';
import { newCard, schedule, type Card, type CardStatus } from './srs';
import type { AlgCase } from './cube/algs';

const at = (case_id: string, time_ms: number | null, created_at = 0) => ({ case_id, mode: 'learn', time_ms, grade: 3, created_at });

describe('insights', () => {
	it('recent vs previous five', () => {
		const r = recentVsPrev([3000, 3000, 3000, 3000, 3000, 2000, 2000, null, 2000, 2000, 2000]);
		expect(r.recent).toBe(2000);
		expect(r.prev).toBe(3000);
		expect(r.delta).toBe(-1000);
	});
	it('no delta with too few times', () => expect(recentVsPrev([1000, 2000, 3000, 4000]).delta).toBeNull());
	it('case insights count DNFs as tries', () => {
		const i = caseInsights([at('t', 2000), at('t', null), at('t', 1500), at('h', 900)]);
		expect(i.get('t')).toMatchObject({ tries: 3, dnfs: 1, best: 1500, mean: 1750, last: [2000, null, 1500] });
		expect(i.get('h')!.tries).toBe(1);
	});
	it('untimed attempts are tries, not DNFs or times', () => {
		const u = { ...at('t', null), untimed: 1 };
		const i = caseInsights([at('t', 2000), u, at('t', null)]);
		expect(i.get('t')).toMatchObject({ tries: 3, dnfs: 1, mean: 2000, last: [2000, null] });
		expect(dailyMeans([at('t', 2000), u])[0]).toMatchObject({ tries: 2, dnfs: 0, mean: 2000 });
	});
	it('daily means group by local day', () => {
		const d1 = new Date(2026, 0, 1, 10).getTime();
		const d2 = new Date(2026, 0, 2, 9).getTime();
		const days = dailyMeans([at('a', 1000, d1), at('b', 3000, d1 + 3600e3), at('a', null, d2)]);
		expect(days).toHaveLength(2);
		expect(days[0]).toMatchObject({ tries: 2, mean: 2000, cases: 2 });
		expect(days[1]).toMatchObject({ tries: 1, dnfs: 1, mean: null });
	});
	it('expected time weights by probability', () => {
		const cases = [
			{ id: 'a', prob: 18 },
			{ id: 'h', prob: 72 }
		] as AlgCase[];
		const ins = caseInsights([at('a', 2000), at('h', 7000)]);
		expect(expectedTime(cases, ins).ms).toBeCloseTo(3000);
		expect(expectedTime(cases, caseInsights([at('a', 2000)])).cover).toBeCloseTo(0.8);
	});
	it('run progress and status counts', () => {
		const before = new Map<string, CardStatus>([['a', 'learning']]);
		let a = schedule(newCard('a'), 3);
		a = schedule(a, 3);
		const cards = new Map<string, Card>([
			['a', a],
			['b', schedule(newCard('b'), 3)]
		]);
		expect(runProgress(before, cards)).toEqual({ started: ['b'], mastered: ['a'] });
		expect(statusCounts(['a', 'b', 'c'], cards)).toEqual({ new: 1, learning: 1, review: 1 });
	});
});
