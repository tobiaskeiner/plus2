import { describe, it, expect } from 'vitest';
import { OLL, PLL } from './algs';
import { caseState, algSolves, algSolvesCase, patternKey } from './cases';
import { f2lSolved, SOLVED } from './cube';

describe('alg data', () => {
	it('has 57 OLL and 21 PLL cases', () => {
		expect(OLL.length).toBe(57);
		expect(PLL.length).toBe(21);
	});
	for (const c of [...OLL, ...PLL]) {
		it(`${c.set} ${c.name}: main alg keeps F2L and solves its step`, () => {
			const s = caseState(c);
			expect(f2lSolved(s)).toBe(true);
			expect(s).not.toBe(SOLVED);
			if (c.set === 'pll') expect(s.slice(0, 9)).toBe('UUUUUUUUU');
			expect(algSolves(s, c.algs[0], c.set)).toBe(true);
		});
		c.algs.slice(1).forEach((alt, i) => {
			it(`${c.set} ${c.name}: alternative #${i + 1} solves the same case`, () => {
				expect(algSolvesCase(c, alt)).toBe(true);
			});
		});
	}
	it('OLL cases are all distinct', () => {
		const keys = new Map<string, string>();
		for (const c of OLL) {
			const k = patternKey(caseState(c), 'oll');
			expect(keys.get(k), `${c.name} duplicates ${keys.get(k)}`).toBeUndefined();
			keys.set(k, c.name);
		}
	});
	it('PLL cases are all distinct', () => {
		const keys = new Set(PLL.map((c) => patternKey(caseState(c), 'pll')));
		expect(keys.size).toBe(21);
	});
});

describe('validator sanity', () => {
	it('rejects a wrong alg', () => {
		expect(algSolvesCase(OLL[0], "F R U R' U' F'")).toBe(false);
		expect(algSolvesCase(PLL[0], "R U R' U' R' F R2 U' R' U' R U R' F'")).toBe(false);
	});
});
