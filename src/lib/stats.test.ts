import { describe, it, expect } from 'vitest';
import { averageOf, DNF, sessionStats, formatTime } from './stats';
import { schedule, newCard, pickNext, suggestGrade, type Card } from './srs';

describe('averages', () => {
	it('ao5 trims best and worst', () => expect(averageOf([10, 12, 11, 30, 9])).toBe(11));
	it('ao5 with one DNF counts it as worst', () => expect(averageOf([10, 12, 11, DNF, 9])).toBe(11));
	it('ao5 with two DNFs is DNF', () => expect(averageOf([10, DNF, 11, DNF, 9])).toBe(DNF));
	it('mo3 any DNF is DNF', () => expect(averageOf([10, DNF, 11])).toBe(DNF));
	it('ao12 trims one each', () => expect(averageOf([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 100])).toBe(6.5));
	it('session stats', () => {
		const s = sessionStats([1000, 2000, 3000, 4000, 5000].map((t) => ({ time_ms: t, penalty: 'none' as const })));
		expect(s.lines.find((l) => l.key === 'ao5')!.current).toBe(3000);
		expect(s.lines[0].best).toBe(1000);
	});
	it('+2 adds two seconds', () => {
		const s = sessionStats([{ time_ms: 1000, penalty: '+2' }]);
		expect(s.lines[0].best).toBe(3000);
	});
	it('formats', () => {
		expect(formatTime(9876)).toBe('9.88');
		expect(formatTime(65432)).toBe('1:05.43');
		expect(formatTime(DNF)).toBe('DNF');
		expect(formatTime(59996)).toBe('1:00.00');
		expect(formatTime(119999)).toBe('2:00.00');
		expect(formatTime(9994)).toBe('9.99');
	});
});

describe('srs', () => {
	it('again comes back within minutes, good grows', () => {
		const now = 0;
		const a = schedule(newCard('x'), 1, now);
		expect(a.due).toBe(60_000);
		const g1 = schedule(newCard('x'), 3, now);
		const g2 = schedule(g1, 3, now);
		const g3 = schedule(g2, 3, g2.due);
		expect(g1.interval_min).toBe(10);
		expect(g2.interval_min).toBe(1440);
		expect(g3.interval_min).toBeGreaterThan(1440 * 2);
	});
	it('picks due before new, avoids repeat', () => {
		const cards = new Map([['a', { ...schedule(newCard('a'), 1, 0) }], ['b', schedule(newCard('b'), 1, 0)]]);
		expect(pickNext(['a', 'b', 'c'], cards, ['a'], 120_000).id).toBe('b');
		expect(pickNext(['a', 'b', 'c'], cards, [], 1000).id).toBe('c');
	});
	it('does not flood new cases while learning ones are pending', () => {
		const now = 1_000_000;
		const cards = new Map<string, ReturnType<typeof newCard>>();
		const ids = Array.from({ length: 54 }, (_, i) => 'c' + i);
		for (const id of ids.slice(0, 4)) cards.set(id, schedule(newCard(id), 3, now)); // 4 learning, due in 10 min
		const r = pickNext(ids, cards, [], now + 1000, 4);
		expect(r.reason).toBe('ahead');
		expect(ids.slice(0, 4)).toContain(r.id);
		expect(pickNext(ids, cards, [], now + 1000, 5).reason).toBe('new');
	});
	it('introduces new cases in random order', () => {
		const ids = Array.from({ length: 20 }, (_, i) => 'c' + i);
		const first = new Set<string>();
		for (let i = 0; i < 20; i++) first.add(pickNext(ids, new Map(), [], 0, 4, () => i / 20).id);
		expect(first.size).toBe(20);
		expect(pickNext(ids, new Map(), [], 0, 4, () => 0.99).id).toBe('c19');
	});
	it('keeps a gap between repeats so two failing cases cannot ping-pong', () => {
		const now = 1_000_000;
		const ids = ['weak1', 'weak2', 'k1', 'k2', 'k3', 'k4'];
		const cards = new Map<string, Card>();
		for (const id of ids.slice(2)) cards.set(id, schedule(schedule(newCard(id), 3, 0), 3, 0)); // known, due in a day
		let t = now;
		const recent: string[] = [];
		const shown: string[] = [];
		for (let i = 0; i < 40; i++) {
			const { id } = pickNext(ids, cards, recent, t, 2, () => (i * 0.37) % 1);
			shown.push(id);
			// weak cases always fail, known ones pass
			cards.set(id, schedule(cards.get(id) ?? newCard(id), id.startsWith('weak') ? 1 : 3, t));
			recent.splice(0, recent.length, ...[id, ...recent.filter((r) => r !== id)].slice(0, 5));
			t += 15_000;
		}
		for (let i = 1; i < shown.length; i++) {
			expect(shown.slice(Math.max(0, i - 3), i)).not.toContain(shown[i]);
		}
		expect(shown.filter((id) => id.startsWith('k')).length).toBeGreaterThan(15);
	});
	it('favours struggled-with known cases when practising ahead', () => {
		const now = 10 * 86_400_000;
		const known = (id: string, lapses: number, ease: number): Card => ({ case_id: id, ease, interval_min: 1440 * 3, due: now + 86_400_000, reps: 4, lapses, seen: 10 });
		const cards = new Map<string, Card>([['easy', known('easy', 0, 2.5)], ['hard', known('hard', 6, 1.3)]]);
		let hard = 0;
		for (let i = 0; i < 1000; i++) if (pickNext(['easy', 'hard'], cards, [], now, 4, () => i / 1000).id === 'hard') hard++;
		expect(hard).toBeGreaterThan(700);
		expect(hard).toBeLessThan(1000);
	});
	it('an early review does not inflate the interval', () => {
		const c: Card = { case_id: 'x', ease: 2.5, interval_min: 1440 * 4, due: 4 * 86_400_000, reps: 3, lapses: 0, seen: 3 };
		const early = schedule(c, 3, 60 * 60_000); // one hour after the last review
		expect(early.interval_min).toBe(1440 * 4);
		const onTime = schedule(c, 3, 4 * 86_400_000);
		expect(onTime.interval_min).toBe(1440 * 10);
	});
	it('suggests grades', () => {
		expect(suggestGrade(1000, 3000, false)).toBe(4);
		expect(suggestGrade(1000, 3000, true)).toBe(2);
		expect(suggestGrade(9000, 3000, false)).toBe(1);
	});
});
