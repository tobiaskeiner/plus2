import { ApiError, req } from './api';

/**
 * Server calls that must not get lost.
 *
 * `send` is for writes: the request is kept in this browser (localStorage) until the server
 * confirms it, so a reload, a closed tab or a dead phone battery doesn't lose it; it is sent
 * again the next time plus2 opens. Writes that create something carry the client's
 * `created_at`, so the server recognises a write it already has (see `clientTime`).
 *
 * `persist` is for calls that only make sense on this page (loading a session's solves,
 * creating a session): it waits in memory and is gone with the page.
 *
 * Either way, when the server can't be reached (or answers 5xx) the call waits, a notice
 * says so, and it is tried again on "Try again", when the browser comes back online or the
 * tab is shown again. The returned promise resolves once the call went through, so code
 * after it runs late instead of never. A call the server refuses (4xx) is not retried: the
 * notice names it and its promise never settles, so nothing builds on it.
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

function refuse(what: What) {
	sync.refused = `The server refused ${NOUN[what][0]}, so it was not saved.`;
}

function unqueue(key?: string) {
	if (key) queue = queue.filter((w) => w.key !== key);
}

/** Run `fn` until it goes through. `key`: a newer call with the same key replaces a waiting one. */
export function persist<T>(what: What, fn: () => Promise<T>, key?: string): Promise<T> {
	return new Promise<T>((resolve) => {
		const run = () => {
			fn().then(resolve, (e) => {
				console.error(`[plus2] ${what}:`, e);
				if (!retryable(e)) return refuse(what);
				unqueue(key);
				queue.push({ what, key, run });
				describe();
			});
		};
		unqueue(key);
		describe();
		run();
	});
}

// ---------- writes kept in the browser ----------

/** A write waiting for the server's answer, as stored. */
export interface Outgoing {
	id: string;
	what: What;
	method: 'POST' | 'PUT' | 'PATCH' | 'DELETE';
	url: string;
	body?: Record<string, unknown>;
	key?: string;
}

const STORE = 'plus2.outbox';
let storageFailed = false;
const hasStorage = () => typeof localStorage !== 'undefined' && !storageFailed;
/** Kept here too, for when the browser won't store them (private mode, storage full). */
const memory = new Map<string, Outgoing>();

function load(): Outgoing[] {
	if (!hasStorage()) return [...memory.values()];
	try {
		const v = JSON.parse(localStorage.getItem(STORE) ?? '[]');
		return Array.isArray(v) ? v.filter((o) => o && typeof o.id === 'string' && typeof o.url === 'string') : [];
	} catch {
		return [...memory.values()];
	}
}
function store(list: Outgoing[]) {
	memory.clear();
	for (const o of list) memory.set(o.id, o);
	if (!hasStorage()) return;
	try {
		if (list.length) localStorage.setItem(STORE, JSON.stringify(list));
		else localStorage.removeItem(STORE);
	} catch (e) {
		// full or blocked: it still waits in memory for as long as the page is open
		storageFailed = true;
		console.error('[plus2] could not keep a change in this browser:', e);
	}
}
const forget = (id: string) => store(load().filter((o) => o.id !== id));

/** Promises of the writes sent from this page (or picked up from the last one), by id. */
const promises = new Map<string, Promise<unknown>>();

let seq = 0;
const newId = () => `${Date.now().toString(36)}-${(seq++).toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function start<T>(o: Outgoing): Promise<T> {
	const p = new Promise<T>((resolve) => {
		const run = () => {
			// the stored copy is the latest: it may have been amended, or dropped
			const cur = load().find((x) => x.id === o.id);
			if (!cur) return;
			req<T>(cur.method, cur.url, cur.body).then(
				(r) => {
					forget(o.id);
					resolve(r);
				},
				(e) => {
					// deleting what is already gone is what we wanted
					if (cur.method === 'DELETE' && e instanceof ApiError && e.status === 404) {
						forget(o.id);
						return resolve(undefined as T);
					}
					console.error(`[plus2] ${o.what}:`, e);
					if (!retryable(e)) {
						forget(o.id);
						return refuse(o.what);
					}
					unqueue(o.key);
					queue.push({ what: o.what, key: o.key, run });
					describe();
				}
			);
		};
		unqueue(o.key);
		describe();
		run();
	});
	promises.set(o.id, p);
	return p;
}

/**
 * Send a write, keeping it in this browser until the server has it. `key`: a newer write
 * with the same key replaces a waiting one. `id`: to find it again with `amendWaiting`,
 * `dropWaiting` and `sent`.
 */
export function send<T>(
	what: What,
	method: Outgoing['method'],
	url: string,
	body?: Record<string, unknown>,
	opts: { id?: string; key?: string } = {}
): Promise<T> {
	const o: Outgoing = { id: opts.id ?? newId(), what, method, url, body, key: opts.key };
	store([...load().filter((x) => x.id !== o.id && !(o.key && x.key === o.key)), o]);
	return start<T>(o);
}

/** Writes not yet confirmed by the server, including those left over from an earlier visit. */
export const waitingWrites = (): Outgoing[] => load();

/**
 * Change the body of a write that hasn't gone through yet. False when it already has:
 * then the caller changes it on the server instead.
 */
export function amendWaiting(id: string, patch: Record<string, unknown>): boolean {
	const list = load();
	const o = list.find((x) => x.id === id);
	if (!o) return false;
	o.body = { ...o.body, ...patch };
	store(list);
	return true;
}

/** Take back a write that hasn't gone through yet. False when it already has. */
export function dropWaiting(id: string): boolean {
	const list = load();
	if (!list.some((x) => x.id === id)) return false;
	store(list.filter((x) => x.id !== id));
	return true;
}

/** The server's answer to a write sent from this page (or picked up from the last one). */
export const sent = <T>(id: string): Promise<T> | undefined => promises.get(id) as Promise<T> | undefined;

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
	// writes an earlier visit couldn't send
	for (const o of load()) start(o);
}
