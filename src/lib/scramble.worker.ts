/// <reference lib="webworker" />
/**
 * Makes scrambles in the browser when the server can't (see src/lib/local-scramble.ts):
 * the same code the server runs, off the main thread because building the solver's
 * tables takes a second or more.
 */
import { caseScramble, initSolver, randomScramble } from './cube/scramble';
import type { LocalRequest, LocalResponse } from './local-scramble';

self.onmessage = (e: MessageEvent<LocalRequest>) => {
	const { id, type, caseId, opts } = e.data;
	let res: LocalResponse;
	try {
		if (type === 'warm') {
			initSolver();
			return;
		}
		const r = type === '333' ? randomScramble() : caseScramble(type, caseId ?? '', opts);
		res = { id, result: r };
	} catch (err) {
		res = { id, error: err instanceof Error ? err.message : String(err) };
	}
	postMessage(res);
};
