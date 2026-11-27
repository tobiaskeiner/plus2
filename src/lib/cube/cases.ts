import { applyAlg, invertAlg, recolor, SOLVED, AUFS, f2lSolved, type State } from './cube';
import type { AlgCase } from './algs';

/** The cube state that the case's main alg solves (centers home, F2L solved). */
export function caseState(c: AlgCase): State {
	return recolor(applyAlg(SOLVED, invertAlg(c.algs[0])));
}

const cache = new Map<string, State>();
export function caseStateCached(c: AlgCase): State {
	const k = c.set + ':' + c.id;
	let s = cache.get(k);
	if (!s) cache.set(k, (s = caseState(c)));
	return s;
}

/** Does `alg` (plus optional AUF after) solve the last-layer step for `state`? */
export function algSolves(state: State, alg: string, set: 'oll' | 'pll'): boolean {
	const after = recolor(applyAlg(state, alg));
	if (set === 'oll') {
		if (!f2lSolved(after)) return false;
		return after.slice(0, 9) === 'UUUUUUUUU';
	}
	return AUFS.some((a) => (a ? recolor(applyAlg(after, a)) : after) === SOLVED);
}

/** Alternative alg solves the case from some U-angle. */
export function algSolvesCase(c: AlgCase, alg: string): boolean {
	const s = caseStateCached(c);
	return AUFS.some((a) => algSolves(a ? applyAlg(s, a) : s, alg, c.set));
}

/** Canonical key of the LL pattern, invariant to pre-AUF (for uniqueness checks). */
export function patternKey(state: State, set: 'oll' | 'pll'): string {
	const keys = AUFS.map((a) => {
		let s = a ? applyAlg(state, a) : state;
		if (set === 'oll') {
			// orientation only: mark U-colored stickers on the top layer
			const idx = [0, 1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 18, 19, 20, 36, 37, 38, 45, 46, 47];
			return idx.map((i) => (s[i] === 'U' ? '1' : '0')).join('');
		}
		// PLL: compare up to post-AUF as well
		return AUFS.map((b) => {
			const t = b ? recolor(applyAlg(s, b)) : s;
			return t;
		}).sort()[0];
	});
	return keys.sort()[0];
}
