import { describe, it, expect } from 'vitest';
import { F2L, F2L_GROUPS, OLL, PLL, algsFor, slotsOf } from './algs';
import { caseState, algSolves, algSolvesCase, patternKey } from './cases';
import { f2lSolved, SOLVED } from './cube';
import { brokenSlots, crossSolved, SLOTS } from './f2l';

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

describe('F2L data', () => {
	const main = F2L.slice(0, 41);
	const extra = F2L.slice(41);
	it('has 41 cases for all four slots and 10 that involve a second slot', () => {
		expect(F2L.length).toBe(51);
		for (const c of main) expect(slotsOf(c)).toEqual(SLOTS);
		for (const c of F2L) expect(F2L_GROUPS).toContain(c.group);
		expect(new Set(F2L.map((c) => c.id)).size).toBe(F2L.length);
	});
	for (const c of F2L) {
		for (const slot of slotsOf(c)) {
			it(`${c.name} ${slot}: main alg solves the pair and keeps the cross`, () => {
				const s = caseState(c, slot);
				expect(crossSolved(s)).toBe(true);
				const broken = brokenSlots(s);
				expect(broken).toContain(slot);
				// cases 1-41 leave the other three slots alone, 42-51 take one more slot along
				expect(broken.length).toBe(extra.includes(c) ? 2 : 1);
				expect(algSolves(s, algsFor(c, slot)[0], 'f2l')).toBe(true);
			});
			algsFor(c, slot)
				.slice(1)
				.forEach((alt, i) => {
					it(`${c.name} ${slot}: alternative #${i + 1} solves the same case`, () => {
						expect(algSolvesCase(c, alt, slot)).toBe(true);
					});
				});
		}
	}
	it('each slot of a case is the same case, seen from that slot', () => {
		for (const c of main) {
			const keys = new Set(slotsOf(c).map((slot) => patternKey(caseState(c, slot), 'f2l', slot)));
			expect(keys.size, c.name).toBe(1);
		}
	});
	it('cases 1-41 are all distinct', () => {
		const keys = new Map<string, string>();
		for (const c of main) {
			const k = patternKey(caseState(c, 'FR'), 'f2l', 'FR');
			expect(keys.get(k), `${c.name} duplicates ${keys.get(k)}`).toBeUndefined();
			keys.set(k, c.name);
		}
	});
});

describe('validator sanity', () => {
	it('rejects a wrong alg', () => {
		expect(algSolvesCase(OLL[0], "F R U R' U' F'")).toBe(false);
		expect(algSolvesCase(PLL[0], "R U R' U' R' F R2 U' R' U' R U R' F'")).toBe(false);
		expect(algSolvesCase(F2L[0], "R U R'", 'FR')).toBe(false);
		expect(algSolvesCase(F2L[0], "U (L U' L')", 'FR')).toBe(false);
	});
});
