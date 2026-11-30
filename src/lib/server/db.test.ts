import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

let d: typeof import('./db');

beforeAll(async () => {
	process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'plus2-db-test-'));
	d = await import('./db');
});

describe('caseStats', () => {
	it('counts, best, mean, mean of the newest five timed and the newest twenty', () => {
		const times = [3000, null, 2000, 4000, null, 1000, 5000, 2500, 3500];
		for (const t of times) d.addAttempt('pll', 't', 'random', t, null);
		d.addAttempt('pll', 'aa', 'random', null, null);
		for (let i = 0; i < 25; i++) d.addAttempt('pll', 'h', 'random', 1000 + i, null);

		const all = d.caseStats('pll');
		const t = all.find((s) => s.case_id === 't')!;
		const timed = times.filter((x) => x !== null) as number[];
		expect(t.count).toBe(timed.length);
		expect(t.best).toBe(1000);
		expect(t.avg).toBeCloseTo(timed.reduce((a, b) => a + b, 0) / timed.length);
		expect(t.recent).toBeCloseTo((4000 + 1000 + 5000 + 2500 + 3500) / 5);
		expect(t.last).toEqual(times);

		const aa = all.find((s) => s.case_id === 'aa')!;
		expect(aa).toMatchObject({ count: 0, best: null, avg: null, recent: null, last: [null] });

		const h = d.caseStats('pll', 'h');
		expect(h).toHaveLength(1);
		expect(h[0].last).toHaveLength(20);
		expect(h[0].last[19]).toBe(1024);
		expect(h[0].last[0]).toBe(1005);
	});
});

describe('untimed attempts', () => {
	it('stay out of the stats and turn into a DNF when marked wrong', () => {
		d.addAttempt('oll', 'u', 'learn', 2000, 3);
		const id = d.addAttempt('oll', 'u', 'learn', null, 3, null, true);
		expect(d.getAttempt(id)!.untimed).toBe(1);
		expect(d.caseStats('oll', 'u')[0]).toMatchObject({ count: 1, last: [2000] });
		expect(d.listAttempts('oll').filter((a) => a.case_id === 'u').map((a) => a.untimed)).toEqual([0, 1]);

		d.updateAttempt(id, null, 1, false);
		expect(d.getAttempt(id)!.untimed).toBe(0);
		expect(d.caseStats('oll', 'u')[0].last).toEqual([2000, null]);
	});
	it('only a missing time can be untimed', () => {
		const id = d.addAttempt('oll', 'v', 'random', 1500, null, null, true);
		expect(d.getAttempt(id)!.untimed).toBe(0);
	});
});

describe('settings', () => {
	it('keeps only known keys of the right type', () => {
		const s = d.saveSettings({ holdMs: 'x', theme: 'neon', inspection: true, junk: 1, selected: { oll: ['21', 3] }, activeSession: 1.5 });
		expect(s.holdMs).toBe(300);
		expect(s.theme).toBe('system');
		expect(s.inspection).toBe(true);
		expect(s.selected).toEqual({ f2l: [], oll: ['21'], pll: [] });
		expect(s.activeSession).toBe(null);
		expect('junk' in d.getSettings()).toBe(false);
	});
	it('keeps valid F2L slots, never none', () => {
		expect(d.saveSettings({ f2lSlots: ['BL', 'XX', 'BL', 'FR'] }).f2lSlots).toEqual(['BL', 'FR']);
		expect(d.saveSettings({ f2lSlots: [] }).f2lSlots).toEqual(['BL', 'FR']);
		expect(d.saveSettings({ f2lSlots: 'FR' }).f2lSlots).toEqual(['BL', 'FR']);
	});
});
