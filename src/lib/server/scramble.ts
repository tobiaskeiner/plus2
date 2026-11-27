import Cube from 'cubejs';
import { applyAlg, invertAlg, recolor, SOLVED, AUFS, parseAlg, type State } from '#lib/cube/cube.ts';
import { findCase, PLL, type AlgSet } from '#lib/cube/algs.ts';

let ready = false;
export function initSolver() {
	if (ready) return;
	const t = Date.now();
	Cube.initSolver();
	ready = true;
	console.log(`[plus2] scramble solver ready in ${Date.now() - t}ms`);
}

const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/** Scramble that produces `state` (Kociemba solution, inverted). */
function scrambleFor(state: State): string {
	initSolver();
	const sol: string = Cube.fromString(state).solve();
	return invertAlg(parseAlg(sol)).join(' ');
}

export function randomScramble(): { scramble: string; state: State } {
	initSolver();
	const c = Cube.random();
	const state: State = c.asString();
	return { scramble: scrambleFor(state), state };
}

/** Apply the inverse of an alg and recolor (algs may contain rotations). */
const undo = (s: State, alg: string) => recolor(applyAlg(s, invertAlg(alg)));

/**
 * Random-state scramble for a last-layer case with random AUFs.
 * OLL cases also get a random last-layer permutation, like a real solve.
 */
export function caseScramble(set: AlgSet, id: string): { scramble: string; state: State } {
	const c = findCase(set, id);
	if (!c) throw new Error(`Unknown case ${set}:${id}`);
	let s = SOLVED;
	s = undo(s, pick(AUFS));
	if (set === 'oll') {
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
