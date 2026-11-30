/**
 * Algorithm sets transcribed from .algs/
 *  - "How to Learn OLL in One Month" by CubeHead (names, groups, notes)
 *  - "PLL Algorithms" by Feliks Zemdegs and Andy Klise
 *  - F2L: see f2l-algs.ts
 * The first alg in `algs` is the suggested one, the rest are alternatives.
 */
import { F2L, F2L_GROUPS } from './f2l-algs';
import { SLOTS, type Slot } from './f2l';

export { F2L, F2L_GROUPS };

export type AlgSet = 'f2l' | 'oll' | 'pll';
export const ALG_SETS: AlgSet[] = ['f2l', 'oll', 'pll'];
export const isAlgSet = (s: unknown): s is AlgSet => ALG_SETS.includes(s as AlgSet);

export interface AlgCase {
	id: string;
	set: AlgSet;
	name: string;
	group: string;
	algs: string[];
	/** Note / memory hint from the PDF */
	hint?: string;
	/** Marked as "Easy algs you should know" in the OLL PDF */
	easy?: boolean;
	/** PLL probability denominator (1/x) */
	prob?: number;
	/** F2L: algorithms for each slot the case is solved into; `algs` holds the first slot's */
	slots?: Partial<Record<Slot, string[]>>;
}

const oll = (
	id: string,
	group: string,
	name: string,
	algs: string[],
	hint?: string,
	easy?: boolean
): AlgCase => ({ id, set: 'oll', group, name, algs, hint, easy });

export const OLL_GROUPS = [
	'Oriented edges',
	'T-shapes',
	'Squares',
	'Solved corners',
	'Lightning bolts',
	'P-shapes',
	'C-shapes',
	'Fishes',
	'L-shapes',
	'W-shapes',
	'Lines',
	'Knight moves',
	'Awkward shapes',
	'Dot cases'
];

