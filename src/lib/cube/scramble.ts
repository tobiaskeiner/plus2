import Cube from 'cubejs';
import { invertAlg, parseAlg, type State } from './cube';
import { solveShort } from './solver';

/**
 * Random-state 3x3 scrambles, made when asked. Case scrambles for the trainers come from
 * precomputed pools instead (src/lib/cube/pools.ts), built with this same solver.
 */

let ready = false;
export function initSolver() {
	if (ready) return;
	const t = Date.now();
	Cube.initSolver();
	ready = true;
	console.log(`[plus2] scramble solver ready in ${Date.now() - t}ms`);
}

/** Scramble that produces `state`: a short two-phase solution, inverted. */
export function scrambleFor(state: State, budgetMs = 200): string {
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
