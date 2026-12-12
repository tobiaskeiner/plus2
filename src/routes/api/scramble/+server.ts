import { json, error } from '@sveltejs/kit';
import { randomScramble } from '#lib/cube/scramble.ts';
import { subsetScramble, isSubset } from '#lib/cube/subsets.ts';
import { caseScramble } from '#lib/cube/pools.ts';
import { findCase, isAlgSet } from '#lib/cube/algs.ts';
import { isSlot } from '#lib/cube/f2l.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = async ({ url }) => {
	const type = url.searchParams.get('type') ?? '333';
	if (type === '333') return json(randomScramble());
	if (isSubset(type)) return json(subsetScramble(type));
	if (isAlgSet(type)) {
		const id = url.searchParams.get('case');
		if (!id) error(400, 'case required');
		if (!findCase(type, id)) error(404, 'unknown case');
		const slots = (url.searchParams.get('slots') ?? '').split(',').filter(isSlot);
		return json(await caseScramble(type, id, { randomPll: url.searchParams.get('pll') === '1', slots }));
	}
	error(400, 'unknown type');
};
