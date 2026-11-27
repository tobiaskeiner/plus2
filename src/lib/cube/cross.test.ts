import { describe, it, expect } from 'vitest';
import { solveCross, CROSS_FACES, ROTATION_TO_D } from './cross';
import { applyAlg, recolor, SOLVED } from './cube';

const crossDone = (s: string) => [28, 32, 34, 30].every((i) => s[i] === 'D') && s[25] === 'F' && s[16] === 'R' && s[52] === 'B' && s[43] === 'L';

describe('cross solver', () => {
	it('solved cube needs 0 moves', () => {
		expect(solveCross(SOLVED, 'D').length).toBe(0);
	});
	it('finds short known crosses', () => {
		expect(solveCross(applyAlg(SOLVED, "F2"), 'D').length).toBe(1);
		expect(solveCross(applyAlg(SOLVED, "R U F'"), 'D').length).toBeLessThanOrEqual(3);
	});
	it('solutions actually solve the cross, for every color, max 8 moves', () => {
		const scr = "D2 F' R2 U2 B2 L2 D' R' F2 U B' L2 F R' D2 U L' B2 U' F";
		const s = applyAlg(SOLVED, scr);
		for (const f of CROSS_FACES) {
			const r = solveCross(s, f);
			expect(r.length).toBeLessThanOrEqual(8);
			expect(r.solutions.length).toBeGreaterThan(0);
			for (const sol of r.solutions) {
				const rot = ROTATION_TO_D[f];
				const after = recolor(applyAlg(rot ? applyAlg(s, rot) : s, sol));
				expect(crossDone(after)).toBe(true);
				expect(sol.length).toBe(r.length);
			}
		}
	});
});
