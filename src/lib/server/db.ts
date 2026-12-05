import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { cleanSettings, DEFAULT_SETTINGS, type Settings } from '#lib/settings.ts';
import type { Card } from '#lib/srs.ts';
import { sessionBests, type Best, type Penalty, type RecordKey } from '#lib/stats.ts';
import { parseAnalysis, type SolveAnalysis } from '#lib/analysis.ts';

export const dataDir = process.env.DATA_DIR ?? './data';
mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(join(dataDir, 'plus2.db'));
db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS sessions (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	name TEXT NOT NULL,
	created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS solves (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	session_id INTEGER NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
	time_ms INTEGER NOT NULL,
	penalty TEXT NOT NULL DEFAULT 'none',
	scramble TEXT NOT NULL DEFAULT '',
	comment TEXT NOT NULL DEFAULT '',
	created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS solves_session ON solves(session_id, created_at);
CREATE TABLE IF NOT EXISTS settings (
	key TEXT PRIMARY KEY,
	value TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS cards (
	set_name TEXT NOT NULL,
	case_id TEXT NOT NULL,
	ease REAL NOT NULL,
	interval_min REAL NOT NULL,
	due INTEGER NOT NULL,
	reps INTEGER NOT NULL,
	lapses INTEGER NOT NULL,
	seen INTEGER NOT NULL,
	PRIMARY KEY (set_name, case_id)
);
CREATE TABLE IF NOT EXISTS attempts (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	set_name TEXT NOT NULL,
	case_id TEXT NOT NULL,
	mode TEXT NOT NULL,
	time_ms INTEGER,
	grade INTEGER,
	created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS attempts_case ON attempts(set_name, case_id);
CREATE TABLE IF NOT EXISTS cross_attempts (
	id INTEGER PRIMARY KEY AUTOINCREMENT,
	face TEXT NOT NULL,
	scramble TEXT NOT NULL,
	optimal INTEGER NOT NULL,
	time_ms INTEGER,
	created_at INTEGER NOT NULL
);
`);

// attempts.prev_card: the card before this attempt rescheduled it, so a grade can be amended
if (!(db.prepare(`PRAGMA table_info(attempts)`).all() as { name: string }[]).some((c) => c.name === 'prev_card'))
	db.exec(`ALTER TABLE attempts ADD COLUMN prev_card TEXT`);
// attempts.untimed: solved without the timer and graded by hand, so no time but not a DNF either
if (!(db.prepare(`PRAGMA table_info(attempts)`).all() as { name: string }[]).some((c) => c.name === 'untimed'))
	db.exec(`ALTER TABLE attempts ADD COLUMN untimed INTEGER NOT NULL DEFAULT 0`);

// solves.analysis: the camera's reading of the solve (JSON), when it was filmed
if (!(db.prepare(`PRAGMA table_info(solves)`).all() as { name: string }[]).some((c) => c.name === 'analysis'))
	db.exec(`ALTER TABLE solves ADD COLUMN analysis TEXT`);

// ---------- settings ----------
export function getSettings(): Settings {
	const row = db.prepare(`SELECT value FROM settings WHERE key = 'app'`).get() as { value: string } | undefined;
	let stored: Partial<Settings> = {};
	try {
		stored = row ? cleanSettings(JSON.parse(row.value)) : {};
	} catch {
		/* unreadable: the defaults */
	}
	return { ...DEFAULT_SETTINGS, ...stored, selected: { ...DEFAULT_SETTINGS.selected, ...(stored.selected ?? {}) } };
}
/** Merges the valid keys of `patch` into the stored settings; anything else is ignored. */
export function saveSettings(patch: unknown): Settings {
	const next = { ...getSettings(), ...cleanSettings(patch) };
	db.prepare(`INSERT INTO settings (key, value) VALUES ('app', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).run(
		JSON.stringify(next)
	);
	return next;
}

// ---------- sessions & solves ----------
export interface Session {
	id: number;
	name: string;
	created_at: number;
	count?: number;
}
export interface Solve {
	id: number;
	session_id: number;
	time_ms: number;
	penalty: Penalty;
	scramble: string;
	comment: string;
	created_at: number;
	analysis: SolveAnalysis | null;
}

type SolveRow = Omit<Solve, 'analysis'> & { analysis: string | null };
function fromRow(r: SolveRow): Solve {
	let analysis: SolveAnalysis | null = null;
	try {
		analysis = r.analysis ? parseAnalysis(JSON.parse(r.analysis)) : null;
	} catch {
		/* unreadable: as if not filmed */
	}
	return { ...r, analysis };
}

export function listSessions(): Session[] {
	const rows = db
		.prepare(
			`SELECT s.id, s.name, s.created_at, COUNT(v.id) AS count FROM sessions s
			 LEFT JOIN solves v ON v.session_id = s.id GROUP BY s.id ORDER BY s.created_at ASC`
		)
		.all() as unknown as Session[];
	if (!rows.length) {
		createSession('Main');
		return listSessions();
	}
	return rows;
}
export function createSession(name: string): Session {
	const now = Date.now();
	const r = db.prepare(`INSERT INTO sessions (name, created_at) VALUES (?, ?)`).run(name, now);
	return { id: Number(r.lastInsertRowid), name, created_at: now, count: 0 };
}
export function sessionExists(id: number): boolean {
	return !!db.prepare(`SELECT 1 FROM sessions WHERE id = ?`).get(id);
}
export function renameSession(id: number, name: string) {
	db.prepare(`UPDATE sessions SET name = ? WHERE id = ?`).run(name, id);
}
export function deleteSession(id: number) {
	db.prepare(`DELETE FROM sessions WHERE id = ?`).run(id);
}
export function listSolves(sessionId: number): Solve[] {
	return (
		db.prepare(`SELECT * FROM solves WHERE session_id = ? ORDER BY created_at ASC, id ASC`).all(sessionId) as unknown as SolveRow[]
	).map(fromRow);
}
export function addSolve(
	s: Omit<Solve, 'id' | 'created_at' | 'comment' | 'analysis'> & { created_at?: number; comment?: string; analysis?: SolveAnalysis | null }
): Solve {
	const created_at = s.created_at ?? Date.now();
	const analysis = s.analysis ?? null;
	const comment = s.comment ?? '';
	const time_ms = Math.round(s.time_ms);
	const r = db
		.prepare(`INSERT INTO solves (session_id, time_ms, penalty, scramble, comment, created_at, analysis) VALUES (?, ?, ?, ?, ?, ?, ?)`)
		.run(s.session_id, time_ms, s.penalty, s.scramble, comment, created_at, analysis ? JSON.stringify(analysis) : null);
	return { ...s, time_ms, id: Number(r.lastInsertRowid), comment, created_at, analysis };
}
/** The solve a client already sent: same session, time and moment it was done. */
export function findSolve(sessionId: number, createdAt: number, timeMs: number): Solve | null {
	const r = db
		.prepare(`SELECT * FROM solves WHERE session_id = ? AND created_at = ? AND time_ms = ?`)
		.get(sessionId, createdAt, Math.round(timeMs)) as unknown as SolveRow | undefined;
	return r ? fromRow(r) : null;
}
export function updateSolve(id: number, patch: { penalty?: Penalty; comment?: string; analysis?: SolveAnalysis }) {
	if (patch.analysis) db.prepare(`UPDATE solves SET analysis = ? WHERE id = ?`).run(JSON.stringify(patch.analysis), id);
	if (patch.penalty) db.prepare(`UPDATE solves SET penalty = ? WHERE id = ?`).run(patch.penalty, id);
	if (patch.comment !== undefined) db.prepare(`UPDATE solves SET comment = ? WHERE id = ?`).run(patch.comment, id);
}
export function deleteSolve(id: number) {
	db.prepare(`DELETE FROM solves WHERE id = ?`).run(id);
}

// ---------- training ----------
export function getCards(set: string): Card[] {
	return db
		.prepare(`SELECT case_id, ease, interval_min, due, reps, lapses, seen FROM cards WHERE set_name = ?`)
		.all(set) as unknown as Card[];
}
export function getCard(set: string, caseId: string): Card | undefined {
	return db
		.prepare(`SELECT case_id, ease, interval_min, due, reps, lapses, seen FROM cards WHERE set_name = ? AND case_id = ?`)
		.get(set, caseId) as unknown as Card | undefined;
}
export function saveCard(set: string, c: Card) {
	db.prepare(
		`INSERT INTO cards (set_name, case_id, ease, interval_min, due, reps, lapses, seen) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
		 ON CONFLICT(set_name, case_id) DO UPDATE SET ease = excluded.ease, interval_min = excluded.interval_min,
		 due = excluded.due, reps = excluded.reps, lapses = excluded.lapses, seen = excluded.seen`
	).run(set, c.case_id, c.ease, c.interval_min, Math.round(c.due), c.reps, c.lapses, c.seen);
}
export function resetCards(set: string) {
	db.prepare(`DELETE FROM cards WHERE set_name = ?`).run(set);
}

export interface CaseStat {
	case_id: string;
	count: number;
	best: number | null;
	avg: number | null;
	recent: number | null; // mean of last 5
	/** newest attempts, oldest first, null for a DNF (up to 20) */
	last: (number | null)[];
}
export interface Attempt {
	id: number;
	set_name: string;
	case_id: string;
	mode: string;
	time_ms: number | null;
	grade: number | null;
	prev_card: string | null;
	/** 1: solved without the timer, so `time_ms` is null without it being a DNF */
	untimed: number;
	created_at: number;
}
export function addAttempt(
	set: string,
	caseId: string,
	mode: string,
	timeMs: number | null,
	grade: number | null,
	prevCard: Card | null = null,
	untimed = false,
	createdAt = Date.now()
): number {
	const r = db
		.prepare(`INSERT INTO attempts (set_name, case_id, mode, time_ms, grade, prev_card, untimed, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`)
		.run(
			set,
			caseId,
			mode,
			timeMs === null ? null : Math.round(timeMs),
			grade,
			prevCard ? JSON.stringify(prevCard) : null,
			untimed && timeMs === null ? 1 : 0,
			createdAt
		);
	return Number(r.lastInsertRowid);
}
/** Id of the attempt a client already sent: same case and moment. */
export function findAttemptId(set: string, caseId: string, createdAt: number): number | null {
	const r = db.prepare(`SELECT id FROM attempts WHERE set_name = ? AND case_id = ? AND created_at = ?`).get(set, caseId, createdAt) as
		| { id: number }
		| undefined;
	return r?.id ?? null;
}
export function getAttempt(id: number): Attempt | undefined {
	return db.prepare(`SELECT * FROM attempts WHERE id = ?`).get(id) as unknown as Attempt | undefined;
}
/** Id of the newest attempt for a case; only that one may be amended. */
export function lastAttemptId(set: string, caseId: string): number | null {
	const r = db.prepare(`SELECT MAX(id) AS id FROM attempts WHERE set_name = ? AND case_id = ?`).get(set, caseId) as { id: number | null };
	return r.id;
}
export function updateAttempt(id: number, timeMs: number | null, grade: number | null, untimed: boolean) {
	db.prepare(`UPDATE attempts SET time_ms = ?, grade = ?, untimed = ? WHERE id = ?`).run(
		timeMs === null ? null : Math.round(timeMs),
		grade,
		untimed && timeMs === null ? 1 : 0,
		id
	);
}
/** Per-case attempt stats of a set (or of one case of it), in one pass over the attempts. Untimed attempts are left out. */
export function caseStats(set: string, caseId?: string): CaseStat[] {
	const rows = db
		.prepare(
			`SELECT case_id, time_ms, ROW_NUMBER() OVER (PARTITION BY case_id ORDER BY id DESC) AS n,
			   SUM(time_ms IS NOT NULL) OVER (PARTITION BY case_id ORDER BY id DESC) AS timed
			 FROM attempts WHERE set_name = ? AND (? IS NULL OR case_id = ?) AND untimed = 0 ORDER BY case_id, id DESC`
		)
		.all(set, caseId ?? null, caseId ?? null) as { case_id: string; time_ms: number | null; n: number; timed: number }[];
	const by = new Map<string, { stat: CaseStat; sum: number; recentSum: number; recentN: number }>();
	for (const r of rows) {
		let e = by.get(r.case_id);
		if (!e) {
			e = { stat: { case_id: r.case_id, count: 0, best: null, avg: null, recent: null, last: [] }, sum: 0, recentSum: 0, recentN: 0 };
			by.set(r.case_id, e);
		}
		if (r.n <= 20) e.stat.last.unshift(r.time_ms);
		if (r.time_ms === null) continue;
		e.stat.count++;
		e.sum += r.time_ms;
		e.stat.best = e.stat.best === null ? r.time_ms : Math.min(e.stat.best, r.time_ms);
		if (r.timed <= 5) {
			e.recentSum += r.time_ms;
			e.recentN++;
		}
	}
	return [...by.values()].map(({ stat, sum, recentSum, recentN }) => ({
		...stat,
		avg: stat.count ? sum / stat.count : null,
		recent: recentN ? recentSum / recentN : null
	}));
}

export interface AttemptRow {
	case_id: string;
	mode: string;
	time_ms: number | null;
	grade: number | null;
	untimed: number;
	created_at: number;
}
/** Every attempt of a set, oldest first. */
export function listAttempts(set: string): AttemptRow[] {
	return db
		.prepare(`SELECT case_id, mode, time_ms, grade, untimed, created_at FROM attempts WHERE set_name = ? ORDER BY id ASC`)
		.all(set) as unknown as AttemptRow[];
}

// ---------- cross ----------
export interface CrossAttempt {
	id: number;
	face: string;
	scramble: string;
	optimal: number;
	time_ms: number | null;
	created_at: number;
}
export function addCrossAttempt(a: Omit<CrossAttempt, 'id' | 'created_at'> & { created_at?: number }): CrossAttempt {
	const created_at = a.created_at ?? Date.now();
	const r = db
		.prepare(`INSERT INTO cross_attempts (face, scramble, optimal, time_ms, created_at) VALUES (?, ?, ?, ?, ?)`)
		.run(a.face, a.scramble, a.optimal, a.time_ms === null ? null : Math.round(a.time_ms), created_at);
	return { face: a.face, scramble: a.scramble, optimal: a.optimal, time_ms: a.time_ms, id: Number(r.lastInsertRowid), created_at };
}
/** The cross attempt a client already sent. */
export function findCrossAttempt(createdAt: number, scramble: string): CrossAttempt | null {
	return (db.prepare(`SELECT * FROM cross_attempts WHERE created_at = ? AND scramble = ?`).get(createdAt, scramble) as unknown as CrossAttempt) ?? null;
}
export function listCrossAttempts(limit = 50): CrossAttempt[] {
	return db.prepare(`SELECT * FROM cross_attempts ORDER BY id DESC LIMIT ?`).all(limit) as unknown as CrossAttempt[];
}

// ---------- activity ----------
export interface SolveTime {
	session_id: number;
	time_ms: number;
	penalty: Penalty;
	created_at: number;
}
/** Every solve, without scramble, notes or analysis, oldest first in each session. */
export function listSolveTimes(): SolveTime[] {
	return db
		.prepare(`SELECT session_id, time_ms, penalty, created_at FROM solves ORDER BY session_id, created_at ASC, id ASC`)
		.all() as unknown as SolveTime[];
}
/** The best single and averages of each session (see sessionBests). */
export function bestsBySession(solves = listSolveTimes()): Map<number, Partial<Record<RecordKey, Best>>> {
	const by = new Map<number, SolveTime[]>();
	for (const s of solves) {
		const l = by.get(s.session_id);
		if (l) l.push(s);
		else by.set(s.session_id, [s]);
	}
	return new Map([...by].map(([id, l]) => [id, sessionBests(l)]));
}
/** When each case attempt and cross was done, and the time it took. */
export function listActivity() {
	return {
		attempts: db.prepare(`SELECT set_name, created_at, time_ms FROM attempts ORDER BY created_at`).all() as unknown as {
			set_name: string;
			created_at: number;
			time_ms: number | null;
		}[],
		cross: db.prepare(`SELECT created_at, time_ms FROM cross_attempts ORDER BY created_at`).all() as unknown as {
			created_at: number;
			time_ms: number | null;
		}[]
	};
}
