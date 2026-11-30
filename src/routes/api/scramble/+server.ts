import { json, error } from '@sveltejs/kit';
import { randomScramble, caseScramble } from '#lib/server/scramble.ts';
import { isAlgSet } from '#lib/cube/algs.ts';
import { isSlot } from '#lib/cube/f2l.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ url }) => {
	const type = url.searchParams.get('type') ?? '333';
	if (type === '333') return json(randomScramble());
	if (isAlgSet(type)) {
		const id = url.searchParams.get('case');
		if (!id) error(400, 'case required');
		const slots = (url.searchParams.get('slots') ?? '').split(',').filter(isSlot);
		try {
			return json(caseScramble(type, id, { randomPll: url.searchParams.get('pll') === '1', slots }));
		} catch {
			error(404, 'unknown case');
		}
	}
	error(400, 'unknown type');
};
