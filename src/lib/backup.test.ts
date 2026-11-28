import { describe, it, expect } from 'vitest';
import { parseImport, countBackup, ImportError } from './backup';

const plus2 = {
	app: 'plus2',
	version: 1,
	exported_at: 1,
	settings: { inspection: true },
	sessions: [{ id: 3, name: 'Main', created_at: 100 }],
	solves: [{ session_id: 3, time_ms: 9876, penalty: '+2', scramble: "R U R'", comment: 'pb', created_at: 200 }],
	cards: [{ set_name: 'oll', case_id: '21', ease: 2.5, interval_min: 10, due: 5, reps: 1, lapses: 0, seen: 1 }],
	attempts: [{ id: 7, set_name: 'pll', case_id: 'T', mode: 'learn', time_ms: 2100, grade: 3, prev_card: null, created_at: 300 }],
	cross_attempts: [{ face: 'U', scramble: 'F2', optimal: 4, time_ms: null, created_at: 400 }]
};

describe('plus2 backups', () => {
	it('round-trips a valid backup', () => {
		const r = parseImport(plus2);
		expect(r.source).toBe('plus2');
		expect(r.backup.solves[0]).toEqual(plus2.solves[0]);
		expect(countBackup(r.backup)).toEqual({ sessions: 1, solves: 1, attempts: 1, cross_attempts: 1, cards: 1 });
	});
	it('rejects a solve pointing at a missing session', () => {
		expect(() => parseImport({ ...plus2, solves: [{ ...plus2.solves[0], session_id: 99 }] })).toThrow(ImportError);
	});
	it('rejects an unknown penalty and a newer format', () => {
		expect(() => parseImport({ ...plus2, solves: [{ ...plus2.solves[0], penalty: 'x' }] })).toThrow(ImportError);
		expect(() => parseImport({ ...plus2, version: 99 })).toThrow(/newer/);
	});
	it('rejects files that are neither format', () => {
		expect(() => parseImport([1, 2])).toThrow(ImportError);
		expect(() => parseImport({ foo: 1 })).toThrow(ImportError);
	});
});

describe('csTimer exports', () => {
	const cs = {
		session1: [
			[[0, 11234], "R U R' U'", '', 1700000000],
			[[2000, 9000], 'F2 B2', 'oops', 1700000060],
			[[-1, 15000], 'L', '', 1700000120]
		],
		session2: [],
		session3: [[[0, 8000, 3000, 5000], 'D', '', 1700001000]],
		properties: { sessionData: JSON.stringify({ 1: { name: 'Main 3x3' }, 3: { name: 2 } }) }
	};
	it('maps penalties, times and dates', () => {
		const r = parseImport(cs);
		expect(r.source).toBe('cstimer');
		expect(r.backup.sessions.map((s) => s.name)).toEqual(['Main 3x3', '2']);
		expect(r.backup.solves.map((s) => s.penalty)).toEqual(['none', '+2', 'dnf', 'none']);
		expect(r.backup.solves[1]).toMatchObject({ time_ms: 9000, comment: 'oops', created_at: 1700000060000, session_id: 1 });
		expect(r.backup.solves[3]).toMatchObject({ time_ms: 8000, session_id: 2 });
		expect(r.backup.sessions[0].created_at).toBe(1700000000000);
	});
	it('falls back to numbered names without session data', () => {
		const r = parseImport({ session4: [[[0, 1000], '', '', 1]] });
		expect(r.backup.sessions[0].name).toBe('csTimer 4');
	});
	it('rejects an export with no solves', () => {
		expect(() => parseImport({ session1: [] })).toThrow(/no solves/);
	});
});