export const OLL: AlgCase[] = [
	// Oriented edges (solved cross)
	oll('sune', 'Oriented edges', 'Sune', ["R U R' U R U2' R'", "y' R' U2' R U R' U R"], 'Dopest alg of them all'),
	oll('anti-sune', 'Oriented edges', 'Anti-Sune', ["R U2 R' U' R U' R'", "y' R' U' R U' R' U2 R"], 'Inverse of the dopest alg of them all'),
	oll('cross', 'Oriented edges', 'Cross', ["(R U2 R') (U' R U R') (U' R U' R')", "y (R U R' U) (R U' R' U) (R U2' R')"], 'Begins and ends the same as (anti-)sune'),
	oll('bruno', 'Oriented edges', 'Bruno', ["R U2' R2' U' R2 U' R2' U2' R"], 'Never release the R face! And do the U-moves with left hand'),
	oll('chameleon', 'Oriented edges', 'Chameleon', ["(r U R' U') (r' F R F')"], "Sexy-move followed by sledge-hammer, starting with r's instead of R's"),
	oll('headlights', 'Oriented edges', 'Headlights', ["R2 D (R' U2 R) D' (R' U2 R')", "y2 R2' D' (R U2 R') D (R U2 R)"], "Try to push the D' with ringfinger. Probably hardest of this group"),
	oll('bowtie', 'Oriented edges', 'Bowtie', ["F' (r U R' U') r' F R"], "Same as Chameleon with the last F' in front"),

	// T-shapes
	oll('t', 'T-shapes', 'T', ["F (R U R' U') F'"], "F (sexy) F', easy right?", true),
	oll('key', 'T-shapes', 'Key', ["(R U R' U') (R' F R F')"], "(sexy) (sledge), I'll take it", true),

	// Squares
	oll('righty-square', 'Squares', 'Righty-Square', ["r U2 R' U' R U' r'"], 'Anti-Sune beginning and ending with wide moves'),
	oll('lefty-square', 'Squares', 'Lefty-Square', ["r' U2' R U R' U r"], 'Mirror of Righty-Square'),

	// Solved corners
	oll('arrow', 'Solved corners', 'Arrow', ["(r U R' U') M (U R U' R')"], '(wide sexy) M (insert)'),
	oll('h', 'Solved corners', 'H', ["(R U R' U') M' (U R U' r')"], "(sexy) M' (wide insert)"),

	// Lightning bolts
	oll('lightning', 'Lightning bolts', 'Lightning', ["r U R' U R U2' r'"], 'Wide Sune, easy right?'),
	oll('reverse-lightning', 'Lightning bolts', 'Reverse Lightning', ["r' U' R U' R' U2 r", "y2 l' U' L U' L' U2 l"], 'Mirror of Lightning'),
	oll('downstairs', 'Lightning bolts', 'Downstairs', ["r' (R2 U R' U R U2 R') U M'"], "M (Sune) U M'"),
	oll('upstairs', 'Lightning bolts', 'Upstairs', ["M' (R' U' R U' R' U2 R) U' M"], "M' (Sune-mirror) U' M"),
	oll('big-lightning', 'Lightning bolts', 'Big Lightning', ["R' F (R U R' U') F' U R"], "R' F (Sexy) F' U R", true),
	oll('lefty-big-lightning', 'Lightning bolts', 'Lefty Big Lightning', ["L F' (L' U' L U) F U' L'", "y2 (R U R') (F' U' F) (U R U2 R')"], 'Mirror of Big Lightning'),

	// P-shapes
	oll('p', 'P-shapes', 'P', ["f (R U R' U') f'", "y2 F (U R U' R') F'"], "f (sexy) f', F (inverse-sexy) F'", true),
	oll('inverse-p', 'P-shapes', 'Inverse P', ["f' (L' U' L U) f", "y R' U' F' U F R"], 'Mirror of P, second alg if you hate L moves'),
	oll('couch', 'P-shapes', 'Couch', ["R' U' F (U R U' R') F' R"], 'Inverse of Big Lightning'),
	oll('anti-couch', 'P-shapes', 'Anti-Couch', ["R U B' (U' R' U) R B R'", "S (R U R' U') (R' F R f')"], "Look up fingertrick, it's pretty dope"),

	// C-shapes
	oll('seein-headlights', 'C-shapes', "Seein' Headlights", ["R' U' (R' F R F') U R"], "R' U' (Sledge) U R, 'cause it's a C-shape with headlights", true),
	oll('city', 'C-shapes', 'City', ["(R U R' U') B' (R' F R F') B", "(R U R2' U') (R' F R U) R U' F'"], 'C and T'),

	// Fishes
	oll('mounted-fish', 'Fishes', 'Mounted Fish', ["F (R U' R' U') (R U R' F')"], 'One of the fastest. Super fast', true),
	oll('fish-salad', 'Fishes', 'Fish Salad', ["(R U2') (R2' F R F') (R U2' R')"], "(R U2' R') (sledge) (R U2' R')"),
	oll('kite', 'Fishes', 'Kite', ["(R U R' U') R' F (R2 U R' U') F'"], 'Starts as a T-perm'),
	oll('anti-kite', 'Fishes', 'Anti-Kite', ["(R U R' U) (R' F R F') (R U2' R')"], '(Su) (sledge) (ne)'),

	// L-shapes
	oll('breakneck', 'L-shapes', 'Breakneck', ["F (R U R' U') (R U R' U') F'"], "F (double Sexy) F'", true),
	oll('anti-breakneck', 'L-shapes', 'Anti-Breakneck', ["R' U' (R' F R F') (R' F R F') U R", "F' (L' U' L U) (L' U' L U) F"], "#1: R' U' (double Sledge) U R. #2: for lefties"),
	oll('frying-pan', 'L-shapes', 'Frying Pan', ["(r' U' R U') (R' U R U') R' U2 r"], 'Fat double Anti-Sune'),
	oll('anti-frying-pan', 'L-shapes', 'Anti-Frying Pan', ["(r U R' U) (R U' R' U) R U2' r'"], 'Mirror of Frying Pan'),
	oll('front-squeezy', 'L-shapes', 'Front Squeezy', ["r' U r2 U' r2' U' r2 U r'"], 'Never release r!'),
	oll('back-squeezy', 'L-shapes', 'Back Squeezy', ["r U' r2' U r2 U r2' U' r"], 'Mirror of Front Squeezy'),

	// W-shapes
	oll('mario', 'W-shapes', 'Mario', ["(R U R' U) (R U' R' U') (R' F R F')"], 'Sune with sledge insert'),
	oll('wario', 'W-shapes', 'Wario', ["(R' U' R U') (R' U R U) l U' R' U x", "y2 L' U' L U' L' U L U L F' L' F"], '#1: Mirror of Mario. #2: Lefty'),

	// Lines
	oll('ant', 'Lines', 'Ant', ["f (R U R' U') (R U R' U') f'", "y2 F (U R U' R') (U R U' R') F'"], "f 2(sexy) f', F 2(inverse-sexy) F'", true),
	oll('rice-cooker', 'Lines', 'Rice Cooker', ["(R U R' U R U') y (R U' R') F'", "(R' U' R U' R' U) y' (R' U R) B"], 'Starts like Sune with different insert'),
	oll('streetlights', 'Lines', 'Streetlights', ["r U r' (U R U' R') (U R U' R') r U' r'", "r' U' r (U' R' U R) (U' R' U R) r' U r"], '#1: long but fast. #2: Mirror'),
	oll('highway', 'Lines', 'Highway', ["R U2 R2 (U' R U' R') U2 F R F'", "y (R' F R U) (R U' R2' F') R2 U' R' (U R U R')"], '#1: shorter but shittier. #2: longer but fingertrickable'),

	// Knight moves
	oll('squeegee', 'Knight moves', 'Squeegee', ["(r' U' r) (R' U' R U) (r' U r)", "y2 l' U' l (L' U' L U) l' U l"], 'Second one for lefty-lovers, or if you want to know both angles'),
	oll('anti-squeegee', 'Knight moves', 'Anti-Squeegee', ["(r U r') (R U R' U') (r U' r')"], 'Mirror of Squeegee'),
	oll('gun', 'Knight moves', 'Gun', ["F U R U' R2' F' R U (R U' R')", "(r U' r') (U' r U r') (F' U F)"], 'I would say both algs are equally good'),
	oll('anti-gun', 'Knight moves', 'Anti-Gun', ["(R' F R) (U R' F' R) (F U' F')", "(r' U r) (U r' U' r) y (R U' R')"], 'You might want to look up some fingertricks for this one'),

	// Awkward shapes
	oll('poodle', 'Awkward shapes', 'Poodle', ["(R U R' U R U2' R') F (R U R' U') F'"], '(Sune) + (T-case), long but fast!'),
	oll('anti-poodle', 'Awkward shapes', 'Anti-Poodle', ["(R' U' R U' R' U2 R) F (R U R' U') F'"], '(Anti-Sune) + (T)'),
	oll('wtf', 'Awkward shapes', 'WTF', ["r2 D' (r U r') D r2 (U' r' U' r)", "y (R U R' U') (R U' R') (F' U' F) (R U R')"], '#1: very fast if you nail the D-move. #2: if you suck at D moves'),
	oll('anti-wtf', 'Awkward shapes', 'Anti-WTF', ["F U (R U2 R' U') (R U2 R' U') F'"], 'Do the first U with a lefty index push'),

	// Dot cases
	oll('blank', 'Dot cases', 'Blank', ["(R U2') (R2' F R F') U2' (R' F R F')"], "(R U2' R') (Sledge) U2' (Sledge)"),
	oll('zamboni', 'Dot cases', 'Zamboni', ["F (R U R' U') F' f (R U R' U') f'", "y (r U r') U2 R U2' R' U2 (r U' r')"], "F (Sexy) F' f (Sexy) f'"),
	oll('slash', 'Dot cases', 'Slash', ["(R U R' U) (R' F R F') U2' (R' F R F')"], "(R U R' U) (sledge) U2' (sledge)"),
	oll('x', 'Dot cases', 'X, aka Super lip', ["M U (R U R' U') M2' (U R U' r')"], "M U (sexy) M2' (fat insert)"),
	oll('bunny', 'Dot cases', 'Bunny', ["M U (R U R' U') M' (R' F R F')"], "M U (sexy) M' (sledge)"),
	oll('crown', 'Dot cases', 'Crown', ["(r U R' U R U2 r') (r' U' R U' R' U2 r)", "y R U2' (R2' F R F') U2' M' (U R U' r')"], '(Righty-Square) (Lefty-Square)'),
	oll('anti-nazi', 'Dot cases', 'Anti-Nazi', ["f (R U R' U') f' U' F (R U R' U') F'"], "f (sexy) f' U' (T)"),
	oll('nazi', 'Dot cases', 'Nazi', ["f (R U R' U') f' U F (R U R' U') F'"], "f (Sexy) f' U (T)")
];

