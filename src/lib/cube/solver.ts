import Cube from 'cubejs';

/**
 * Time-bounded two-phase search on top of cubejs' move and pruning tables.
 *
 * cubejs' own `solve()` stops at the first solution it finds (usually 19 to 22 moves).
 * This keeps searching longer phase-1 paths with a tighter phase-2 bound until the time
 * budget runs out, the same idea as csTimer's min2phase. Last-layer states come out
 * a lot shorter that way, which means scrambles you can apply faster.
 */

const NAMES = ['U', 'R', 'F', 'D', 'L', 'B'].flatMap((f) => [f, f + '2', f + "'"]);
const PHASE2 = new Set([0, 1, 2, 4, 7, 9, 10, 11, 13, 16]);
const N_SLICE1 = 495;
const N_SLICE2 = 24;
const N_PARITY = 2;

// Never the same face twice in a row; opposite faces only in one order (U D, never D U).
const allowed = (last: number, face: number) => last < 0 || (face !== last && face !== last - 3);
const MOVES1: number[][] = [];
const MOVES2: number[][] = [];
for (let last = -1; last < 6; last++) {
	const m1: number[] = [];
	const m2: number[] = [];
	for (let f = 0; f < 6; f++) {
		if (!allowed(last, f)) continue;
		for (let p = 0; p < 3; p++) {
			m1.push(f * 3 + p);
			if (f === 0 || f === 3 || p === 1) m2.push(f * 3 + p);
		}
	}
	MOVES1[last + 1] = m1;
	MOVES2[last + 1] = m2;
}

type Tables = Record<string, number[][]>;
interface CubeCoords {
	flip(): number;
	twist(): number;
	FRtoBR(): number;
	cornerParity(): number;
	URFtoDLF(): number;
	URtoUL(): number;
	UBtoDF(): number;
	upright(): string;
}

const prune = (table: ArrayLike<number>, i: number) => (table[i >> 3] >>> ((i & 7) << 2)) & 0xf;

export function solveShort(facelets: string, budgetMs = 150, maxLen = 22): string {
	const cube = Cube.fromString(facelets) as unknown as CubeCoords;
	// Centres off their usual faces: hand it to cubejs, which rotates first.
	if (cube.upright() !== '') return Cube.fromString(facelets).solve();

	const mt = (Cube as unknown as { moveTables: Tables }).moveTables;
	const pt = (Cube as unknown as { pruningTables: Record<string, ArrayLike<number>> }).pruningTables;
	const { flip: mFlip, twist: mTwist, FRtoBR: mSlice, URFtoDLF: mCorn, URtoDF: mEdge, URtoUL: mUL, UBtoDF: mDF, mergeURtoDF, parity: mPar } = mt;
	const pSliceFlip = pt.sliceFlip;
	const pSliceTwist = pt.sliceTwist;
	const pEdge = pt.sliceURtoDFParity;
	const pCorn = pt.sliceURFtoDLFParity;

	const root = {
		flip: cube.flip(),
		twist: cube.twist(),
		slice: (cube.FRtoBR() / N_SLICE2) | 0,
		parity: cube.cornerParity(),
		corn: cube.URFtoDLF(),
		frbr: cube.FRtoBR(),
		ul: cube.URtoUL(),
		df: cube.UBtoDF()
	};
	const dist1 = (flip: number, twist: number, slice: number) =>
		Math.max(prune(pSliceFlip, N_SLICE1 * flip + slice), prune(pSliceTwist, N_SLICE1 * twist + slice));
	const dist2 = (corn: number, edge: number, frbr: number, par: number) =>
		Math.max(prune(pEdge, (N_SLICE2 * edge + frbr) * N_PARITY + par), prune(pCorn, (N_SLICE2 * corn + frbr) * N_PARITY + par));

	const deadline = Date.now() + budgetMs;
	let nodes = 0;
	let timeUp = false;
	const tick = () => {
		if (++nodes % 2048 === 0 && best && Date.now() > deadline) timeUp = true;
		return timeUp;
	};

	const path1: number[] = [];
	const path2: number[] = [];
	let best: number[] | null = null;
	let bestLen = maxLen + 1;

	function phase2(corn: number, edge: number, frbr: number, par: number, depth: number, last: number): boolean {
		if (depth === 0) return corn === 0 && edge === 0 && frbr === 0 && par === 0;
		if (tick()) return false;
		for (const m of MOVES2[last + 1]) {
			const c = mCorn[corn][m];
			const e = mEdge[edge][m];
			const s = mSlice[frbr][m];
			const p = mPar[par][m];
			if (dist2(c, e, s, p) >= depth) continue;
			path2.push(m);
			if (phase2(c, e, s, p, depth - 1, (m / 3) | 0)) return true;
			path2.pop();
		}
		return false;
	}

	function startPhase2() {
		// replay the phase-1 path on the phase-2 coordinates
		let { corn, frbr, parity, ul, df } = root;
		for (const m of path1) {
			corn = mCorn[corn][m];
			frbr = mSlice[frbr][m];
			parity = mPar[parity][m];
			ul = mUL[ul][m];
			df = mDF[df][m];
		}
		const edge = mergeURtoDF[ul][df];
		const last = path1.length ? (path1[path1.length - 1] / 3) | 0 : -1;
		const d0 = dist2(corn, edge, frbr, parity);
		for (let d = d0; path1.length + d < bestLen && !timeUp; d++) {
			path2.length = 0;
			if (phase2(corn, edge, frbr, parity, d, last)) {
				best = [...path1, ...path2];
				bestLen = best.length;
				return;
			}
		}
	}

	function phase1(flip: number, twist: number, slice: number, depth: number, last: number) {
		if (depth === 0) {
			const lm = path1[path1.length - 1];
			if (flip === 0 && twist === 0 && slice === 0 && (lm === undefined || !PHASE2.has(lm))) startPhase2();
			return;
		}
		if (tick()) return;
		for (const m of MOVES1[last + 1]) {
			const f = mFlip[flip][m];
			const t = mTwist[twist][m];
			const s = (mSlice[slice * N_SLICE2][m] / N_SLICE2) | 0;
			if (dist1(f, t, s) >= depth) continue;
			path1.push(m);
			phase1(f, t, s, depth - 1, (m / 3) | 0);
			path1.pop();
			if (timeUp) return;
		}
	}

	for (let d1 = dist1(root.flip, root.twist, root.slice); d1 < bestLen && !timeUp; d1++) phase1(root.flip, root.twist, root.slice, d1, -1);

	if (!best) return Cube.fromString(facelets).solve();
	return (best as number[]).map((m) => NAMES[m]).join(' ');
}
