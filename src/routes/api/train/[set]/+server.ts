import { json, error } from '@sveltejs/kit';
import { getCards, saveCard, resetCards, addAttempt, caseStats, getAttempt, lastAttemptId, updateAttempt } from '#lib/server/db.ts';
import { findCase } from '#lib/cube/algs.ts';
import { newCard, schedule, type Card, type Grade } from '#lib/srs.ts';
import type { RequestHandler } from './$types';

const checkSet = (s: string) => {
	if (s !== 'oll' && s !== 'pll') error(404, 'unknown set');
	return s;
};
const toGrade = (g: unknown) => ([1, 2, 3, 4].includes(g as number) ? (g as Grade) : null);
const statFor = (set: string, caseId: string) => caseStats(set).find((s) => s.case_id === caseId) ?? null;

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
	const grade = toGrade(b.grade);
	let card: Card | null = null;
	let prev: Card | null = null;
	if (grade) {
		prev = getCards(set).find((c) => c.case_id === b.caseId) ?? newCard(b.caseId);
		card = schedule(prev, grade);
		saveCard(set, card);
	}
	const id = addAttempt(set, b.caseId, String(b.mode ?? 'random'), time, grade, prev);
	return json({ id, card, stats: statFor(set, b.caseId) });
};

/**
 * Amend the newest attempt of a case: `dnf` drops its time, `grade` re-grades it.
 * A re-grade schedules again from the card as it was before that attempt.
 */
export const PATCH: RequestHandler = async ({ params, request }) => {
	const set = checkSet(params.set);
	const b = await request.json();
	const a = getAttempt(Number(b.id));
	if (!a || a.set_name !== set) error(404, 'unknown attempt');
	if (lastAttemptId(set, a.case_id) !== a.id) error(409, 'only the newest attempt of a case can be changed');
	const time = b.dnf === true ? null : a.time_ms;
	let grade = toGrade(a.grade);
	let card: Card | null = null;
	const nextGrade = toGrade(b.grade);
	if (nextGrade && grade) {
		const prev: Card = a.prev_card ? JSON.parse(a.prev_card) : newCard(a.case_id);
		card = schedule(prev, nextGrade);
		saveCard(set, card);
		grade = nextGrade;
	}
	updateAttempt(a.id, time, grade);
	return json({ id: a.id, card, stats: statFor(set, a.case_id) });
};

export const DELETE: RequestHandler = ({ params }) => {
	resetCards(checkSet(params.set));
	return json({ ok: true });
};
