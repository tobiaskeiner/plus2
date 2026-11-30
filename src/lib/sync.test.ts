import { describe, expect, it, vi } from 'vitest';
import { ApiError } from './api';
import { persist, retry, sync, dismissRefused } from './sync.svelte';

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
