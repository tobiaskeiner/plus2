/**
 * 54-facelet 3x3 model in Kociemba order (U R F D L B, 9 each, row-major).
 * Supports face turns, wide turns (r / Rw), slices (M E S) and rotations (x y z).
 */

export type Face = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';
export const FACES: Face[] = ['U', 'R', 'F', 'D', 'L', 'B'];

type Vec = [number, number, number];

// Face geometry: normal, right, down (x = R, y = U, z = F)
const GEOM: Record<Face, { n: Vec; r: Vec; d: Vec }> = {
	U: { n: [0, 1, 0], r: [1, 0, 0], d: [0, 0, 1] },
	R: { n: [1, 0, 0], r: [0, 0, -1], d: [0, -1, 0] },
	F: { n: [0, 0, 1], r: [1, 0, 0], d: [0, -1, 0] },
	D: { n: [0, -1, 0], r: [1, 0, 0], d: [0, 0, -1] },
	L: { n: [-1, 0, 0], r: [0, 0, 1], d: [0, -1, 0] },
	B: { n: [0, 0, -1], r: [-1, 0, 0], d: [0, -1, 0] }
};

interface Sticker {
	pos: Vec;
	normal: Vec;
}

const STICKERS: Sticker[] = [];
for (const f of FACES) {
	const { n, r, d } = GEOM[f];
	for (let row = 0; row < 3; row++) {
		for (let col = 0; col < 3; col++) {
			const pos: Vec = [0, 1, 2].map((i) => n[i] + r[i] * (col - 1) + d[i] * (row - 1)) as Vec;
			STICKERS.push({ pos, normal: n });
		}
	}
}

const key = (s: Sticker) => `${s.pos.join(',')}|${s.normal.join(',')}`;
const INDEX = new Map(STICKERS.map((s, i) => [key(s), i]));

/** Rotate vector by +90deg (counter-clockwise looking from +axis) `times` times. */
function rot(v: Vec, axis: 0 | 1 | 2, times: number): Vec {
	let [x, y, z] = v;
	const t = ((times % 4) + 4) % 4;
	for (let i = 0; i < t; i++) {
		if (axis === 0) [y, z] = [-z, y];
		else if (axis === 1) [z, x] = [-x, z];
		else [x, y] = [-y, x];
	}
	return [x, y, z];
}

/** perm[i] = index of the facelet whose sticker moves INTO position i. */
export type Perm = Int8Array | number[];

function buildPerm(axis: 0 | 1 | 2, layers: number[], times: number): number[] {
	const perm = new Array(54);
	STICKERS.forEach((s, i) => {
		if (layers.includes(s.pos[axis])) {
			const np = rot(s.pos, axis, times);
			const nn = rot(s.normal, axis, times);
			const j = INDEX.get(`${np.join(',')}|${nn.join(',')}`)!;
			perm[j] = i;
		} else {
			perm[i] = i;
		}
	});
	return perm;
}

// Base quarter-turn definitions: axis, layers, rotation sign (+1 = ccw from +axis)
const BASE: Record<string, [0 | 1 | 2, number[], number]> = {
	U: [1, [1], -1],
	D: [1, [-1], 1],
	R: [0, [1], -1],
	L: [0, [-1], 1],
	F: [2, [1], -1],
	B: [2, [-1], 1],
	M: [0, [0], 1],
	E: [1, [0], 1],
	S: [2, [0], -1],
	u: [1, [1, 0], -1],
	d: [1, [-1, 0], 1],
	r: [0, [1, 0], -1],
	l: [0, [-1, 0], 1],
	f: [2, [1, 0], -1],
	b: [2, [-1, 0], 1],
	x: [0, [-1, 0, 1], -1],
	y: [1, [-1, 0, 1], -1],
	z: [2, [-1, 0, 1], -1]
};

const PERMS = new Map<string, number[]>();
for (const [name, [axis, layers, sign]] of Object.entries(BASE)) {
	PERMS.set(name, buildPerm(axis, layers, sign));
	PERMS.set(name + '2', buildPerm(axis, layers, sign * 2));
	PERMS.set(name + "'", buildPerm(axis, layers, -sign));
}

export const SOLVED = FACES.map((f) => f.repeat(9)).join('');

