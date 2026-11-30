import { json, error } from '@sveltejs/kit';
import { listSolves, addSolve, sessionExists, findSolve } from '#lib/server/db.ts';
import { clientTime, idParam, isPenalty, readJson } from '#lib/server/http.ts';
import { parseAnalysis } from '#lib/analysis.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) => json(listSolves(idParam(params.id)));
/** Store a solve. Sent again with the same `created_at` (a retry after a reload), it answers with the stored one. */
export const POST: RequestHandler = async ({ params, request }) => {
	const id = idParam(params.id);
	if (!sessionExists(id)) error(404, 'unknown session');
	const b = await readJson(request);
	if (typeof b.time_ms !== 'number' || !Number.isFinite(b.time_ms) || b.time_ms < 0) error(400, 'time_ms required');
	const created_at = clientTime(b.created_at);
	const known = created_at !== undefined ? findSolve(id, created_at, b.time_ms) : null;
	if (known) return json(known);
	return json(
		addSolve({
			session_id: id,
			time_ms: b.time_ms,
			penalty: isPenalty(b.penalty) ? b.penalty : 'none',
			scramble: String(b.scramble ?? '').slice(0, 2000),
			comment: typeof b.comment === 'string' ? b.comment.slice(0, 500) : '',
			analysis: parseAnalysis(b.analysis),
			created_at
		})
	);
};
