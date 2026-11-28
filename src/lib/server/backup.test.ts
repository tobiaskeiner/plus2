import { describe, it, expect, beforeAll } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseImport } from '../backup';

type Mod = typeof import('./backup');
type Db = typeof import('./db');
let m: Mod;
let d: Db;

beforeAll(async () => {
	process.env.DATA_DIR = mkdtempSync(join(tmpdir(), 'plus2-test-'));
	d = await import('./db');
	m = await import('./backup');
});

describe('database import and export', () => {
	it('exports, replaces and merges without duplicates', () => {
		const main = d.listSessions()[0];
		d.addSolve({ session_id: main.id, time_ms: 12000, penalty: 'none', scramble: 'R', created_at: 1000 });
		d.addAttempt('oll', '21', 'learn', 2000, 3);
		d.saveSettings({ inspection: true, activeSession: main.id });

		const backup = parseImport(JSON.parse(JSON.stringify(m.exportBackup()))).backup;
		expect(backup.solves).toHaveLength(1);

		// merging the same data adds nothing
		expect(m.importBackup(backup, 'merge')).toEqual({ sessions: 0, solves: 0, attempts: 0, cross_attempts: 0, cards: 0 });

		// change things, then replace restores the snapshot
		d.addSolve({ session_id: main.id, time_ms: 5000, penalty: 'dnf', scramble: 'U', created_at: 2000 });
		d.createSession('Other');
		d.saveSettings({ inspection: false });
		m.importBackup(backup, 'replace');
		expect(d.listSessions().map((s) => s.name)).toEqual(['Main']);
		expect(d.listSolves(main.id)).toHaveLength(1);
		expect(d.getSettings()).toMatchObject({ inspection: true, activeSession: main.id });

		// a csTimer session with a new name is added alongside
		const cs = parseImport({ session1: [[[0, 9000], 'F', '', 5]], properties: { sessionData: '{"1":{"name":"cs"}}' } }).backup;
		expect(m.importBackup(cs, 'merge')).toMatchObject({ sessions: 1, solves: 1 });
		expect(d.listSessions().map((s) => s.name).sort()).toEqual(['Main', 'cs']);
	});

	it('rolls back a failed import', () => {
		const before = m.exportBackup();
		const bad = parseImport(JSON.parse(JSON.stringify(before))).backup;
		bad.sessions.push({ ...bad.sessions[0] }); // duplicate id makes the insert fail
		expect(() => m.importBackup(bad, 'replace')).toThrow();
		expect(m.exportBackup().solves).toEqual(before.solves);
	});
});
