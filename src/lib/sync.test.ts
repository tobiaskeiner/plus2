import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { persist, retry, sync, dismissRefused, send, sent, amendWaiting, dropWaiting, waitingWrites } from './sync.svelte';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('persist', () => {
	it('resolves at once when the call goes through', async () => {
		await expect(persist('solve', async () => 7)).resolves.toBe(7);
		expect(sync.waiting).toBe('');
	});

	it('queues a call the server could not take and resolves after a retry', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		let up = false;
		const fn = vi.fn(async () => {
			if (!up) throw new TypeError('Failed to fetch');
			return 'saved';
		});
		const p = persist('solve', fn);
		await tick();
		expect(sync.waiting).toBe('a solve');
		up = true;
		retry();
		await expect(p).resolves.toBe('saved');
		expect(fn).toHaveBeenCalledTimes(2);
		expect(sync.waiting).toBe('');
	});

	it('counts what waits', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		let up = false;
		const fn = async () => {
			if (!up) throw new ApiError('down', 502);
		};
		const all = [persist('solve', fn), persist('solve', fn), persist('note', fn)];
		await tick();
		expect(sync.waiting).toBe('2 solves and a note');
		up = true;
		retry();
		await Promise.all(all);
		expect(sync.waiting).toBe('');
	});

	it('keeps only the newest call of a key', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		let up = false;
		const sent: number[] = [];
		const save = (v: number) => async () => {
			if (!up) throw new TypeError('offline');
			sent.push(v);
		};
		persist('settings', save(1), 'settings');
		await tick();
		const p = persist('settings', save(2), 'settings');
		await tick();
		expect(sync.waiting).toBe('your settings');
		up = true;
		retry();
		await p;
		expect(sent).toEqual([2]);
	});

	it('does not retry a call the server refused', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {});
		const fn = vi.fn(async () => {
			throw new ApiError('conflict', 409);
		});
		persist('result', fn);
		await tick();
		expect(sync.waiting).toBe('');
		expect(sync.refused).toMatch(/refused a training result/);
		retry();
		await tick();
		expect(fn).toHaveBeenCalledTimes(1);
		dismissRefused();
		expect(sync.refused).toBe('');
	});
});

describe('send', () => {
	const stored = new Map<string, string>();
	const fakeStorage = {
		getItem: (k: string) => stored.get(k) ?? null,
		setItem: (k: string, v: string) => void stored.set(k, v),
		removeItem: (k: string) => void stored.delete(k)
	};
	const outbox = () => JSON.parse(stored.get('plus2.outbox') ?? '[]') as { id: string; body?: Record<string, unknown> }[];

	/** A fake server: `up` decides whether it answers; every request lands in `calls`. */
	function server(answer: (method: string, url: string) => { status: number; body?: unknown } = () => ({ status: 200, body: { ok: true } })) {
		const s = { up: true, calls: [] as { method: string; url: string; body: unknown }[] };
		vi.stubGlobal('fetch', async (url: string, init: RequestInit) => {
			s.calls.push({ method: init.method!, url, body: init.body ? JSON.parse(init.body as string) : undefined });
			if (!s.up) throw new TypeError('Failed to fetch');
			const a = answer(init.method!, url);
			return new Response(JSON.stringify(a.body ?? {}), { status: a.status });
		});
		return s;
	}

	beforeEach(() => {
		stored.clear();
		vi.stubGlobal('localStorage', fakeStorage);
		vi.spyOn(console, 'error').mockImplementation(() => {});
	});
	afterEach(() => {
		vi.unstubAllGlobals();
		retry(); // empty the queue for the next test
	});

	it('keeps a write in the browser until the server has it', async () => {
		const srv = server();
		srv.up = false;
		const p = send('solve', 'POST', '/api/x', { a: 1 }, { id: 'w1' });
		await tick();
		expect(outbox().map((o) => o.id)).toEqual(['w1']);
		expect(waitingWrites()).toHaveLength(1);
		srv.up = true;
		retry();
		await expect(p).resolves.toEqual({ ok: true });
		expect(stored.has('plus2.outbox')).toBe(false);
	});

	it('sends a waiting write as amended', async () => {
		const srv = server();
		srv.up = false;
		const p = send('solve', 'POST', '/api/x', { penalty: 'none', time: 5 }, { id: 'w2' });
		await tick();
		expect(amendWaiting('w2', { penalty: '+2' })).toBe(true);
		srv.up = true;
		retry();
		await p;
		expect(srv.calls.at(-1)!.body).toEqual({ penalty: '+2', time: 5 });
		expect(amendWaiting('w2', { penalty: 'dnf' })).toBe(false);
	});

	it('does not send a write taken back', async () => {
		const srv = server();
		srv.up = false;
		send('solve', 'POST', '/api/x', {}, { id: 'w3' });
		await tick();
		expect(dropWaiting('w3')).toBe(true);
		srv.up = true;
		retry();
		await tick();
		expect(srv.calls).toHaveLength(1);
		expect(sync.waiting).toBe('');
	});

	it('keeps one write per key, the newest', async () => {
		const srv = server();
		srv.up = false;
		send('settings', 'PUT', '/api/settings', { v: 1 }, { key: 'settings' });
		await tick();
		const p = send('settings', 'PUT', '/api/settings', { v: 2 }, { key: 'settings' });
		await tick();
		expect(outbox().map((o) => o.body)).toEqual([{ v: 2 }]);
		srv.up = true;
		retry();
		await p;
		expect(srv.calls.filter((c) => c.body && (c.body as { v: number }).v === 1)).toHaveLength(1); // only the first, failed try
		expect(srv.calls.at(-1)!.body).toEqual({ v: 2 });
	});

	it('forgets a refused write and treats deleting what is gone as done', async () => {
		server((m) => ({ status: m === 'DELETE' ? 404 : 400 }));
		send('solve', 'POST', '/api/x', {});
		await tick();
		await tick();
		expect(sync.refused).toMatch(/refused a solve/);
		expect(stored.has('plus2.outbox')).toBe(false);
		dismissRefused();
		await expect(send('solve', 'DELETE', '/api/solves/9')).resolves.toBeUndefined();
		expect(sync.refused).toBe('');
	});

	it('gives the answer to whoever asks for it by id', async () => {
		server(() => ({ status: 200, body: { id: 42 } }));
		send('solve', 'POST', '/api/x', {}, { id: 'w4' });
		await expect(sent('w4')).resolves.toEqual({ id: 42 });
	});
});
