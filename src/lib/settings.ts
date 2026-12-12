import type { Face } from './cube/cube';
import type { AlgSet } from './cube/algs';
import { isSlot, type Slot } from './cube/f2l';
import { SCRAMBLE_TYPE_IDS, type ScrambleType } from './cube/scramble-types';

export interface Settings {
	inspection: boolean;
	inspectionAlerts: boolean;
	holdMs: number;
	timerDisplay: 'live' | 'seconds' | 'hidden';
	theme: 'system' | 'light' | 'dark';
	activeSession: number | null;
	/** Solve page: random state, or a subset of the moves (src/lib/cube/subsets.ts) */
	scrambleType: ScrambleType;
	crossFace: Face | 'all';
	f2lTargetMs: number;
	ollTargetMs: number;
	pllTargetMs: number;
	/** F2L trainer: the slots cases are set up in */
	f2lSlots: Slot[];
	learnPool: 'all' | 'selected';
	maxLearning: number;
	/** Learn mode: apply the suggested grade without asking */
	autoGrade: boolean;
	/** F2L/OLL/PLL trainers: time each case; off, you solve at your own pace and grade it yourself */
	trainTimer: boolean;
	/** OLL scrambles also mix the last-layer permutation (longer scrambles) */
	ollRandomPll: boolean;
	selected: Record<AlgSet, string[]>;
}

export const DEFAULT_SETTINGS: Settings = {
	inspection: false,
	inspectionAlerts: true,
	holdMs: 300,
	timerDisplay: 'live',
	theme: 'system',
	activeSession: null,
	scrambleType: '333',
	crossFace: 'U',
	f2lTargetMs: 2000,
	ollTargetMs: 2500,
	pllTargetMs: 3000,
	f2lSlots: ['FR'],
	learnPool: 'all',
	maxLearning: 4,
	autoGrade: true,
	trainTimer: true,
	ollRandomPll: false,
	selected: { f2l: [], oll: [], pll: [] }
};

export const targetFor = (s: Settings, set: AlgSet) => (set === 'oll' ? s.ollTargetMs : set === 'pll' ? s.pllTargetMs : s.f2lTargetMs);

const ONE_OF: Partial<Record<keyof Settings, readonly unknown[]>> = {
	timerDisplay: ['live', 'seconds', 'hidden'],
	theme: ['system', 'light', 'dark'],
	crossFace: ['U', 'R', 'F', 'D', 'L', 'B', 'all'],
	learnPool: ['all', 'selected'],
	scrambleType: SCRAMBLE_TYPE_IDS
};
const ids = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 100) : []);

/**
 * The known settings in `raw` that have the right type, so a request or a backup can't store
 * anything else. Keys that are missing or wrong are left out.
 */
export function cleanSettings(raw: unknown): Partial<Settings> {
	if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
	const r = raw as Record<string, unknown>;
	const out: Record<string, unknown> = {};
	for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
		if (!(k in r)) continue;
		const v = r[k];
		if (k === 'selected') {
			if (v && typeof v === 'object') {
				const sel = v as Record<string, unknown>;
				out.selected = { f2l: ids(sel.f2l), oll: ids(sel.oll), pll: ids(sel.pll) };
			}
		} else if (k === 'f2lSlots') {
			const slots = Array.isArray(v) ? [...new Set(v.filter(isSlot))] : [];
			if (slots.length) out.f2lSlots = slots;
		} else if (k === 'activeSession') {
			if (v === null || (typeof v === 'number' && Number.isInteger(v))) out[k] = v;
		} else if (ONE_OF[k]) {
			if (ONE_OF[k].includes(v)) out[k] = v;
		} else if (typeof v === typeof DEFAULT_SETTINGS[k] && (typeof v !== 'number' || Number.isFinite(v))) out[k] = v;
	}
	return out as Partial<Settings>;
}