const pll = (id: string, group: string, name: string, prob: number, algs: string[]): AlgCase => ({
	id,
	set: 'pll',
	group,
	name,
	algs,
	prob
});

export const PLL_GROUPS = [
	'Edges only',
	'Corners only',
	'Adjacent corner swap',
	'Diagonal corner swap',
	'G perms'
];

export const PLL: AlgCase[] = [
	pll('ub', 'Edges only', 'Ub', 18, ["R2 U (R U R' U') R' U' (R' U R')", "y2 (R' U R' U') R' U' (R' U R U) R2'"]),
	pll('ua', 'Edges only', 'Ua', 18, ["(R U' R U) R U (R U' R' U') R2", "y2 (R U R' U) (R' U' R2 U') R' U R' U R [U2]", "y2 (R2 U' R' U') R U R U (R U' R)"]),
	pll('z', 'Edges only', 'Z', 36, ["(M2' U M2' U) (M' U2) (M2' U2 M') [U2]", "y' M' U (M2' U M2') U (M' U2 M2) [U']"]),
	pll('h', 'Edges only', 'H', 72, ["(M2' U M2') U2 (M2' U M2')"]),
	pll('aa', 'Corners only', 'Aa', 18, ["x (R' U R') D2 (R U' R') D2 R2 x'", "y x' R2 D2 (R' U' R) D2 (R' U R') x"]),
	pll('ab', 'Corners only', 'Ab', 18, ["x R2' D2 (R U R') D2 (R U' R) x'", "y x' (R U' R) D2 (R' U R) D2 R2' x"]),
	pll('e', 'Corners only', 'E', 36, ["x' (R U' R' D) (R U R' D') (R U R' D) (R U' R' D') x"]),
	pll('ra', 'Adjacent corner swap', 'Ra', 18, ["(R U' R' U') (R U R D) (R' U' R D') (R' U2 R') [U']", "y' (L U2 L' U2) L F' (L' U' L U) L F L2' [U]", "(R U R' F') (R U2' R' U2') (R' F R U) (R U2' R') [U']"]),
	pll('rb', 'Adjacent corner swap', 'Rb', 18, ["(R' U2 R U2') R' F (R U R' U') R' F' R2 [U']", "(R' U2 R' D') (R U' R' D) (R U R U') (R' U' R) [U']"]),
	pll('ja', 'Adjacent corner swap', 'Ja', 18, ["(R' U L' U2) (R U' R' U2 R) L [U']", "y' (L' U' L F) (L' U' L U) L F' L2' U L [U]"]),
	pll('jb', 'Adjacent corner swap', 'Jb', 18, ["(R U R' F') (R U R' U') R' F R2 U' R' [U']"]),
	pll('t', 'Adjacent corner swap', 'T', 18, ["(R U R' U') (R' F R2 U') R' U' (R U R' F')"]),
	pll('f', 'Adjacent corner swap', 'F', 18, ["(R' U' F') (R U R' U') (R' F R2 U') (R' U' R U) (R' U R)", "y (R' U2 R' U') y (R' F' R2 U') (R' U R' F) R U' F"]),
	pll('v', 'Diagonal corner swap', 'V', 18, ["(R' U R' U') y (R' F' R2 U') (R' U R' F) R F"]),
	pll('y', 'Diagonal corner swap', 'Y', 18, ["F (R U' R' U') (R U R' F') (R U R' U') (R' F R F')"]),
	pll('na', 'Diagonal corner swap', 'Na', 72, ["(R U R' U) (R U R' F') (R U R' U') (R' F R2 U') R' U2 (R U' R')", "z (U R' D) (R2 U' R D') (U R' D) (R2 U' R D') [R'] z'"]),
	pll('nb', 'Diagonal corner swap', 'Nb', 72, ["(R' U R U') (R' F' U' F) (R U R' F) R' F' (R U' R)", "(R' U L' U2 R U' L) (R' U L' U2 R U' L) [U]"]),
	pll('ga', 'G perms', 'Ga', 18, ["R2 U (R' U R' U') (R U' R2) D U' (R' U R D') [U]", "R2 u (R' U R' U') R u' R2 y' (R' U R)"]),
	pll('gb', 'G perms', 'Gb', 18, ["(F' U' F) (R2 u R' U) (R U' R u') R2'", "y' R' U' y F (R2 u R' U) (R U' R u') R2'", "y' D (R' U' R U) D' (R2 U R' U) (R U' R U') R2' [U']"]),
	pll('gc', 'G perms', 'Gc', 18, ["R2 U' (R U' R U) (R' U R2 D') (U R U' R') D [U']", "y2 R2' F2 (R U2' R U2') R' F (R U R' U') R' F R2"]),
	pll('gd', 'G perms', 'Gd', 18, ["D' (R U R' U') D (R2 U' R U') (R' U R' U) R2 [U]", "(R U R') y' (R2 u' R U') (R' U R' u) R2"])
];

export const casesFor = (set: AlgSet) => (set === 'oll' ? OLL : set === 'pll' ? PLL : F2L);
export const groupsFor = (set: AlgSet) => (set === 'oll' ? OLL_GROUPS : set === 'pll' ? PLL_GROUPS : F2L_GROUPS);
export const findCase = (set: AlgSet, id: string) => casesFor(set).find((c) => c.id === id);

/** Slots an F2L case has algorithms for (none for last-layer cases). */
export const slotsOf = (c: AlgCase): Slot[] => SLOTS.filter((s) => c.slots?.[s]);

/** The case's algorithms for `slot`, or its usual ones. */
export const algsFor = (c: AlgCase, slot?: Slot | null): string[] => (slot && c.slots?.[slot]) || c.algs;

/** `slot` if the case has it, otherwise the case's first slot (undefined for last-layer cases). */
export const slotFor = (c: AlgCase, slot?: Slot | null): Slot | undefined => {
	const slots = slotsOf(c);
	return slot && slots.includes(slot) ? slot : slots[0];
};
