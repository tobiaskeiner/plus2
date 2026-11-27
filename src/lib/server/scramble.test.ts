import { describe, it, expect } from 'vitest';
import { randomScramble, caseScramble } from './scramble';
import { applyAlg, SOLVED, f2lSolved, AUFS } from '../cube/cube';
import { OLL, PLL } from '../cube/algs';
import { algSolves } from '../cube/cases';

describe('scrambles', () => {
	it('random scramble reproduces its state', () => {
		for (let i = 0; i < 5; i++) {
			const r = randomScramble();
			expect(applyAlg(SOLVED, r.scramble)).toBe(r.state);
		}
	});
	it('OLL scrambles with a random PLL keep F2L', () => {
		for (const c of OLL.slice(20, 30)) {
			const r = caseScramble('oll', c.id, true);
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
});
