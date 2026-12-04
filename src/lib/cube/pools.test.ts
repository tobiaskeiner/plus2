import { describe, it, expect } from 'vitest';
import { caseScramble, loadPool } from './pools';
import { applyAlg, invertAlg, recolor, SOLVED, f2lSolved, AUFS } from './cube';
import { F2L, OLL, PLL, algsFor, slotsOf, type AlgCase } from './algs';
import { algSolves } from './cases';
import { brokenSlots, crossSolved, type Slot } from './f2l';

/**
 * The pools are generated (scripts/gen-scrambles.ts), so these check them against the case
 * lists: a case added or changed without running `pnpm scrambles --missing` fails here.
 */

const MISSING = 'missing scrambles: run `pnpm scrambles --missing`';
/** Fewer than this in a sampled pool and you'd start knowing scrambles by heart. */
const MIN_SAMPLES = 32;

const undo = (s: string, alg: string) => recolor(applyAlg(s, invertAlg(alg)));
const solvedBy = (s: string, alg: string, set: AlgCase['set']) => AUFS.some((a) => algSolves(a ? applyAlg(s, a) : s, alg, set));

/** Every scramble is a plain sequence of face turns, unique in its list. */
function checkList(list: string[] | undefined, label: string): string[] {
	expect(list?.length, `${label}: ${MISSING}`).toBeGreaterThan(0);
	for (const s of list!) expect(s, label).toMatch(/^[URFDLB][2']?( [URFDLB][2']?)*$/);
	expect(new Set(list).size, `${label}: duplicate scrambles`).toBe(list!.length);
	return list!;
}

describe('scramble pools', () => {
	for (const [name, cases] of [
		['pll', PLL],
		['oll', OLL]
	] as const) {
		it(`${name} holds every state of every case, solved by its alg`, async () => {
			const pool = await loadPool(name);
			expect(Object.keys(pool).sort()).toEqual(cases.map((c) => c.id).sort());
			for (const c of cases) {
				const states = checkList(pool[c.id], `${name}:${c.id}`).map((s) => applyAlg(SOLVED, s));
				const all = new Set(AUFS.flatMap((pre) => AUFS.map((post) => undo(undo(undo(SOLVED, pre), c.algs[0]), post))));
				expect(new Set(states), `${name}:${c.id}: ${MISSING}`).toEqual(all);
			}
		});
	}

	it('oll-pll has a sample of every OLL case over random PLLs, solved by its alg', async () => {
		const pool = await loadPool('oll-pll');
		expect(Object.keys(pool).sort()).toEqual(OLL.map((c) => c.id).sort());
		for (const c of OLL) {
			const list = checkList(pool[c.id], `oll-pll:${c.id}`);
			expect(list.length, `oll-pll:${c.id}`).toBeGreaterThanOrEqual(MIN_SAMPLES);
			for (const scr of list) {
				const s = applyAlg(SOLVED, scr);
				expect(f2lSolved(s)).toBe(true);
				expect(solvedBy(s, c.algs[0], 'oll'), `oll-pll:${c.id} ${scr}`).toBe(true);
			}
		}
	});

	it('f2l has a sample of every case in each of its slots, keeping the cross', async () => {
		const pool = await loadPool('f2l');
		expect(Object.keys(pool).sort()).toEqual(F2L.map((c) => c.id).sort());
		for (const c of F2L) {
			expect(Object.keys(pool[c.id]).sort(), `f2l:${c.id}`).toEqual([...slotsOf(c)].sort());
			for (const slot of slotsOf(c)) {
				const list = checkList(pool[c.id][slot], `f2l:${c.id}:${slot}`);
				expect(list.length, `f2l:${c.id}:${slot}`).toBeGreaterThanOrEqual(MIN_SAMPLES);
				for (const scr of list) {
					const s = applyAlg(SOLVED, scr);
					expect(crossSolved(s)).toBe(true);
					expect(brokenSlots(s)).toContain(slot);
					expect(solvedBy(s, algsFor(c, slot)[0], 'f2l'), `f2l:${c.id}:${slot} ${scr}`).toBe(true);
				}
			}
		}
	});
});

describe('caseScramble', () => {
	it('gives a scramble with its state', async () => {
		for (const c of [...PLL.slice(0, 5), ...OLL.slice(0, 5)]) {
			const r = await caseScramble(c.set, c.id);
			expect(applyAlg(SOLVED, r.scramble)).toBe(r.state);
			expect(r.slot).toBeUndefined();
			expect(solvedBy(r.state, c.algs[0], c.set)).toBe(true);
		}
	});

	it('OLL with a random PLL comes from the sampled pool', async () => {
		const pool = await loadPool('oll-pll');
		const r = await caseScramble('oll', OLL[0].id, { randomPll: true });
		expect(pool[OLL[0].id]).toContain(r.scramble);
	});

	it('F2L uses an allowed slot, or one of its own when it has none of them', async () => {
		const slots: Slot[] = ['BL', 'FL'];
		for (const c of F2L) {
			const r = await caseScramble('f2l', c.id, { slots });
			const own = slotsOf(c);
			expect(own.some((x) => slots.includes(x)) ? slots : own).toContain(r.slot);
			expect(brokenSlots(r.state)).toContain(r.slot);
		}
	});

	it('refuses an unknown case', async () => {
		await expect(caseScramble('pll', 'nope')).rejects.toThrow('Unknown case');
	});
});
