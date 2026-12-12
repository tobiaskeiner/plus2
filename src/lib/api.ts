import type { Slot } from './cube/f2l';
import type { ScrambleType } from './cube/scramble-types';

/** The server answered with an error status (a network failure is a TypeError from fetch instead). */
export class ApiError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

export async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
	const res = await fetch(url, {
		method,
		// also on a bodiless DELETE: SvelteKit treats a write without a content type as a form
		// submission and refuses it (403) unless ORIGIN is set, e.g. on http://localhost
		headers: method !== 'GET' ? { 'content-type': 'application/json' } : undefined,
		body: body !== undefined ? JSON.stringify(body) : undefined
	});
	if (!res.ok) throw new ApiError(`${method} ${url} failed: ${res.status}`, res.status);
	return res.json();
}

export const api = {
	get: <T>(url: string) => req<T>('GET', url),
	post: <T>(url: string, body: unknown) => req<T>('POST', url, body),
	patch: <T>(url: string, body: unknown) => req<T>('PATCH', url, body),
	put: <T>(url: string, body: unknown) => req<T>('PUT', url, body),
	del: <T>(url: string) => req<T>('DELETE', url)
};

export interface ScrambleResult {
	scramble: string;
	state: string;
	/** F2L: the slot the case was set up in */
	slot?: Slot;
}
/** How long to wait for the server's scramble before making one here. */
const SCRAMBLE_WAIT_MS = 4000;

/**
 * A 3x3 scramble (random state, or a subset of the moves) from the server, or, when it can't be reached or doesn't answer
 * in time, one made in this browser (src/lib/local-scramble.ts), so you can keep solving
 * offline. Trainer case scrambles don't come from here: see src/lib/cube/pools.ts.
 */
export async function fetchScramble(type: ScrambleType = '333') {
	const url = type === '333' ? '/api/scramble' : `/api/scramble?type=${type}`;
	try {
		const res = await fetch(url, { signal: AbortSignal.timeout(SCRAMBLE_WAIT_MS) });
		if (res.ok) return (await res.json()) as ScrambleResult;
		if (res.status < 500) throw new ApiError(`GET ${url} failed: ${res.status}`, res.status);
	} catch (e) {
		if (e instanceof ApiError) throw e;
	}
	const { localScramble } = await import('./local-scramble');
	return localScramble(type);
}

// offline: get the browser's scramble maker ready before it's needed
if (typeof window !== 'undefined') {
	const warm = () => import('./local-scramble').then((m) => m.warmLocalScrambles());
	window.addEventListener('offline', warm);
	if (!navigator.onLine) warm();
}
