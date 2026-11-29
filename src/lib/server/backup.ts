import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { db, dataDir, getSettings } from './db.ts';
import { DEFAULT_SETTINGS, type Settings } from '#lib/settings.ts';
import { BACKUP_VERSION, type Backup, type BackupSolve, type ImportCounts } from '#lib/backup.ts';

export type ImportMode = 'merge' | 'replace';

/** Everything in the database as one backup object. */
export function exportBackup(): Backup {
	const all = <T>(sql: string) => db.prepare(sql).all() as unknown as T[];
	return {
		app: 'plus2',
		version: BACKUP_VERSION,
		exported_at: Date.now(),
		settings: getSettings() as unknown as Record<string, unknown>,
		sessions: all(`SELECT id, name, created_at FROM sessions ORDER BY id`),
		solves: all<BackupSolve & { analysis: string | null }>(
			`SELECT session_id, time_ms, penalty, scramble, comment, created_at, analysis FROM solves ORDER BY id`
		).map(({ analysis, ...s }) => {
			try {
				return analysis ? { ...s, analysis: JSON.parse(analysis) } : s;
			} catch {
				return s;
			}
		}),
		cards: all(`SELECT set_name, case_id, ease, interval_min, due, reps, lapses, seen FROM cards ORDER BY set_name, case_id`),
		attempts: all(`SELECT id, set_name, case_id, mode, time_ms, grade, prev_card, created_at FROM attempts ORDER BY id`),
		cross_attempts: all(`SELECT face, scramble, optimal, time_ms, created_at FROM cross_attempts ORDER BY id`)
	};
}

/** Writes the current data to DATA_DIR/backups and returns the file name. */
export function snapshot(reason: string): string {
	const folder = join(dataDir, 'backups');
	mkdirSync(folder, { recursive: true });
	const name = `plus2-${reason}-${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
	writeFileSync(join(folder, name), JSON.stringify(exportBackup()));
	return name;
}

function cleanSettings(raw: Record<string, unknown> | null, sessionIds: Set<number>): Settings {
	const next: Record<string, unknown> = { ...DEFAULT_SETTINGS };
	if (raw) for (const k of Object.keys(DEFAULT_SETTINGS)) if (k in raw) next[k] = raw[k];
	const s = next as unknown as Settings;
	if (s.activeSession !== null && !sessionIds.has(s.activeSession)) s.activeSession = null;
	return s;
}

function tx<T>(fn: () => T): T {
	db.exec('BEGIN');
	try {
		const r = fn();
		db.exec('COMMIT');
		return r;
	} catch (e) {
		db.exec('ROLLBACK');
		throw e;
	}
}

/**
 * merge: adds sessions (into a session of the same name when one exists), solves and
 * training history, skipping rows that are already there; keeps settings and existing cards.
 * replace: wipes everything and restores the backup as it was, settings included.
 */
export function importBackup(b: Backup, mode: ImportMode): ImportCounts {
	return tx(() => (mode === 'replace' ? replace(b) : merge(b)));
}

function replace(b: Backup): ImportCounts {
	db.exec(`DELETE FROM solves; DELETE FROM sessions; DELETE FROM cards; DELETE FROM attempts; DELETE FROM cross_attempts; DELETE FROM settings;`);
	const ses = db.prepare(`INSERT INTO sessions (id, name, created_at) VALUES (?, ?, ?)`);
	for (const s of b.sessions) ses.run(s.id, s.name, s.created_at);
	const sol = db.prepare(`INSERT INTO solves (session_id, time_ms, penalty, scramble, comment, created_at, analysis) VALUES (?, ?, ?, ?, ?, ?, ?)`);
	for (const s of b.solves) sol.run(s.session_id, s.time_ms, s.penalty, s.scramble, s.comment, s.created_at, s.analysis ? JSON.stringify(s.analysis) : null);
	insertCards(b, false);
	const att = db.prepare(
		`INSERT INTO attempts (id, set_name, case_id, mode, time_ms, grade, prev_card, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
	);
	for (const a of b.attempts) att.run(a.id ?? null, a.set_name, a.case_id, a.mode, a.time_ms, a.grade, a.prev_card, a.created_at);
	const cro = db.prepare(`INSERT INTO cross_attempts (face, scramble, optimal, time_ms, created_at) VALUES (?, ?, ?, ?, ?)`);
	for (const a of b.cross_attempts) cro.run(a.face, a.scramble, a.optimal, a.time_ms, a.created_at);

	const settings = cleanSettings(b.settings, new Set(b.sessions.map((s) => s.id)));
	db.prepare(`INSERT INTO settings (key, value) VALUES ('app', ?)`).run(JSON.stringify(settings));
	return {
		sessions: b.sessions.length,
		solves: b.solves.length,
		attempts: b.attempts.length,
		cross_attempts: b.cross_attempts.length,
		cards: b.cards.length
	};
}

