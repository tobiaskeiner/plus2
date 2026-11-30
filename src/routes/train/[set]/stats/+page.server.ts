import { error } from '@sveltejs/kit';
import { isAlgSet } from '#lib/cube/algs.ts';
import { getCards, listAttempts } from '#lib/server/db.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	if (!isAlgSet(params.set)) error(404, 'Not found');
	return { set: params.set, cards: getCards(params.set), attempts: listAttempts(params.set) };
};
