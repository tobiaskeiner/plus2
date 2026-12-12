/** The Solve page's scramble types; kept apart from the generators (src/lib/cube/subsets.ts) so pages can list them without loading the solver. */

export type SubsetType = '2gen-ru' | '2gen-lu' | '2gen-mu' | '3gen-fru' | '3gen-rul' | '3gen-rru' | 'domino' | 'half' | 'lsll';
export type ScrambleType = '333' | SubsetType;

export const SCRAMBLE_TYPES: { id: ScrambleType; label: string }[] = [
	{ id: '333', label: '3x3 random state' },
	{ id: '2gen-ru', label: '2-gen R U' },
	{ id: '2gen-lu', label: '2-gen L U' },
	{ id: '2gen-mu', label: 'Roux M U' },
	{ id: '3gen-fru', label: '3-gen F R U' },
	{ id: '3gen-rul', label: '3-gen R U L' },
	{ id: '3gen-rru', label: '3-gen R r U' },
	{ id: 'domino', label: 'Domino subgroup' },
	{ id: 'half', label: 'Half turns only' },
	{ id: 'lsll', label: 'Last slot + last layer' }
];
export const SCRAMBLE_TYPE_IDS = SCRAMBLE_TYPES.map((t) => t.id);
export const isScrambleType = (s: unknown): s is ScrambleType => SCRAMBLE_TYPE_IDS.includes(s as ScrambleType);
export const isSubset = (s: unknown): s is SubsetType => s !== '333' && isScrambleType(s);
