import { json } from '@sveltejs/kit';
import { updateSolve, deleteSolve } from '#lib/server/db.ts';
import { parseAnalysis } from '#lib/analysis.ts';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ params, request }) => {
	const b = await request.json();
	updateSolve(+params.id, {
		penalty: ['none', '+2', 'dnf'].includes(b.penalty) ? b.penalty : undefined,
		comment: typeof b.comment === 'string' ? b.comment.slice(0, 500) : undefined,
		analysis: parseAnalysis(b.analysis) ?? undefined
	});
	return json({ ok: true });
};
export const DELETE: RequestHandler = ({ params }) => {
	deleteSolve(+params.id);
	return json({ ok: true });
};
