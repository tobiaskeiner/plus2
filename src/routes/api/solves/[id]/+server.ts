import { json } from '@sveltejs/kit';
import { updateSolve, deleteSolve } from '#lib/server/db.ts';
import { idParam, isPenalty, readJson } from '#lib/server/http.ts';
import { parseAnalysis } from '#lib/analysis.ts';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ params, request }) => {
	const id = idParam(params.id);
	const b = await readJson(request);
	updateSolve(id, {
		penalty: isPenalty(b.penalty) ? b.penalty : undefined,
		comment: typeof b.comment === 'string' ? b.comment.slice(0, 500) : undefined,
		analysis: parseAnalysis(b.analysis) ?? undefined
	});
	return json({ ok: true });
};
export const DELETE: RequestHandler = ({ params }) => {
	deleteSolve(idParam(params.id));
	return json({ ok: true });
};
