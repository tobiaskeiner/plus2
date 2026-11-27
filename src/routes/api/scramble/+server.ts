import { json, error } from '@sveltejs/kit';
import { randomScramble, caseScramble } from '#lib/server/scramble.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	const type = url.searchParams.get('type') ?? '333';
	if (type === '333') return json(randomScramble());
	if (type === 'oll' || type === 'pll') {
		const id = url.searchParams.get('case');
		if (!id) error(400, 'case required');
		try {
			return json(caseScramble(type, id, url.searchParams.get('pll') === '1'));
		} catch {
			error(404, 'unknown case');
		}
	}
	error(400, 'unknown type');
};
