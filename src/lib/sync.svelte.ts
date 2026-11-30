import { ApiError } from './api';

/**
 * Server calls that must not get lost. `persist` runs one; when the server can't be
 * reached (or answers 5xx) it waits in a queue, a notice says so, and it is tried again
 * on "Try again", when the browser comes back online or the tab is shown again.
 * The returned promise resolves once the call went through, so code after it runs late
 * instead of never. A call the server refuses (4xx) is not retried: the notice names it
 * and its promise never settles, so nothing builds on it.
 */

export type What = 'solve' | 'note' | 'result' | 'cross' | 'session' | 'settings' | 'progress' | 'scramble';
const NOUN: Record<What, [string, string]> = {
	solve: ['a solve', 'solves'],
	note: ['a note', 'notes'],
	result: ['a training result', 'training results'],
	cross: ['a cross attempt', 'cross attempts'],
	session: ['a session change', 'session changes'],
	settings: ['your settings', 'your settings'],
	progress: ['a progress reset', 'progress resets'],
	scramble: ['the next scramble', 'the next scramble']
};

interface Waiting {
	what: What;
	key?: string;
	run: () => void;
}
let queue: Waiting[] = [];

export const sync = $state({
	/** what is waiting, in the words of the notice; empty when nothing is */
	waiting: '',
	/** a call the server refused, in the words of the notice */
	refused: '',
	retrying: false
});

function describe() {
	const counts = new Map<What, number>();
	for (const w of queue) counts.set(w.what, (counts.get(w.what) ?? 0) + 1);
	const parts = [...counts].map(([w, n]) => (n === 1 ? NOUN[w][0] : NOUN[w][1] === NOUN[w][0] ? NOUN[w][0] : `${n} ${NOUN[w][1]}`));
	sync.waiting = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}` : (parts[0] ?? '');
}

const retryable = (e: unknown) => !(e instanceof ApiError) || e.status >= 500;

/** Run `fn` until it goes through. `key`: a newer call with the same key replaces a waiting one. */
export function persist<T>(what: What, fn: () => Promise<T>, key?: string): Promise<T> {
	return new Promise<T>((resolve) => {
		const run = () => {
			fn().then(resolve, (e) => {
				console.error(`[plus2] ${what}:`, e);
				if (!retryable(e)) {
					sync.refused = `The server refused ${NOUN[what][0]}, so it was not saved.`;
					return;
				}
				if (key) queue = queue.filter((w) => w.key !== key);
				queue.push({ what, key, run });
				describe();
			});
		};
		if (key) queue = queue.filter((w) => w.key !== key);
		describe();
		run();
	});
}

/** Try every waiting call again, oldest first. */
export function retry() {
	if (!queue.length) return;
	const now = queue;
	queue = [];
	describe();
	sync.retrying = true;
	for (const w of now) w.run();
	// the notice comes back by itself for whatever fails again
	setTimeout(() => (sync.retrying = false), 600);
}

export function dismissRefused() {
	sync.refused = '';
}

if (typeof window !== 'undefined') {
	window.addEventListener('online', retry);
	document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && retry());
}
