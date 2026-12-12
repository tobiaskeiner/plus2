import { listSessions, listSolves, getSettings, bestsBySession } from '#lib/server/db.ts';
import { randomScramble } from '#lib/cube/scramble.ts';
import { subsetScramble } from '#lib/cube/subsets.ts';
import type { RecordKey } from '#lib/stats.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const sessions = listSessions();
	const s = getSettings();
	const active = sessions.find((x) => x.id === s.activeSession) ?? sessions[sessions.length - 1];
	// each session's records, so a solve can tell when it beats all of them
	const bests: Record<number, Partial<Record<RecordKey, number>>> = {};
	for (const [id, b] of bestsBySession()) bests[id] = Object.fromEntries(Object.entries(b).map(([k, v]) => [k, v.value]));
	return { sessions, activeId: active.id, solves: listSolves(active.id), bests, first: s.scrambleType === '333' ? randomScramble() : subsetScramble(s.scrambleType) };
};
