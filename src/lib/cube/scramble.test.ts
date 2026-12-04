import { describe, it, expect } from 'vitest';
import { randomScramble } from './scramble';
import { applyAlg, SOLVED } from './cube';

describe('scrambles', () => {
	it('random scramble reproduces its state', () => {
		for (let i = 0; i < 5; i++) {
			const r = randomScramble();
			expect(applyAlg(SOLVED, r.scramble)).toBe(r.state);
		}
	});
});
