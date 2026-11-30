/**
 * Backup format and import parsing. Pure (no database), so the browser can preview
 * an import and the server can validate it with the same code.
 */
import type { Penalty } from './stats';
import { parseAnalysis, type SolveAnalysis } from './analysis';

export const BACKUP_VERSION = 1;

export interface BackupSession {
	id: number;
	name: string;
	created_at: number;
}
export interface BackupSolve {
	session_id: number;
	time_ms: number;
	penalty: Penalty;
	scramble: string;
	comment: string;
	created_at: number;
	/** the camera's reading of the solve, when it was filmed */
	analysis?: SolveAnalysis | null;
}
export interface BackupCard {
	set_name: string;
	case_id: string;
	ease: number;
	interval_min: number;
	due: number;
	reps: number;
	lapses: number;
	seen: number;
}
export interface BackupAttempt {
	id?: number;
	set_name: string;
	case_id: string;
	mode: string;
	time_ms: number | null;
	grade: number | null;
	prev_card: string | null;
	/** 1: solved without the timer (absent in older backups) */
	untimed?: number;
	created_at: number;
}
export interface BackupCrossAttempt {
	face: string;
	scramble: string;
	optimal: number;
	time_ms: number | null;
	created_at: number;
}
export interface Backup {
	app: 'plus2';
	version: number;
	exported_at: number;
	settings: Record<string, unknown> | null;
	sessions: BackupSession[];
	solves: BackupSolve[];
	cards: BackupCard[];
	attempts: BackupAttempt[];
	cross_attempts: BackupCrossAttempt[];
}

export type ImportSource = 'plus2' | 'cstimer';
export interface ParsedImport {
	source: ImportSource;
	backup: Backup;
}
export interface ImportCounts {
	sessions: number;
	solves: number;
	attempts: number;
	cross_attempts: number;
	cards: number;
}

export class ImportError extends Error {}

const PENALTIES: Penalty[] = ['none', '+2', 'dnf'];

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const int = (v: unknown, what: string): number => {
	if (typeof v !== 'number' || !Number.isFinite(v)) throw new ImportError(`${what} is not a number`);
	return Math.round(v);
};
const real = (v: unknown, what: string): number => {
	if (typeof v !== 'number' || !Number.isFinite(v)) throw new ImportError(`${what} is not a number`);
	return v;
};
const intOrNull = (v: unknown, what: string): number | null => (v === null || v === undefined ? null : int(v, what));
const text = (v: unknown, max = 2000): string => (v === null || v === undefined ? '' : String(v).slice(0, max));
const list = (v: unknown, what: string): unknown[] => {
	if (v === undefined || v === null) return [];
	if (!Array.isArray(v)) throw new ImportError(`${what} is not a list`);
	return v;
};

/** Validates a plus2 backup and returns a clean copy. */
function parsePlus2(raw: Record<string, unknown>): Backup {
	const version = int(raw.version, 'version');
	if (version > BACKUP_VERSION) throw new ImportError(`This backup is from a newer plus2 (format ${version}). Update plus2 first.`);

	const sessions = list(raw.sessions, 'sessions').map((s, i): BackupSession => {
		if (!isObj(s)) throw new ImportError(`session ${i + 1} is malformed`);
		return { id: int(s.id, `session ${i + 1} id`), name: text(s.name, 60) || 'Session', created_at: int(s.created_at, `session ${i + 1} date`) };
	});
	const ids = new Set(sessions.map((s) => s.id));
	if (ids.size !== sessions.length) throw new ImportError('two sessions share an id');

	const solves = list(raw.solves, 'solves').map((s, i): BackupSolve => {
		if (!isObj(s)) throw new ImportError(`solve ${i + 1} is malformed`);
		const session_id = int(s.session_id, `solve ${i + 1} session`);
		if (!ids.has(session_id)) throw new ImportError(`solve ${i + 1} belongs to a session that is not in the file`);
		const penalty = (s.penalty ?? 'none') as Penalty;
		if (!PENALTIES.includes(penalty)) throw new ImportError(`solve ${i + 1} has an unknown penalty`);
		const time_ms = int(s.time_ms, `solve ${i + 1} time`);
		if (time_ms < 0) throw new ImportError(`solve ${i + 1} has a negative time`);
		const analysis = parseAnalysis(s.analysis);
		return {
			session_id,
			time_ms,
			penalty,
			scramble: text(s.scramble),
			comment: text(s.comment),
			created_at: int(s.created_at, `solve ${i + 1} date`),
			...(analysis ? { analysis } : {})
		};
	});

	const cards = list(raw.cards, 'cards').map((c, i): BackupCard => {
		if (!isObj(c)) throw new ImportError(`card ${i + 1} is malformed`);
		const w = `card ${i + 1}`;
		return {
			set_name: text(c.set_name, 20),
			case_id: text(c.case_id, 40),
			ease: real(c.ease, w),
			interval_min: real(c.interval_min, w),
			due: int(c.due, w),
			reps: int(c.reps, w),
			lapses: int(c.lapses, w),
			seen: int(c.seen, w)
		};
	});

	const attempts = list(raw.attempts, 'attempts').map((a, i): BackupAttempt => {
		if (!isObj(a)) throw new ImportError(`attempt ${i + 1} is malformed`);
		const w = `attempt ${i + 1}`;
		return {
			id: a.id === undefined ? undefined : int(a.id, w),
			set_name: text(a.set_name, 20),
			case_id: text(a.case_id, 40),
			mode: text(a.mode, 20),
			time_ms: intOrNull(a.time_ms, w),
			grade: intOrNull(a.grade, w),
			prev_card: a.prev_card === null || a.prev_card === undefined ? null : text(a.prev_card),
			untimed: a.untimed === 1 || a.untimed === true ? 1 : 0,
			created_at: int(a.created_at, w)
		};
	});

	const cross_attempts = list(raw.cross_attempts, 'cross attempts').map((a, i): BackupCrossAttempt => {
		if (!isObj(a)) throw new ImportError(`cross attempt ${i + 1} is malformed`);
		const w = `cross attempt ${i + 1}`;
		return {
			face: text(a.face, 4),
			scramble: text(a.scramble),
			optimal: int(a.optimal, w),
			time_ms: intOrNull(a.time_ms, w),
			created_at: int(a.created_at, w)
		};
	});

	return {
		app: 'plus2',
		version: BACKUP_VERSION,
		exported_at: typeof raw.exported_at === 'number' ? raw.exported_at : Date.now(),
		settings: isObj(raw.settings) ? raw.settings : null,
		sessions,
		solves,
		cards,
		attempts,
		cross_attempts
	};
}

