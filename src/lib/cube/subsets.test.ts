import { describe, it, expect } from 'vitest';
import { applyAlg, parseAlg, SOLVED, f2lSolved } from './cube';
import { slotSolved } from './f2l';
import { randomMoves, subsetScramble, lsllState, isScrambleType, isSubset, SCRAMBLE_TYPES, SUBSET_LENGTH, type SubsetType } from './subsets';

const LAYERS: Record<Exclude<SubsetType, 'lsll'>, RegExp> = {
	'2gen-ru': /^[RU]['2]?$/,
	'2gen-lu': /^[LU]['2]?$/,
	'2gen-mu': /^[MU]['2]?$/,
	'3gen-fru': /^[FRU]['2]?$/,
	'3gen-rul': /^[RUL]['2]?$/,
	'3gen-rru': /^[RrU]['2]?$/,
	domino: /^([UD]['2]?|[RLFB]2)$/,
	half: /^[UDRLFB]2$/
};
const axis = (m: string) => ({ R: 0, L: 0, M: 0, r: 0, U: 1, D: 1, F: 2, B: 2 })[m[0]];

describe('subset scrambles', () => {
	for (const [type, re] of Object.entries(LAYERS)) {
		it(`${type} uses only its own moves, never cancels, and reproduces its state`, () => {
			for (let i = 0; i < 50; i++) {
				const r = subsetScramble(type as SubsetType);
				const moves = r.scramble.split(' ');
				expect(moves).toHaveLength(SUBSET_LENGTH);
				for (const m of moves) expect(m).toMatch(re);
				// within a row on one axis, each layer turns once
				let run: string[] = [];
				for (const m of moves) {
					if (run.length && axis(run[0]) !== axis(m)) run = [];
					expect(run.map((x) => x[0])).not.toContain(m[0]);
					run.push(m);
				}
				expect(applyAlg(SOLVED, r.scramble)).toBe(r.state);
				expect(r.state).not.toBe(SOLVED);
			}
		});
	}

	it('random moves follow the given generator', () => {
		let x = 0;
		const rand = () => (x = (x * 9301 + 49297) % 233280) / 233280;
		expect(randomMoves({ R: ['2'], U: ['2'] }, 6, rand).join(' ')).toMatch(/^(R2 U2 ){2}R2 U2$|^(U2 R2 ){2}U2 R2$/);
	});

	it('last slot + last layer keeps three pairs and the cross, and mixes the rest', () => {
		let mixed = 0;
		for (let i = 0; i < 300; i++) {
			const s = lsllState();
			expect(slotSolved(s, 'FL') && slotSolved(s, 'BR') && slotSolved(s, 'BL')).toBe(true);
			for (const i of [28, 30, 31, 32, 34, 25, 43, 52]) expect(s[i]).toBe(SOLVED[i]);
			if (!f2lSolved(s)) mixed++;
		}
		expect(mixed).toBeGreaterThan(250);
	});

	it('last slot + last layer scrambles reproduce their state', () => {
		for (let i = 0; i < 5; i++) {
			const r = subsetScramble('lsll');
			expect(parseAlg(r.scramble).length).toBeGreaterThan(0);
			expect(applyAlg(SOLVED, r.scramble)).toBe(r.state);
		}
	});

	it('knows its types', () => {
		expect(SCRAMBLE_TYPES[0].id).toBe('333');
		expect(isScrambleType('2gen-ru')).toBe(true);
		expect(isScrambleType('nope')).toBe(false);
		expect(isSubset('333')).toBe(false);
		expect(isSubset('lsll')).toBe(true);
	});
});