/** A cube state: string of 54 face letters. */
export type State = string;

export function applyMove(state: State, move: string): State {
	const p = PERMS.get(move);
	if (!p) throw new Error(`Unknown move: ${move}`);
	let out = '';
	for (let i = 0; i < 54; i++) out += state[p[i]];
	return out;
}

/**
 * Normalize notation: typographic quotes, Rw -> r, U2' -> U2, strip brackets,
 * expand "2(...)" repetition. Returns list of canonical tokens.
 */
export function parseAlg(alg: string): string[] {
	let s = alg.replace(/[’‘`´]/g, "'");
	// expand N(...) repetitions
	s = s.replace(/(^|\s)(\d)\(([^()]*)\)/g, (_, pre, n, inner) => pre + Array(+n).fill(inner).join(' '));
	s = s.replace(/[()\[\]]/g, ' ');
	const out: string[] = [];
	const re = /([URFDLBMESxyzurfdlb])(w)?(\d)?('?)(\d)?('?)/g;
	let m: RegExpExecArray | null;
	while ((m = re.exec(s))) {
		let face = m[1];
		if (m[2]) face = face.toLowerCase();
		const num = +(m[3] || m[5] || 1);
		const prime = !!(m[4] || m[6]);
		const amount = (((prime ? -num : num) % 4) + 4) % 4;
		if (amount === 0) continue;
		out.push(face + (amount === 1 ? '' : amount === 2 ? '2' : "'"));
	}
	return out;
}

export function applyAlg(state: State, alg: string | string[]): State {
	const moves = typeof alg === 'string' ? parseAlg(alg) : alg;
	return moves.reduce(applyMove, state);
}

export function invertMove(m: string): string {
	if (m.endsWith('2')) return m;
	if (m.endsWith("'")) return m.slice(0, -1);
	return m + "'";
}

export function invertAlg(alg: string | string[]): string[] {
	const moves = typeof alg === 'string' ? parseAlg(alg) : alg;
	return moves.slice().reverse().map(invertMove);
}

/** Merge consecutive same-face moves (only plain face letters of same kind). */
export function simplify(moves: string[]): string[] {
	const out: string[] = [];
	const amt = (m: string) => (m.endsWith('2') ? 2 : m.endsWith("'") ? 3 : 1);
	for (const m of moves) {
		const last = out[out.length - 1];
		if (last && last[0] === m[0]) {
			const a = (amt(last) + amt(m)) % 4;
			out.pop();
			if (a) out.push(m[0] + (a === 1 ? '' : a === 2 ? '2' : "'"));
		} else out.push(m);
	}
	return out;
}

/**
 * Relabel colors so that the centers read U R F D L B again. Used after algs that
 * contain rotations / slice moves (centers move, but colors are only labels).
 */
export function recolor(state: State): State {
	const map: Record<string, string> = {};
	FACES.forEach((f, i) => (map[state[i * 9 + 4]] = f));
	let out = '';
	for (let i = 0; i < 54; i++) out += map[state[i]];
	return out;
}

/** Facelet index helpers */
export const faceStart = (f: Face) => FACES.indexOf(f) * 9;

/** Pieces as facelet index tuples (Kociemba conventions). */
export const CORNERS: number[][] = [
	[8, 9, 20], [6, 18, 38], [0, 36, 47], [2, 45, 11],
	[29, 26, 15], [27, 44, 24], [33, 53, 42], [35, 17, 51]
];
export const EDGES: number[][] = [
	[5, 10], [7, 19], [3, 37], [1, 46], [32, 16], [28, 25],
	[30, 43], [34, 52], [23, 12], [21, 41], [50, 39], [48, 14]
];

/** True if first two layers (D layer + E layer) are solved relative to centers. */
export function f2lSolved(state: State): boolean {
	for (let i = 27; i < 36; i++) if (state[i] !== 'D') return false;
	for (const f of ['R', 'F', 'L', 'B'] as Face[]) {
		const s = faceStart(f);
		for (let i = 3; i < 9; i++) if (state[s + i] !== f) return false;
	}
	return true;
}

export function isSolved(state: State): boolean {
	return state === SOLVED;
}

export const AUFS = ['', 'U', 'U2', "U'"];