/**
 * csTimer "Export to file": { session1: [[[penalty, ms, ...phases], scramble, comment, unixSeconds], ...], properties: { sessionData } }
 * penalty 0 = none, 2000 = +2, -1 = DNF.
 */
function parseCsTimer(raw: Record<string, unknown>): Backup {
	let meta: Record<string, unknown> = {};
	const props = raw.properties;
	if (isObj(props)) {
		const sd = props.sessionData;
		try {
			const parsed = typeof sd === 'string' ? JSON.parse(sd) : sd;
			if (isObj(parsed)) meta = parsed;
		} catch {
			// names are optional; fall back to "csTimer n"
		}
	}

	const keys = Object.keys(raw)
		.filter((k) => /^session\d+$/.test(k))
		.sort((a, b) => +a.slice(7) - +b.slice(7));

	const sessions: BackupSession[] = [];
	const solves: BackupSolve[] = [];
	for (const key of keys) {
		const n = key.slice(7);
		const rows = list(raw[key], key);
		if (!rows.length) continue;
		const id = sessions.length + 1;
		const info = meta[n];
		const name = text(isObj(info) && info.name !== undefined ? info.name : `csTimer ${n}`, 60) || `csTimer ${n}`;
		let first = Infinity;
		rows.forEach((r, i) => {
			const w = `${key} solve ${i + 1}`;
			if (!Array.isArray(r) || !Array.isArray(r[0])) throw new ImportError(`${w} is malformed`);
			const pen = int(r[0][0], w);
			const ms = int(r[0][1], w);
			const created_at = r[3] === undefined ? 0 : int(r[3], w) * 1000;
			if (created_at) first = Math.min(first, created_at);
			solves.push({
				session_id: id,
				time_ms: Math.max(0, ms),
				penalty: pen === -1 ? 'dnf' : pen > 0 ? '+2' : 'none',
				scramble: text(r[1]),
				comment: text(r[2]),
				created_at
			});
		});
		sessions.push({ id, name, created_at: Number.isFinite(first) ? first : Date.now() });
	}
	if (!sessions.length) throw new ImportError('The csTimer file has no solves.');
	// a solve without a date sits at its session's start, keeping file order
	for (const s of solves) if (!s.created_at) s.created_at = sessions[s.session_id - 1].created_at;

	return { app: 'plus2', version: BACKUP_VERSION, exported_at: Date.now(), settings: null, sessions, solves, cards: [], attempts: [], cross_attempts: [] };
}

/** Detects the file's format and validates it. Throws ImportError with a readable message. */
export function parseImport(raw: unknown): ParsedImport {
	if (!isObj(raw)) throw new ImportError('The file is not a plus2 backup or a csTimer export.');
	if (raw.app === 'plus2') return { source: 'plus2', backup: parsePlus2(raw) };
	if (Object.keys(raw).some((k) => /^session\d+$/.test(k))) return { source: 'cstimer', backup: parseCsTimer(raw) };
	throw new ImportError('The file is not a plus2 backup or a csTimer export.');
}

export function countBackup(b: Backup): ImportCounts {
	return {
		sessions: b.sessions.length,
		solves: b.solves.length,
		attempts: b.attempts.length,
		cross_attempts: b.cross_attempts.length,
		cards: b.cards.length
	};
}
