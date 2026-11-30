import { applyAlg, invertAlg, recolor, SOLVED, AUFS, f2lSolved, type State } from './cube';
import { algsFor, slotFor, type AlgCase, type AlgSet } from './algs';
import { f2lKey, type Slot } from './f2l';

/**
 * The cube state that the case's main alg solves (centers home, F2L solved, or for an
 * F2L case: everything but the slot's pair solved). F2L cases are set up for `slot`,
 * or their first slot.
 */
export function caseState(c: AlgCase, slot?: Slot | null): State {
	return recolor(applyAlg(SOLVED, invertAlg(algsFor(c, slotFor(c, slot))[0])));
}

const cache = new Map<string, State>();
export function caseStateCached(c: AlgCase, slot?: Slot | null): State {
	const k = c.set + ':' + c.id + ':' + (slotFor(c, slot) ?? '');
	let s = cache.get(k);
	if (!s) cache.set(k, (s = caseState(c, slot)));
	return s;
}

/** Does `alg` (plus optional AUF after) solve the step for `state`? For F2L the last layer is ignored. */
export function algSolves(state: State, alg: string, set: AlgSet): boolean {
	const after = recolor(applyAlg(state, alg));
	if (set === 'f2l') return f2lSolved(after);
	if (set === 'oll') {
		if (!f2lSolved(after)) return false;
		return after.slice(0, 9) === 'UUUUUUUUU';
	}
	return AUFS.some((a) => (a ? recolor(applyAlg(after, a)) : after) === SOLVED);
}

/** Alternative alg solves the case (for `slot`, if F2L) from some U-angle. */
export function algSolvesCase(c: AlgCase, alg: string, slot?: Slot | null): boolean {
	const s = caseStateCached(c, slot);
	return AUFS.some((a) => algSolves(a ? applyAlg(s, a) : s, alg, c.set));
}

/** Canonical key of the case pattern, invariant to pre-AUF (for uniqueness checks). */
export function patternKey(state: State, set: AlgSet, slot: Slot = 'FR'): string {
	if (set === 'f2l') return f2lKey(state, slot);
	const keys = AUFS.map((a) => {
		const s = a ? applyAlg(state, a) : state;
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
