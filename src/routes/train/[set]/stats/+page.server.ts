import { error } from '@sveltejs/kit';
import { getCards, listAttempts } from '#lib/server/db.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = ({ params }) => {
	if (params.set !== 'oll' && params.set !== 'pll') error(404, 'Not found');
	return { set: params.set as 'oll' | 'pll', cards: getCards(params.set), attempts: listAttempts(params.set) };
};
