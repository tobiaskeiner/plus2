import { applyAlg, SOLVED } from './cube';
import { findCase, slotsOf, type AlgSet } from './algs';
import type { Slot } from './f2l';
import type { ScrambleResult } from '../api';

/**
 * Case scrambles for the trainers, picked from pools made ahead of time by
 * scripts/gen-scrambles.ts (`pnpm scrambles`): every state of each PLL and OLL case,
 * and a random sample for OLL over a random PLL and for F2L over a random last layer.
 * Each pool is its own file, loaded on first use, so a page only fetches the set it trains.
 */

export type PoolName = 'pll' | 'oll' | 'oll-pll' | 'f2l';
/** Scrambles by case id; F2L ones by case id and slot. */
export type Pool = Record<string, string[]>;
export type F2LPool = Record<string, Partial<Record<Slot, string[]>>>;

const loaders = {
	pll: () => import('./pools/pll.json'),
	oll: () => import('./pools/oll.json'),
	'oll-pll': () => import('./pools/oll-pll.json'),
	f2l: () => import('./pools/f2l.json')
};
const loaded = new Map<PoolName, Promise<unknown>>();

export function loadPool(name: 'f2l'): Promise<F2LPool>;
export function loadPool(name: Exclude<PoolName, 'f2l'>): Promise<Pool>;
export function loadPool(name: PoolName): Promise<Pool | F2LPool> {
	let p = loaded.get(name);
	if (!p) {
		p = loaders[name]().then((m) => m.default);
		p.catch(() => loaded.delete(name)); // a failed fetch is tried again next time
		loaded.set(name, p);
	}
	return p as Promise<Pool | F2LPool>;
}

export interface CaseScrambleOptions {
	/** OLL: also mix the last-layer permutation, like a real solve */
	randomPll?: boolean;
	/** F2L: slots to pick from; a case that has none of them uses one of its own */
	slots?: Slot[];
}

const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];

/**
 * A random-state scramble for a case, with random AUFs. F2L cases come over a random last
 * layer, set up in one of the allowed slots, which is returned as `slot`.
 */
export async function caseScramble(set: AlgSet, id: string, opts: CaseScrambleOptions = {}): Promise<ScrambleResult> {
	const c = findCase(set, id);
	if (!c) throw new Error(`Unknown case ${set}:${id}`);
	let list: string[] | undefined;
	let slot: Slot | undefined;
	if (set === 'f2l') {
		const own = slotsOf(c);
		const allowed = own.filter((s) => opts.slots?.includes(s));
		slot = pick(allowed.length ? allowed : own);
		list = (await loadPool('f2l'))[id]?.[slot];
	} else {
		list = (await loadPool(set === 'oll' && opts.randomPll ? 'oll-pll' : set))[id];
	}
	// src/lib/cube/pools.test.ts makes sure this can't happen
	if (!list?.length) throw new Error(`No scrambles for ${set}:${id}${slot ? ` in ${slot}` : ''}`);
	const scramble = pick(list);
	return { scramble, state: applyAlg(SOLVED, scramble), ...(slot && { slot }) };
}
