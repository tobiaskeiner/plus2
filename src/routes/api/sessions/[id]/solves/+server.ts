import { json, error } from '@sveltejs/kit';
import { listSolves, addSolve, sessionExists } from '#lib/server/db.ts';
import { idParam, isPenalty, readJson } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) => json(listSolves(idParam(params.id)));
export const POST: RequestHandler = async ({ params, request }) => {
	const id = idParam(params.id);
	if (!sessionExists(id)) error(404, 'unknown session');
	const b = await readJson(request);
	if (typeof b.time_ms !== 'number' || !Number.isFinite(b.time_ms) || b.time_ms < 0) error(400, 'time_ms required');
	const penalty = isPenalty(b.penalty) ? b.penalty : 'none';
	return json(addSolve({ session_id: id, time_ms: b.time_ms, penalty, scramble: String(b.scramble ?? '').slice(0, 2000) }));
};
