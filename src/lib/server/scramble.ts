import Cube from 'cubejs';
import { applyAlg, invertAlg, recolor, SOLVED, AUFS, parseAlg, type State } from '#lib/cube/cube.ts';
import { algsFor, findCase, OLL, PLL, slotsOf, type AlgSet } from '#lib/cube/algs.ts';
import type { Slot } from '#lib/cube/f2l.ts';
import { solveShort } from './solver.ts';

let ready = false;
export function initSolver() {
	if (ready) return;
	const t = Date.now();
	Cube.initSolver();
	ready = true;
	console.log(`[plus2] scramble solver ready in ${Date.now() - t}ms`);
}

const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/** Scramble that produces `state`: a short two-phase solution, inverted. */
function scrambleFor(state: State, budgetMs = 200): string {
	initSolver();
	const sol = solveShort(state, budgetMs);
	return invertAlg(parseAlg(sol)).join(' ');
}

export function randomScramble(): { scramble: string; state: State } {
	initSolver();
	const c = Cube.random();
	const state: State = c.asString();
	return { scramble: scrambleFor(state, 100), state };
}

/** Apply the inverse of an alg and recolor (algs may contain rotations). */
const undo = (s: State, alg: string) => recolor(applyAlg(s, invertAlg(alg)));

/** A random last layer (any OLL and PLL, each possibly skipped) over a solved F2L. */
function randomLastLayer(): State {
	let s = undo(SOLVED, pick(AUFS));
	const p = pick([null, ...PLL]);
	if (p) s = undo(undo(s, p.algs[0]), pick(AUFS));
	const o = pick([null, ...OLL]);
	if (o) s = undo(undo(s, o.algs[0]), pick(AUFS));
	return s;
}

export interface CaseScrambleOptions {
	/** OLL: also mix the last-layer permutation, like a real solve (about 15 moves instead of 11) */
	randomPll?: boolean;
	/** F2L: slots to pick from; a case that has none of them uses one of its own */
	slots?: Slot[];
}

/**
 * Random-state scramble for a case with random AUFs. F2L cases get a random last layer
 * and are set up in one of the allowed slots, which is returned as `slot`.
 */
export function caseScramble(set: AlgSet, id: string, opts: CaseScrambleOptions = {}): { scramble: string; state: State; slot?: Slot } {
	const c = findCase(set, id);
	if (!c) throw new Error(`Unknown case ${set}:${id}`);
	if (set === 'f2l') {
		const own = slotsOf(c);
		const allowed = own.filter((s) => opts.slots?.includes(s));
		const slot = pick(allowed.length ? allowed : own);
		let s = randomLastLayer();
		s = undo(s, algsFor(c, slot)[0]);
		s = undo(s, pick(AUFS));
		return { scramble: scrambleFor(s), state: s, slot };
	}
	let s = SOLVED;
	s = undo(s, pick(AUFS));
	if (set === 'oll' && opts.randomPll) {
		const p = pick([null, ...PLL]);
		if (p) {
			s = undo(s, p.algs[0]);
			s = undo(s, pick(AUFS));
		}
	}
	s = undo(s, c.algs[0]);
	s = undo(s, pick(AUFS));
	return { scramble: scrambleFor(s), state: s };
}
