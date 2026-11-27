import { json, error } from '@sveltejs/kit';
import { getCards, saveCard, resetCards, addAttempt, caseStats } from '#lib/server/db.ts';
import { findCase } from '#lib/cube/algs.ts';
import { newCard, schedule, type Grade } from '#lib/srs.ts';
import type { RequestHandler } from './$types';

const checkSet = (s: string) => {
	if (s !== 'oll' && s !== 'pll') error(404, 'unknown set');
	return s;
};

export const GET: RequestHandler = ({ params }) => {
	const set = checkSet(params.set);
	return json({ cards: getCards(set), stats: caseStats(set) });
};

/** Record an attempt; with a grade the case is rescheduled. */
export const POST: RequestHandler = async ({ params, request }) => {
	const set = checkSet(params.set);
	const b = await request.json();
	if (!findCase(set, b.caseId)) error(400, 'unknown case');
	const time = typeof b.timeMs === 'number' ? b.timeMs : null;
	const grade = [1, 2, 3, 4].includes(b.grade) ? (b.grade as Grade) : null;
	addAttempt(set, b.caseId, String(b.mode ?? 'random'), time, grade);
	let card = null;
	if (grade) {
		const prev = getCards(set).find((c) => c.case_id === b.caseId) ?? newCard(b.caseId);
		card = schedule(prev, grade);
		saveCard(set, card);
	}
	return json({ card, stats: caseStats(set).find((s) => s.case_id === b.caseId) ?? null });
};

export const DELETE: RequestHandler = ({ params }) => {
	resetCards(checkSet(params.set));
	return json({ ok: true });
};
