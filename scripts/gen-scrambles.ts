/**
 * Builds the case scramble pools in src/lib/cube/pools/ (see src/lib/cube/pools.ts).
 *
 *   pnpm scrambles             every pool, from scratch (over an hour on 12 cores)
 *   pnpm scrambles --missing   only cases and slots the pools don't have yet
 *
 * PLL, and OLL over a solved last layer, have at most 16 states a case (an AUF before and
 * after), so their pools hold every one. OLL over a random PLL and F2L over a random last
 * layer have far too many, so they hold SAMPLES random states a case (and slot). Each
 * state gets a short scramble from a long two-phase search, spread over worker threads.
 *
 * Options: --budget <ms> search time a state (default 3000), --samples <n> (default 64).
 */
import { availableParallelism } from 'node:os';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { applyAlg, invertAlg, recolor, SOLVED, AUFS, type State } from '../src/lib/cube/cube';
import { F2L, OLL, PLL, algsFor, slotsOf } from '../src/lib/cube/algs';
import { initSolver, scrambleFor } from '../src/lib/cube/scramble';
import type { PoolName } from '../src/lib/cube/pools';

const arg = (name: string) => {
	const i = process.argv.indexOf(name);
	return i < 0 ? undefined : process.argv[i + 1];
};
const BUDGET_MS = Number(arg('--budget') ?? 3000);
const SAMPLES = Number(arg('--samples') ?? 64);
const MISSING = process.argv.includes('--missing');
const DIR = new URL('../src/lib/cube/pools/', import.meta.url);

interface Job {
	pool: PoolName;
	/** case id, plus ":slot" for F2L */
	key: string;
	state: State;
}

const pick = <T>(xs: T[]) => xs[Math.floor(Math.random() * xs.length)];
/** Apply the inverse of an alg and recolor (algs may contain rotations). */
const undo = (s: State, alg: string) => recolor(applyAlg(s, invertAlg(alg)));

/** Every state of a last-layer case: an AUF, the case, another AUF. */
function allStates(alg: string): State[] {
	const out = new Set<State>();
	for (const pre of AUFS) for (const post of AUFS) out.add(undo(undo(undo(SOLVED, pre), alg), post));
	return [...out];
}

/** `n` different states from `make`, or all of them if it can't come up with that many. */
function sample(make: () => State, n: number): State[] {
	const out = new Set<State>();
	for (let tries = 0; out.size < n && tries < n * 20; tries++) out.add(make());
	return [...out];
}

/** A random last layer (any OLL and PLL, each possibly skipped) over a solved F2L. */
function randomLastLayer(): State {
	let s = undo(SOLVED, pick(AUFS));
	const p = pick([null, ...PLL]);
	if (p) s = undo(undo(s, p.algs[0]), pick(AUFS));
	const o = pick([null, ...OLL]);
	if (o) s = undo(undo(s, o.algs[0]), pick(AUFS));
	return s;
}

/** States to solve, by pool and key. */
function wanted(): Record<PoolName, Map<string, State[]>> {
	const pll = new Map(PLL.map((c) => [c.id, allStates(c.algs[0])]));
	const oll = new Map(OLL.map((c) => [c.id, allStates(c.algs[0])]));
	const ollPll = new Map(
		OLL.map((c) => [
			c.id,
			sample(() => {
				let s = undo(SOLVED, pick(AUFS));
				const p = pick([null, ...PLL]);
				if (p) s = undo(undo(s, p.algs[0]), pick(AUFS));
				return undo(undo(s, c.algs[0]), pick(AUFS));
			}, SAMPLES)
		])
	);
	const f2l = new Map(
		F2L.flatMap((c) =>
			slotsOf(c).map((slot) => [`${c.id}:${slot}`, sample(() => undo(undo(randomLastLayer(), algsFor(c, slot)[0]), pick(AUFS)), SAMPLES)] as const)
		)
	);
	return { pll, oll, 'oll-pll': ollPll, f2l };
}

type Pool = Record<string, string[] | Record<string, string[]>>;

const file = (pool: PoolName) => new URL(`${pool}.json`, DIR);