function merge(b: Backup): ImportCounts {
	const counts: ImportCounts = { sessions: 0, solves: 0, attempts: 0, cross_attempts: 0, cards: 0 };

	const byName = new Map<string, number>();
	for (const r of db.prepare(`SELECT id, name FROM sessions ORDER BY id`).all() as { id: number; name: string }[])
		if (!byName.has(r.name)) byName.set(r.name, r.id);
	const newSession = db.prepare(`INSERT INTO sessions (name, created_at) VALUES (?, ?)`);
	const idMap = new Map<number, number>();
	for (const s of b.sessions) {
		let id = byName.get(s.name);
		if (id === undefined) {
			id = Number(newSession.run(s.name, s.created_at).lastInsertRowid);
			byName.set(s.name, id);
			counts.sessions++;
		}
		idMap.set(s.id, id);
	}

	const solveExists = db.prepare(`SELECT 1 FROM solves WHERE session_id = ? AND created_at = ? AND time_ms = ?`);
	const sol = db.prepare(`INSERT INTO solves (session_id, time_ms, penalty, scramble, comment, created_at, analysis) VALUES (?, ?, ?, ?, ?, ?, ?)`);
	for (const s of b.solves) {
		const sid = idMap.get(s.session_id)!;
		if (solveExists.get(sid, s.created_at, s.time_ms)) continue;
		sol.run(sid, s.time_ms, s.penalty, s.scramble, s.comment, s.created_at, s.analysis ? JSON.stringify(s.analysis) : null);
		counts.solves++;
	}

	const attExists = db.prepare(`SELECT 1 FROM attempts WHERE set_name = ? AND case_id = ? AND mode = ? AND created_at = ?`);
	const att = db.prepare(
		`INSERT INTO attempts (set_name, case_id, mode, time_ms, grade, prev_card, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)`
	);
	for (const a of b.attempts) {
		if (attExists.get(a.set_name, a.case_id, a.mode, a.created_at)) continue;
		// prev_card only undoes the newest attempt of a case; a merged one is never that, so drop it
		att.run(a.set_name, a.case_id, a.mode, a.time_ms, a.grade, null, a.created_at);
		counts.attempts++;
	}

	const croExists = db.prepare(`SELECT 1 FROM cross_attempts WHERE created_at = ? AND scramble = ?`);
	const cro = db.prepare(`INSERT INTO cross_attempts (face, scramble, optimal, time_ms, created_at) VALUES (?, ?, ?, ?, ?)`);
	for (const a of b.cross_attempts) {
		if (croExists.get(a.created_at, a.scramble)) continue;
		cro.run(a.face, a.scramble, a.optimal, a.time_ms, a.created_at);
		counts.cross_attempts++;
	}

	counts.cards = insertCards(b, true);
	return counts;
}

function insertCards(b: Backup, keepExisting: boolean): number {
	const ins = db.prepare(
		`INSERT INTO cards (set_name, case_id, ease, interval_min, due, reps, lapses, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)` +
			(keepExisting ? ` ON CONFLICT(set_name, case_id) DO NOTHING` : '')
	);
	let n = 0;
	for (const c of b.cards) n += Number(ins.run(c.set_name, c.case_id, c.ease, c.interval_min, c.due, c.reps, c.lapses, c.seen).changes);
	return n;
}
