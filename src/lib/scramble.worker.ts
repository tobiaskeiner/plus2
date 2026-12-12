/// <reference lib="webworker" />
/**
 * Makes 3x3 scrambles in the browser when the server can't (see src/lib/local-scramble.ts):
 * the same code the server runs, off the main thread because building the solver's
 * tables takes a second or more.
 */
import { initSolver, randomScramble } from './cube/scramble';
import { subsetScramble } from './cube/subsets';
import type { LocalRequest, LocalResponse } from './local-scramble';

self.onmessage = (e: MessageEvent<LocalRequest>) => {
	const { id, type } = e.data;
	let res: LocalResponse;
	try {
		if (type === 'warm') {
			initSolver();
			return;
		}
		res = { id, result: type === '333' ? randomScramble() : subsetScramble(type) };
	} catch (err) {
		res = { id, error: err instanceof Error ? err.message : String(err) };
	}
	postMessage(res);
};
