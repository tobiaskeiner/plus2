import { listSessions, listSolves, getSettings } from '#lib/server/db.ts';
import { randomScramble } from '#lib/server/scramble.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const sessions = listSessions();
	const s = getSettings();
	const active = sessions.find((x) => x.id === s.activeSession) ?? sessions[sessions.length - 1];
	return { sessions, activeId: active.id, solves: listSolves(active.id), first: randomScramble() };
};
