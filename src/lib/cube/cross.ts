import { applyAlg, applyMove, recolor, EDGES, type Face, type State } from './cube';

/** Standard WCA color scheme (white top, green front). */
export const COLOR_OF: Record<Face, string> = {
	U: 'white',
	D: 'yellow',
	F: 'green',
	B: 'blue',
	R: 'red',
	L: 'orange'
};

/** Rotation that brings face X (in scramble orientation) to the bottom. */
export const ROTATION_TO_D: Record<Face, string> = {
	U: 'z2',
	D: '',
	F: "x'",
	B: 'x',
	R: 'z',
	L: "z'"
};

const FACE_MOVES = ['U', 'D', 'R', 'L', 'F', 'B'].flatMap((f) => [f, f + '2', f + "'"]);
const EDGE_FACELETS = EDGES.flat(); // 24 slots
const SLOT_OF = new Map(EDGE_FACELETS.map((f, i) => [f, i]));

// moveTable[slot * 18 + m] = new slot
const moveTable = new Uint8Array(24 * 18);
{
	// mark each facelet with a unique char, then read where it lands
	const chars = Array.from({ length: 54 }, (_, i) => String.fromCharCode(48 + i)).join('');
	FACE_MOVES.forEach((m, mi) => {
		const after = applyMove(chars, m);
		for (let pos = 0; pos < 54; pos++) {
			const src = after.charCodeAt(pos) - 48;
			const s = SLOT_OF.get(src);
			if (s !== undefined) moveTable[s * 18 + mi] = SLOT_OF.get(pos)!;
		}
	});
}

// cross edges ordered by their side color F, R, B, L; solved D-sticker slots:
const GOAL = [28, 32, 34, 30].map((f) => SLOT_OF.get(f)!);
const SIZE = 24 ** 4;
const enc = (a: number, b: number, c: number, d: number) => ((a * 24 + b) * 24 + c) * 24 + d;

let dist: Uint8Array | null = null;
function table(): Uint8Array {
	if (dist) return dist;
	dist = new Uint8Array(SIZE).fill(255);
	let frontier = [GOAL.slice()];
	dist[enc(GOAL[0], GOAL[1], GOAL[2], GOAL[3])] = 0;
	let depth = 0;
	while (frontier.length) {
		const next: number[][] = [];
		for (const st of frontier) {
			for (let m = 0; m < 18; m++) {
				const n = st.map((s) => moveTable[s * 18 + m]);
				const k = enc(n[0], n[1], n[2], n[3]);
				if (dist[k] === 255) {
					dist[k] = depth + 1;
					next.push(n);
				}
			}
		}
		frontier = next;
		depth++;
	}
	return dist;
}

/** Extract cross state for the D face of a (recolored) state. */
function crossState(state: State): number[] {
	const side: Face[] = ['F', 'R', 'B', 'L'];
	const out = new Array(4);
	for (const [a, b] of EDGES) {
		for (const [d, o] of [
			[a, b],
			[b, a]
		]) {
			if (state[d] === 'D') {
				const idx = side.indexOf(state[o] as Face);
				if (idx >= 0) out[idx] = SLOT_OF.get(d);
			}
		}
	}
	return out;
}

const AXIS: Record<string, number> = { U: 0, D: 0, R: 1, L: 1, F: 2, B: 2 };
const ORDER: Record<string, number> = { U: 0, D: 1, R: 0, L: 1, F: 0, B: 1 };

export interface CrossSolution {
	face: Face;
	color: string;
	rotation: string;
	length: number;
	solutions: string[][];
}

/**
 * All optimal cross solutions (up to `limit`) for the cross on `face`
 * of the scrambled state (scramble applied in standard orientation).
 */
export function solveCross(scrambled: State, face: Face, limit = 8): CrossSolution {
	const rotation = ROTATION_TO_D[face];
	const s = recolor(rotation ? applyAlg(scrambled, rotation) : scrambled);
	const t = table();
	const start = crossState(s);
	const d0 = t[enc(start[0], start[1], start[2], start[3])];
	const solutions: string[][] = [];
	const path: string[] = [];

	const dfs = (st: number[], d: number, last: string) => {
		if (solutions.length >= limit) return;
		if (d === 0) {
			solutions.push(path.slice());
			return;
		}
		for (let m = 0; m < 18; m++) {
			const mv = FACE_MOVES[m];
			const f = mv[0];
			if (last) {
				if (f === last) continue;
				// canonical order for commuting opposite faces
				if (AXIS[f] === AXIS[last] && ORDER[f] < ORDER[last]) continue;
			}
			const n = st.map((x) => moveTable[x * 18 + m]);
			if (t[enc(n[0], n[1], n[2], n[3])] !== d - 1) continue;
			path.push(mv);
			dfs(n, d - 1, f);
			path.pop();
		}
	};
	dfs(start, d0, '');
	return { face, color: COLOR_OF[face], rotation, length: d0, solutions };
}

export const CROSS_FACES: Face[] = ['D', 'U', 'F', 'B', 'R', 'L'];
