import { describe, expect, it } from 'vitest';
import { cfopSplits, meanSplits, parseAnalysis, solveInsights } from './analysis';

// solve 3 of the camera spike, as cubevision serve answered it (times from the timer's start)
const raw = {
	solved: true,
	warning: null,
	agreement: 0.9,
	firstMove: 400,
	time: 20433,
	moves: 73,
	tps: 3.57,
	pause: 10432,
	solution: 'z2 B…',
	steps: [
		{ step: 'cross', end: 3634, duration: 3234, recognition: 0, moves: 7, alg: "z2 B' R' L' D R2 U L2" },
		{ step: 'f2l1', end: 8867, duration: 5233, recognition: 333, moves: 12, alg: '' },
		{ step: 'f2l2', end: 10300, duration: 1433, recognition: 100, moves: 8, alg: '' },
		{ step: 'f2l3', end: 11217, duration: 917, recognition: 67, moves: 4, alg: '' },
		{ step: 'f2l4', end: 14734, duration: 3517, recognition: 50, moves: 18, alg: '' },
		{ step: 'oll', end: 16767, duration: 2033, recognition: 800, moves: 12, alg: '' },
		{ step: 'pll', end: 20833, duration: 4066, recognition: 566, moves: 12, alg: '' }
	]
};

describe('analysis', () => {
	it('parses what the helper answers and rejects junk', () => {
		expect(parseAnalysis(raw)?.steps).toHaveLength(7);
		expect(parseAnalysis({ ...raw, firstMove: 'x' })).toBeNull();
		expect(parseAnalysis({ ...raw, steps: [{ step: 'nope', end: 1, duration: 1 }] })).toBeNull();
		expect(parseAnalysis(null)).toBeNull();
	});

	it('groups the steps into the four CFOP phases on the timer clock', () => {
		const s = cfopSplits(parseAnalysis(raw))!;
		expect(s.map((p) => [p.key, p.ms, p.moves])).toEqual([
			['cross', 3634, 7],
			['f2l', 11100, 42],
			['oll', 2033, 12],
			['pll', 4066, 12]
		]);
		expect(s[1].recognition).toBe(550);
	});

	it('gives no splits for a solve the camera lost', () => {
		expect(cfopSplits(parseAnalysis({ ...raw, solved: false }))).toBeNull();
	});

	it('averages and compares with the session', () => {
		const a = parseAnalysis(raw)!;
		const mean = meanSplits([a, a, null])!;
		expect(mean.f2l).toBe(11100);
		const lines = solveInsights(a, { ...mean, pll: 3000 });
		expect(lines[0]).toBe('PLL was 1.07 s slower than your session mean.');
		expect(lines.some((l) => l.startsWith('Pair 1 was your slowest pair'))).toBe(true);
	});
});
