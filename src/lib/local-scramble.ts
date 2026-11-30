import type { AlgSet } from './cube/algs';
import type { CaseScrambleOptions } from './cube/scramble';
import type { ScrambleResult } from './api';

/**
 * Scrambles made in this browser, for when the server can't be reached: the same
 * random-state generator the server uses, run in a worker (src/lib/scramble.worker.ts).
 * The worker starts on the first call and stays for the page's lifetime.
 */

export interface LocalRequest {
	id: number;
	type: '333' | AlgSet | 'warm';
	caseId?: string;
	opts?: CaseScrambleOptions;
}
export type LocalResponse = { id: number; result: ScrambleResult } | { id: number; error: string };

let worker: Worker | null = null;
let seq = 0;
const waiting = new Map<number, { resolve: (r: ScrambleResult) => void; reject: (e: Error) => void }>();

function get(): Worker {
	if (worker) return worker;
	worker = new Worker(new URL('./scramble.worker.ts', import.meta.url), { type: 'module' });
	worker.onmessage = (e: MessageEvent<LocalResponse>) => {
		const w = waiting.get(e.data.id);
		if (!w) return;
		waiting.delete(e.data.id);
		if ('error' in e.data) w.reject(new Error(e.data.error));
		else w.resolve(e.data.result);
	};
	worker.onerror = (e) => {
		for (const w of waiting.values()) w.reject(new Error(e.message || 'scramble worker failed'));
		waiting.clear();
		worker = null;
	};
	return worker;
}

/** Start building the solver's tables, so the first local scramble comes sooner. */
export function warmLocalScrambles() {
	if (typeof Worker === 'undefined' || worker) return;
	get().postMessage({ id: 0, type: 'warm' } satisfies LocalRequest);
}

export function localScramble(type: '333' | AlgSet, caseId?: string, opts?: CaseScrambleOptions): Promise<ScrambleResult> {
	if (typeof Worker === 'undefined') return Promise.reject(new Error('no workers here'));
	const id = ++seq;
	return new Promise((resolve, reject) => {
		waiting.set(id, { resolve, reject });
		get().postMessage({ id, type, caseId, opts } satisfies LocalRequest);
	});
}
