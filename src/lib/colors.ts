import type { Face } from './cube/cube';

/** Scramble orientation (WCA): white top, green front. */
export const SCRAMBLE_SCHEME: Record<Face, string> = {
	U: 'var(--c-white)',
	R: 'var(--c-red)',
	F: 'var(--c-green)',
	D: 'var(--c-yellow)',
	L: 'var(--c-orange)',
	B: 'var(--c-blue)'
};

/** Last-layer view: yellow top, green front (cube flipped with z2). */
export const LL_SCHEME: Record<Face, string> = {
	U: 'var(--c-yellow)',
	R: 'var(--c-orange)',
	F: 'var(--c-green)',
	D: 'var(--c-white)',
	L: 'var(--c-red)',
	B: 'var(--c-blue)'
};

export const COLOR_SWATCH: Record<string, string> = {
	white: 'var(--c-white)',
	yellow: 'var(--c-yellow)',
	green: 'var(--c-green)',
	blue: 'var(--c-blue)',
	red: 'var(--c-red)',
	orange: 'var(--c-orange)'
};
