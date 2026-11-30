import { describe, it, expect } from 'vitest';
import { randomScramble, caseScramble } from './scramble';
import { applyAlg, SOLVED, f2lSolved, AUFS } from '../cube/cube';
import { F2L, OLL, PLL, algsFor, slotsOf } from '../cube/algs';
import { algSolves } from '../cube/cases';
import { brokenSlots, crossSolved } from '../cube/f2l';

describe('scrambles', () => {
	it('random scramble reproduces its state', () => {
		for (let i = 0; i < 5; i++) {
			const r = randomScramble();
			expect(applyAlg(SOLVED, r.scramble)).toBe(r.state);
		}
	});
	it('OLL scrambles with a random PLL keep F2L', () => {
		for (const c of OLL.slice(20, 30)) {
			const r = caseScramble('oll', c.id, { randomPll: true });
			const s = applyAlg(SOLVED, r.scramble);
			expect(s).toBe(r.state);
			expect(f2lSolved(s)).toBe(true);
		}
	}, 30_000);
	it('case scrambles keep F2L and are solved by the case alg', () => {
		for (const c of [...OLL.slice(0, 20), ...PLL]) {
			const r = caseScramble(c.set, c.id);
			const s = applyAlg(SOLVED, r.scramble);
			expect(s).toBe(r.state);
			expect(f2lSolved(s)).toBe(true);
			expect(AUFS.some((a) => algSolves(a ? applyAlg(s, a) : s, c.algs[0], c.set))).toBe(true);
		}
	}, 30_000);
	it('F2L scrambles keep the cross, use an allowed slot and are solved by its alg', () => {
		for (const c of F2L.filter((_, i) => i % 3 === 0)) {
			const r = caseScramble('f2l', c.id, { slots: ['BL', 'FL'] });
			const s = applyAlg(SOLVED, r.scramble);
			expect(s).toBe(r.state);
			expect(crossSolved(s)).toBe(true);
			const own = slotsOf(c);
			expect(own.some((x) => ['BL', 'FL'].includes(x)) ? ['BL', 'FL'] : own).toContain(r.slot);
			expect(brokenSlots(s)).toContain(r.slot);
			expect(AUFS.some((a) => algSolves(a ? applyAlg(s, a) : s, algsFor(c, r.slot)[0], 'f2l'))).toBe(true);
		}
	}, 30_000);
});
