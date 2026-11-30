/**
 * F2L algorithms transcribed from .algs/
 *  - "F2L Algorithms – All Four Slot Angles" by Feliks Zemdegs and Andy Klise (cases 1–41)
 *  - "F2L Algorithms – Some Useful Cases" by Feliks Zemdegs (cases 42–51, plus a few
 *    alternatives for cases 12, 17 and 19; its other algorithms repeat cases 1–41)
 * Cases are numbered in the order of the first sheet. For every slot the first alg is the
 * suggested one, the rest are alternatives. Algorithms the sheet marks as needing another
 * empty slot would break that slot here, so they are kept in the note instead.
 */
import type { AlgCase } from './algs';
import { SLOTS, type Slot } from './f2l';

const f2l = (n: number, group: string, slots: Partial<Record<Slot, string[]>>, hint?: string): AlgCase => ({
	id: String(n),
	set: 'f2l',
	group,
	name: `F2L ${n}`,
	algs: slots[SLOTS.find((s) => slots[s])!]!,
	slots,
	hint
});

export const F2L_GROUPS = [
	'Basic inserts',
	'Case 1',
	'Case 2',
	'Case 3',
	'Incorrectly connected pieces',
	'Corner in place, edge in U face',
	'Edge in place, corner in U face',
	'Edge and corner in place',
	'Edge in another slot, corner oriented',
	'Edge in another slot, corner not oriented',
	'Corner solved, edge in another slot'
];