function read(pool: PoolName): Map<string, string[]> {
	const out = new Map<string, string[]>();
	if (!existsSync(file(pool))) return out;
	const json = JSON.parse(readFileSync(file(pool), 'utf8')) as Pool;
	for (const [id, v] of Object.entries(json)) {
		if (Array.isArray(v)) out.set(id, v);
		else for (const [slot, list] of Object.entries(v)) out.set(`${id}:${slot}`, list);
	}
	return out;
}

/** One case (F2L: one case and slot) a line, in the order of the case lists, for readable diffs. */
function write(pool: PoolName, lists: Map<string, string[]>, keys: string[]) {
	const lines: string[] = [];
	if (pool === 'f2l') {
		const ids = [...new Set(keys.map((k) => k.split(':')[0]))];
		for (const id of ids) {
			const slots = keys.filter((k) => k.startsWith(id + ':')).map((k) => `\t\t${JSON.stringify(k.split(':')[1])}: ${JSON.stringify(lists.get(k))}`);
			lines.push(`\t${JSON.stringify(id)}: {\n${slots.join(',\n')}\n\t}`);
		}
	} else for (const k of keys) lines.push(`\t${JSON.stringify(k)}: ${JSON.stringify(lists.get(k))}`);
	writeFileSync(file(pool), `{\n${lines.join(',\n')}\n}\n`);
}

async function main() {
	mkdirSync(DIR, { recursive: true });
	const want = wanted();
	const pools = Object.keys(want) as PoolName[];
	const have = Object.fromEntries(pools.map((p) => [p, MISSING ? read(p) : new Map<string, string[]>()])) as Record<PoolName, Map<string, string[]>>;

	const jobs: Job[] = [];
	for (const pool of pools) for (const [key, states] of want[pool]) if (!have[pool].get(key)?.length) for (const state of states) jobs.push({ pool, key, state });
	console.log(`${jobs.length} states to solve, ${BUDGET_MS} ms each`);

	const results: string[] = new Array(jobs.length);
	const n = Math.min(Math.max(1, availableParallelism() - 1), jobs.length);
	const started = Date.now();
	let next = 0;
	let done = 0;
	await Promise.all(
		Array.from({ length: n }, () => {
			const w = new Worker(new URL(import.meta.url), { workerData: { budget: BUDGET_MS } });
			return new Promise<void>((resolve, reject) => {
				const give = () => {
					if (next >= jobs.length) return void w.terminate().then(() => resolve());
					const i = next++;
					w.postMessage({ ...jobs[i], i });
				};
				w.on('message', ({ i, scramble }: { i: number; scramble: string }) => {
					if (applyAlg(SOLVED, scramble) !== jobs[i].state) return reject(new Error(`scramble ${scramble} misses its state (${jobs[i].key})`));
					results[i] = scramble;
					if (++done % 200 === 0 || done === jobs.length) {
						const eta = Math.round(((Date.now() - started) / done) * (jobs.length - done) / 1000);
						console.log(`${done}/${jobs.length}, about ${Math.floor(eta / 60)}m ${eta % 60}s left`);
					}
					give();
				});
				w.on('error', reject);
				give();
			});
		})
	);

	// every job's key was empty or absent in `have`, so these lists start fresh
	for (const pool of pools) for (const [key] of want[pool]) if (!have[pool].get(key)?.length) have[pool].set(key, []);
	jobs.forEach((j, i) => have[j.pool].get(j.key)!.push(results[i]));
	for (const pool of pools) {
		const keys = [...want[pool].keys()]; // drops cases that are gone
		write(pool, have[pool], keys);
		const n = keys.reduce((a, k) => a + have[pool].get(k)!.length, 0);
		const moves = keys.reduce((a, k) => a + have[pool].get(k)!.reduce((b, s) => b + s.split(' ').length, 0), 0);
		console.log(`${pool}: ${keys.length} cases, ${n} scrambles, ${(moves / n).toFixed(1)} moves on average`);
	}
}

if (!isMainThread) {
	initSolver();
	const { budget } = workerData as { budget: number };
	parentPort!.on('message', (job: Job & { i: number }) => {
		parentPort!.postMessage({ i: job.i, scramble: scrambleFor(job.state, budget) });
	});
} else {
	await main();
}
