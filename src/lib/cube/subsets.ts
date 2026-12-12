import Cube from 'cubejs';
import { applyAlg, SOLVED, type State } from './cube';
import { scrambleFor, initSolver } from './scramble';
import type { SubsetType } from './scramble-types';

/**
 * Scrambles that stay inside a subset of the moves, for practising one-handed 2-gen,
 * Roux last six edges, the domino and so on. Each is a run of random moves from its own
 * moves, so a scramble never needs a turn the subset leaves out. "Last slot + last layer"
 * is random state instead: the first three pairs solved, everything else mixed, as a short
 * scramble from the solver.
 */

export * from './scramble-types';

const Q = ['', '2', "'"];
const H = ['2'];
/** layer → the turns it may make, for each subset made of random moves */
const GENS: Record<Exclude<SubsetType, 'lsll'>, Record<string, string[]>> = {
	'2gen-ru': { R: Q, U: Q },
	'2gen-lu': { L: Q, U: Q },
	'2gen-mu': { M: Q, U: Q },
	'3gen-fru': { F: Q, R: Q, U: Q },
	'3gen-rul': { R: Q, U: Q, L: Q },
	'3gen-rru': { R: Q, r: Q, U: Q },
	domino: { U: Q, D: Q, R: H, L: H, F: H, B: H },
	half: { U: H, D: H, R: H, L: H, F: H, B: H }
};
const AXIS: Record<string, number> = { R: 0, L: 0, M: 0, r: 0, U: 1, D: 1, F: 2, B: 2 };

/** Moves per scramble: enough for a well-mixed cube in every subset. */
export const SUBSET_LENGTH = 25;

/**
 * `n` random turns from `gens`. Turns on one axis commute, so in a row of turns on the same
 * axis each layer turns once at most (no `R L R`, no `R r R`), and nothing cancels.
 */
export function randomMoves(gens: Record<string, string[]>, n: number, rand = Math.random): string[] {
	const layers = Object.keys(gens);
	const out: string[] = [];
	let axis = -1;
	let used = new Set<string>();
	while (out.length < n) {
		const free = layers.filter((l) => AXIS[l] !== axis || !used.has(l));
		const l = free[Math.floor(rand() * free.length)];
		if (AXIS[l] !== axis) {
			axis = AXIS[l];
			used = new Set();
		}
		used.add(l);
		const p = gens[l];
		out.push(l + p[Math.floor(rand() * p.length)]);
	}
	return out;
}

const shuffle = <T>(a: T[], rand: () => number) => {
	for (let i = a.length - 1; i > 0; i--) {
		const j = Math.floor(rand() * (i + 1));
		[a[i], a[j]] = [a[j], a[i]];
	}
	return a;
};
const parity = (p: number[]) => {
	let swaps = 0;
	const seen = new Array(p.length).fill(false);
	for (let i = 0; i < p.length; i++) {
		if (seen[i]) continue;
		let len = 0;
		for (let j = i; !seen[j]; j = p[j]) (seen[j] = true), len++;
		swaps += len - 1;
	}
	return swaps & 1;
};

/** A random state with the first three F2L pairs solved: the last layer and the front-right pair mixed. */
export function lsllState(rand = Math.random): State {
	// cubejs' indices: corners URF UFL ULB UBR DFR …, edges UR UF UL UB … FR
	const cs = [0, 1, 2, 3, 4];
	const es = [0, 1, 2, 3, 8];
	const cp = [0, 1, 2, 3, 4, 5, 6, 7];
	const ep = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11];
	let pc: number[], pe: number[];
	do {
		pc = shuffle([...cs], rand);
		pe = shuffle([...es], rand);
	} while (parity(pc.map((x) => cs.indexOf(x))) !== parity(pe.map((x) => es.indexOf(x))));
	cs.forEach((at, i) => (cp[at] = pc[i]));
	es.forEach((at, i) => (ep[at] = pe[i]));
	const co = new Array(8).fill(0);
	const eo = new Array(12).fill(0);
	let twist = 0;
	let flip = 0;
	for (const at of cs.slice(1)) twist += co[at] = Math.floor(rand() * 3);
	co[cs[0]] = (3 - (twist % 3)) % 3;
	for (const at of es.slice(1)) flip += eo[at] = Math.floor(rand() * 2);
	eo[es[0]] = flip % 2;
	const c = new (Cube as unknown as new (s: object) => Cube)({ center: [0, 1, 2, 3, 4, 5], cp, co, ep, eo });
	return c.asString();
}

export function subsetScramble(type: SubsetType, rand = Math.random): { scramble: string; state: State } {
	if (type === 'lsll') {
		initSolver();
		let state: State;
		do state = lsllState(rand);
		while (state === SOLVED);
		return { scramble: scrambleFor(state, 150), state };
	}
	const moves = randomMoves(GENS[type], SUBSET_LENGTH, rand);
	return { scramble: moves.join(' '), state: applyAlg(SOLVED, moves) };
}
