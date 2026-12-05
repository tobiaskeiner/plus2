import { listSessions, listSolveTimes, listActivity, getCards } from '#lib/server/db.ts';
import { ALG_SETS, casesFor } from '#lib/cube/algs.ts';
import { status } from '#lib/srs.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => {
	const { attempts, cross } = listActivity();
	return {
		sessions: listSessions().map(({ id, name }) => ({ id, name })),
		solves: listSolveTimes(),
		attempts,
		cross,
		/** cases known well enough to be on a day-long interval or more */
		known: Object.fromEntries(
			ALG_SETS.map((set) => [set, { known: getCards(set).filter((c) => status(c) === 'review').length, total: casesFor(set).length }])
		) as Record<(typeof ALG_SETS)[number], { known: number; total: number }>
	};
};
