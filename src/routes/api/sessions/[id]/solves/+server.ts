import { json, error } from '@sveltejs/kit';
import { listSolves, addSolve } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) => json(listSolves(+params.id));
export const POST: RequestHandler = async ({ params, request }) => {
	const b = await request.json();
	if (typeof b.time_ms !== 'number' || b.time_ms < 0) error(400, 'time_ms required');
	const penalty = ['none', '+2', 'dnf'].includes(b.penalty) ? b.penalty : 'none';
	return json(addSolve({ session_id: +params.id, time_ms: b.time_ms, penalty, scramble: String(b.scramble ?? '') }));
};