export const F2L: AlgCase[] = [
	f2l(1, 'Basic inserts', {
		FR: ["U (R U' R')"],
		FL: ["y' U (R U' R')", "y U (L U' L')"],
		BR: ["y U (R U' R')", "y' U (L U' L')"],
		BL: ["U (L U' L')"]
	}),
	f2l(2, 'Basic inserts', {
		FR: ["y' U' (R' U R)", "y U' (L' U L)"],
		FL: ["U' (L' U L)"],
		BR: ["U' (R' U R)"],
		BL: ["y U' (R' U R)", "y' U' (L' U L)"]
	}),
	f2l(3, 'Basic inserts', {
		FR: ["y' (R' U' R)", "y (L' U' L)"],
		FL: ["(L' U' L)"],
		BR: ["(R' U' R)"],
		BL: ["y (R' U' R)"]
	}),
	f2l(4, 'Basic inserts', {
		FR: ["(R U R')"],
		FL: ["y' (R U R')", "y (L U L')"],
		BR: ["y (R U R')", "y' (L U L')"],
		BL: ["(L U L')"]
	}),
	f2l(5, 'Case 1', {
		FR: ["U' (R U' R' U) y' (R' U' R)", "y' U (R' U' R U') (R' U' R)"],
		FL: ["U (L' U' L U') (L' U' L)"],
		BR: ["U (R' U' R U') (R' U' R)"],
		BL: ["y U (R' U' R U') (R' U' R)"]
	}),
	f2l(6, 'Case 1', {
		FR: ["U' (R U R' U) (R U R')"],
		FL: ["U (L' U L U') y' (R U R')"],
		BR: ["U (R' U R U') y (R U R')"],
		BL: ["U' (L U L' U) (L U L')"]
	}),
	f2l(7, 'Case 1', {
		FR: ["U' (R U2' R' U) y' (R' U' R)", "U' (R U2' R') d (R' U' R)"],
		FL: ["L U2' L2' U' (L2 U' L')"],
		BR: ["R U2' R2' U' (R2 U' R')"],
		BL: ["y R U2' R2' U' (R2 U' R')"]
	}),
	f2l(8, 'Case 1', {
		FR: ["R' U2' R2 U R2' U R", "y' U (R' U2 R) U' y (R U R')", "(R U' R' U) (R U' R') U2 (R U' R')"],
		FL: ["U (L' U2 L) U' y' (R U R')"],
		BR: ["U (R' U2 R) U' y (R U R')"],
		BL: ["L' U2 L2 U (L2' U L)"]
	}),
	f2l(9, 'Case 1', {
		FR: ["y' U (R' U R U') (R' U' R)"],
		FL: ["U (L' U L U') (L' U' L)"],
		BR: ["U (R' U R U') (R' U' R)"],
		BL: ["y U (R' U R U') (R' U' R)"]
	}),
	f2l(10, 'Case 1', {
		FR: ["U' (R U' R' U) (R U R')"],
		FL: ["y' U' (R U' R' U) (R U R')"],
		BR: ["y U' (R U' R' U) (R U R')"],
		BL: ["U' (L U' L' U) (L U L')"]
	}),
	f2l(11, 'Case 2', {
		FR: ["(U' R U R') U2 (R U' R')"],
		FL: ["y' (U' R U R') U2 (R U' R')"],
		BR: ["y (U' R U R') U2 (R U' R')", "U r' (U R U' R') U' r"],
		BL: ["(U' L U L') U2 (L U' L')"]
	}, "Front-left slot, when the back-left slot is empty: (L U L') y' (U R U' R')"),
	f2l(12, 'Case 2', {
		FR: ["y' (U R' U' R) U2' (R' U R)", "d (R' U' R) U2' (R' U R)", "r U' R' U R U r'"],
		FL: ["(U L' U' L) U2' (L' U L)"],
		BR: ["(U R' U' R) U2' (R' U R)"],
		BL: ["y (U R' U' R) U2' (R' U R)"]
	}, "(y' U) and d are interchangeable."),
	f2l(13, 'Case 2', {
		FR: ["U' (R U2' R') U2 (R U' R')"],
		FL: ["y' U' (R U2' R') U2 (R U' R')"],
		BR: ["y U' (R U2' R') U2 (R U' R')"],
		BL: ["U' (L U2 L') U2 (L U' L')"]
	}),
	f2l(14, 'Case 2', {
		FR: ["y' U (R' U2 R) U2' (R' U R)", "d (R' U2 R) U2' (R' U R)"],
		FL: ["U (L' U2 L) U2' (L' U L)"],
		BR: ["U (R' U2 R) U2' (R' U R)"],
		BL: ["y U (R' U2' R) U2' (R' U R)"]
	}),
	f2l(15, 'Case 3', {
		FR: ["U (R U2' R') U (R U' R')"],
		FL: ["y' U (R U2' R') U (R U' R')"],
		BR: ["y U (R U2' R') U (R U' R')"],
		BL: ["U (L U2' L') U (L U' L')"]
	}),
	f2l(16, 'Case 3', {
		FR: ["y' U' (R' U2 R) U' (R' U R)"],
		FL: ["U' (L' U2 L) U' (L' U L)"],
		BR: ["U' (R' U2 R) U' (R' U R)"],
		BL: ["y U' (R' U2 R) U' (R' U R)"]
	}),
	f2l(17, 'Case 3', {
		FR: ["U2 (R U R' U) (R U' R')", "(R U' R') U2 (R U R')"],
		FL: ["F R U2' R' F'", "F R U' R' U' F'"],
		BR: ["y U2 (R U R' U) (R U' R')"],
		BL: ["y' F R U2' R' F'"]
	}),
	f2l(18, 'Case 3', {
		FR: ["y' U2 (R' U' R) U' (R' U R)", "F' L' U2 L F"],
		FL: ["U2 (L' U' L) U' (L' U L)"],
		BR: ["U2 (R' U' R) U' (R' U R)", "R' F' U2 F R"],
		BL: ["y U2 (R' U' R) U' (R' U R)", "y R' F' U2 F R"]
	}, "The F-move algorithm is fewer moves, but less intuitive and less finger-friendly."),
	f2l(19, 'Incorrectly connected pieces', {
		FR: ["y' (R' U R) U2' y (R U R')", "(R U R') U2 (R U' R' U) (R U' R')", "M U r U' r' U' M'"],
		FL: ["(L' U L) U2' y' (R U R')"],
		BR: ["(R' U R) U2' y (R U R')", "(R2' F R F' R) U2' (R' U R)"],
		BL: ["y (R' U R) U2' y (R U R')"]
	}, "Back-left slot, when the front-left slot is empty: U' (L' U L U') (L U' L')"),
	f2l(20, 'Incorrectly connected pieces', {
		FR: ["(R U' R' U2) y' (R' U' R)", "U F (R U R' U') F' (U R U' R')"],
		FL: ["y' (R U' R' U2) y' (R' U' R)"],
		BR: ["y (R U' R' U2) y' (R' U' R)"],
		BL: ["(L U' L' U2) y (R' U' R)"]
	}, "Front-left slot, when the front-right slot is empty: (U' R U' R') U' (L' U' L)\nBack-right slot, when the front-right slot is empty: U (R U' R' U) (R' U' R)"),
	f2l(21, 'Incorrectly connected pieces', {
		FR: ["(R U2 R') U' (R U R')"],
		FL: ["y' (R U2 R') U' (R U R')"],
		BR: ["y (R U2 R') U' (R U R')"],
		BL: ["(L U2 L') U' (L U L')"]
	}),
	f2l(22, 'Incorrectly connected pieces', {
		FR: ["y' (R' U2 R) U (R' U' R)"],
		FL: ["(L' U2 L) U (L' U' L)"],
		BR: ["(R' U2' R) U (R' U' R)"],
		BL: ["y (R' U2' R) U (R' U' R)"]
	}),
	f2l(23, 'Incorrectly connected pieces', {
		FR: ["U (R U' R' U') (R U' R' U) (R U' R')", "(R U R' U2') (R U R' U') (R U R')"],
		FL: ["y' U (R U' R' U') (R U' R' U R U' R')", "y' (R U R' U2') (R U R' U') (R U R')"],
		BR: ["(R' U' R U' y) (R U' R' U) (R U' R')", "(U R' U2' R) y (R U2' R' U) (R U' R')"],
		BL: ["U (L U' L' U') (L U' L' U) (L U' L')"]
	}),
	f2l(24, 'Incorrectly connected pieces', {
		FR: ["y' U' (R' U R U) (R' U R U') (R' U R)", "F (U R U' R') F' (R U' R')"],
		FL: ["U' (L' U L U) (L' U L U') (L' U L)", "y' F (U R U' R') F' (R U' R')"],
		BR: ["U' (R' U R U) (R' U R U') (R' U R)", "y F (U R U' R') F' (R U' R')"],
		BL: ["y U' (R' U R U) (R' U R U') (R' U R)"]
	}),
	f2l(25, 'Corner in place, edge in U face', {
		FR: ["U' F' (R U R' U') R' F R", "R' F' R U (R U' R') F"],
		FL: ["(U' L' U L) d (R U' R')"],
		BR: ["(U' R' U R) y U (R U' R')"],
		BL: ["y' (U' L' U L) d (R U' R')"]
	}),
	f2l(26, 'Corner in place, edge in U face', {
		FR: ["U (R U' R') U' (F' U F)", "U (R U' R') (F R' F' R)"],
		FL: ["y' U (R U' R') U' (F' U F)", "y' U (R U' R') (F R' F' R)"],
		BR: ["y U (R U' R') U' (F' U F)", "y U (R U' R') (F R' F' R)"],
		BL: ["U (L U' L') d' (R' U R)"]
	}),
	f2l(27, 'Corner in place, edge in U face', {
		FR: ["(R U' R' U) (R U' R')"],
		FL: ["y' (R U' R' U) (R U' R')"],
		BR: ["y (R U' R' U) (R U' R')", "R' U2 R' F R F' R"],
		BL: ["(L U' L' U) (L U' L')"]
	}),
	f2l(28, 'Corner in place, edge in U face', {
		FR: ["y' (R' U R U') (R' U R)"],
		FL: ["(L' U L U') (L' U L)"],
		BR: ["(R' U R U') (R' U R)"],
		BL: ["y (R' U R U') (R' U R)"]
	}),
	f2l(29, 'Corner in place, edge in U face', {
		FR: ["y' (R' U' R U) (R' U' R)", "(R' F R F') U (R U' R')"],
		FL: ["(L' U' L U) (L' U' L)"],
		BR: ["(R' U' R U) (R' U' R)"],
		BL: ["y (R' U' R U) (R' U' R)"]
	}),
	f2l(30, 'Corner in place, edge in U face', {
		FR: ["(R U R' U') (R U R')"],
		FL: ["y' (R U R' U') (R U R')", "(r U' r' F) (r U' r' F)"],
		BR: ["y (R U R' U') (R U R')"],
		BL: ["(L U L' U') (L U L')"]
	}),
	f2l(31, 'Edge in place, corner in U face', {
		FR: ["(R U' R' U) y' (R' U R)", "U' (R' F R F') (R U' R')"],
		FL: ["(L' U L U') y' (R U' R')"],
		BR: ["(R' U R' F) (R F' R)", "(R' U R U') y (R U' R')"],
		BL: ["y (R' U R' F) (R F' R)"]
	}),
	f2l(32, 'Edge in place, corner in U face', {
		FR: ["(U R U' R') (U R U' R') (U R U' R')"],
		FL: ["(U' L' U L) (U' L' U L) (U' L' U L)"],
		BR: ["(U' R' U R) (U' R' U R) (U' R' U R)"],
		BL: ["(U L U' L') (U L U' L') (U L U' L')"]
	}),
	f2l(33, 'Edge in place, corner in U face', {
		FR: ["(U' R U' R') U2 (R U' R')"],
		FL: ["(U' L' U' L) U2 (L' U' L)"],
		BR: ["(U' R' U' R) U2 (R' U' R)"],
		BL: ["(U' L U' L') U2 (L U' L')"]
	}),
	f2l(34, 'Edge in place, corner in U face', {
		FR: ["U (R U R') U2 (R U R')"],
		FL: ["U (L' U L) U2' (L' U L)"],
		BR: ["U (R' U R) U2' (R' U R)"],
		BL: ["U (L U L') U2 (L U L')"]
	}),
	f2l(35, 'Edge in place, corner in U face', {
		FR: ["(U' R U R') d (R' U' R)"],
		FL: ["y' (U' R U R') d (R' U' R)"],
		BR: ["y (U' R U R') d (R' U' R)"],
		BL: ["(U2' L U L') d' (R' U R)"]
	}),
	f2l(36, 'Edge in place, corner in U face', {
		FR: ["U (F' U' F) U' (R U R')"],
		FL: ["U (L' U' L) y' U' (R U R')"],
		BR: ["U (R' U' R) y U' (R U R')"],
		BL: ["y U2' (R' U R) d (L U L')"]
	}),
	f2l(37, 'Edge and corner in place', {
		FR: ["(R U' R') d (R' U2 R) U2' (R' U R)"],
		FL: ["(L' U L U') y' (R U2' R' U2 R U' R')"],
		BR: ["(R' U R) d' (R U2' R') U2 (R U' R')"],
		BL: ["y (R' U R) d' (R U2' R' U2 R U' R')"]
	}),
	f2l(38, 'Edge and corner in place', {
		FR: ["(R U' R' U') R U R' U2 (R U' R')", "(R U R' U') R U2 R' U' (R U R')"],
		FL: ["(L' U L U') (L' U2 L U') (L' U L)"],
		BR: ["(R' U R U') (R' U2 R U') (R' U R)"],
		BL: ["(L U L' U') (L U2 L' U') (L U L')"]
	}),
	f2l(39, 'Edge and corner in place', {
		FR: ["(R U' R' U) (R U2' R') U (R U' R')", "(R U R') U2' (R U' R' U) (R U R')"],
		FL: ["(L' U' L U) (L' U2' L) U (L' U' L)", "(L' U L U) (L' U' L U2') (L' U L)"],
		BR: ["(R' U' R U) (R' U2' R) U (R' U' R)", "(R' U R U) (R' U' R U2') (R' U R)"],
		BL: ["(L U' L' U) (L U2' L') U (L U' L')"]
	}),
	f2l(40, 'Edge and corner in place', {
		FR: ["(F' U F) U2 (R U R' U) (R U' R')", "(R U' R') F (R U R' U') F' (R U' R')"],
		FL: ["(L' U L) F R U2' R' F'"],
		BR: ["(R' U R) U2' y (R U R' U) (R U' R')"],
		BL: ["y (R' U R) U2' y (R U R' U R U' R')"]
	}),
	f2l(41, 'Edge and corner in place', {
		FR: ["(R U R' U') (R U' R') U2 y' (R' U' R)"],
		FL: ["(L' U L U) (L' U L U') y (L U L')"],
		BR: ["(R' U R U) (R' U R U') y (R U R')"],
		BL: ["(L U' L') d' (U' R' U' R U') (R' U R)"]
	}),
	f2l(42, 'Edge in another slot, corner oriented', {
		FL: ["R' F R2 U' R' U2 F'"]
	}),
	f2l(43, 'Edge in another slot, corner oriented', {
		BR: ["(R' F R F') (R' U' R)"]
	}),
	f2l(44, 'Edge in another slot, corner oriented', {
		FL: ["F R' U R F'"],
		BR: ["R' F U' F' R"]
	}),
	f2l(45, 'Edge in another slot, corner not oriented', {
		FL: ["R' F U F' R"]
	}),
	f2l(46, 'Edge in another slot, corner not oriented', {
		BR: ["F R' U' R F'"]
	}),
	f2l(47, 'Edge in another slot, corner not oriented', {
		BR: ["U R' U' R2 U R2' U' R"]
	}),
	f2l(48, 'Edge in another slot, corner not oriented', {
		FR: ["U' R U R2' U' R2 U R'"]
	}),
	f2l(49, 'Edge in another slot, corner not oriented', {
		FR: ["R' u' R' u R"]
	}),
	f2l(50, 'Corner solved, edge in another slot', {
		FR: ["R2 U' R2' U R2"]
	}),
	f2l(51, 'Corner solved, edge in another slot', {
		BR: ["R2 U R2 U' R2'"]
	}),
];
