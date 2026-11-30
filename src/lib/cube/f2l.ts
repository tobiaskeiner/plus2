/**
 * F2L slots: which facelets belong to each slot, slot checks, and a case key that
 * identifies an F2L case independent of the slot it is solved into.
 */
import { applyAlg, CORNERS, EDGES, recolor, SOLVED, type State } from './cube';

export type Slot = 'FR' | 'FL' | 'BR' | 'BL';
export const SLOTS: Slot[] = ['FR', 'FL', 'BR', 'BL'];
export const SLOT_LABEL: Record<Slot, string> = { FR: 'Front right', FL: 'Front left', BR: 'Back right', BL: 'Back left' };
/** In running text: 'front-right slot' */
export const SLOT_NAME: Record<Slot, string> = { FR: 'front-right', FL: 'front-left', BR: 'back-right', BL: 'back-left' };
export const isSlot = (s: unknown): s is Slot => SLOTS.includes(s as Slot);

/** Corner and edge facelets of each slot (D-layer corner, E-layer edge). */
const SLOT_FACELETS: Record<Slot, number[]> = {
	FR: [...CORNERS[4], ...EDGES[8]],
	FL: [...CORNERS[5], ...EDGES[9]],
	BL: [...CORNERS[6], ...EDGES[10]],
	BR: [...CORNERS[7], ...EDGES[11]]
};
/** The colours of each slot's corner and edge in a solved cube. */
const SLOT_PIECES: Record<Slot, string[]> = {
	FR: ['DFR', 'FR'],
	FL: ['DFL', 'FL'],
	BL: ['DBL', 'BL'],
	BR: ['DBR', 'BR']
};

export const slotSolved = (s: State, slot: Slot) => SLOT_FACELETS[slot].every((i) => s[i] === SOLVED[i]);

/** D face plus the D-layer edges' side stickers. */
export const crossSolved = (s: State) => [28, 30, 31, 32, 34, 25, 16, 43, 52].every((i) => s[i] === SOLVED[i]);

/** Slots that are not solved, in SLOTS order. */
export const brokenSlots = (s: State) => SLOTS.filter((slot) => !slotSolved(s, slot));

/** Whole-cube turn that brings a slot to the front right. */
export const TO_FRONT_RIGHT: Record<Slot, string> = { FR: '', FL: "y'", BR: 'y', BL: 'y2' };

const PIECES = [...CORNERS, ...EDGES];
const colourSet = (s: State, p: number[]) => p.map((i) => s[i]).sort().join('');
const sorted = (name: string) => name.split('').sort().join('');

/** The facelets of every piece whose colours are one of `names` ('DFR', 'FR', ...). */
function piecesOf(s: State, names: string[]): Set<number> {
	const want = new Set(names.map(sorted));
	const out = new Set<number>();
	for (const p of PIECES) if (want.has(colourSet(s, p))) p.forEach((i) => out.add(i));
	return out;
}

/**
 * Where a slot's corner and edge sit, seen with that slot turned to the front right,
 * up to a U turn. Two states with the same key are the same F2L case.
 * `s` must have its centres in place (recoloured).
 */
export function f2lKey(s: State, slot: Slot): string {
	const turn = TO_FRONT_RIGHT[slot];
	// a y turn moves the centres, so relabel the colours to match the new front
	const r = turn ? recolor(applyAlg(s, turn)) : s;
	const keys = ['', 'U', 'U2', "U'"].map((a) => {
		const t = a ? applyAlg(r, a) : r;
		const keep = piecesOf(t, SLOT_PIECES.FR);
		return Array.from(t, (c, i) => (keep.has(i) ? c : '.')).join('');
	});
	return keys.sort()[0];
}

/** facelet -> every facelet of its piece (centres map to themselves) */
const PIECE_OF: number[][] = Array.from({ length: 54 }, (_, i) => PIECES.find((p) => p.includes(i)) ?? [i]);

/** Does the sticker at `i` belong to a last-layer piece (one with a U-coloured sticker)? */
export const onLastLayerPiece = (s: State, i: number) => PIECE_OF[i].some((j) => s[j] === 'U');

/**
 * Whole-cube turn for drawing a case: the target slot at the front right, like the
 * algorithm sheets. Cases that involve two slots keep the usual view unless one of
 * them would be hidden at the back left.
 */
export function viewTurn(s: State, slot: Slot): string {
	const broken = brokenSlots(s);
	if (broken.length > 1 && !broken.includes('BL')) return '';
	return TO_FRONT_RIGHT[slot];
}
