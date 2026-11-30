import { listSessions, listSolves, getSettings, caseStats, getCards } from '#lib/server/db.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ url }) => {
	const sessions = listSessions();
	const wanted = Number(url.searchParams.get('session')) || getSettings().activeSession;
	const active = sessions.find((s) => s.id === wanted) ?? sessions[sessions.length - 1];
	return {
		sessions,
		activeId: active.id,
		solves: listSolves(active.id),
		training: {
			f2l: { cards: getCards('f2l').length, stats: caseStats('f2l') },
			oll: { cards: getCards('oll').length, stats: caseStats('oll') },
			pll: { cards: getCards('pll').length, stats: caseStats('pll') }
		}
	};
};
