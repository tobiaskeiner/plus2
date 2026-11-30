import { json, error } from '@sveltejs/kit';
import {
	getCards,
	getCard,
	saveCard,
	resetCards,
	addAttempt,
	caseStats,
	getAttempt,
	lastAttemptId,
	updateAttempt,
	findAttemptId
} from '#lib/server/db.ts';
import { findCase, isAlgSet } from '#lib/cube/algs.ts';
import { newCard, schedule, type Card, type Grade } from '#lib/srs.ts';
import { clientTime, readJson } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

const checkSet = (s: string) => {
	if (!isAlgSet(s)) error(404, 'unknown set');
	return s;
};
const MODES = ['random', 'learn', 'selected'];
const toGrade = (g: unknown) => ([1, 2, 3, 4].includes(g as number) ? (g as Grade) : null);
const statFor = (set: string, caseId: string) => caseStats(set, caseId)[0] ?? null;

export const GET: RequestHandler = ({ params }) => {
	const set = checkSet(params.set);
	return json({ cards: getCards(set), stats: caseStats(set) });
};

/** Record an attempt; with a grade the case is rescheduled. Sent again with the same `createdAt`, nothing changes. */
export const POST: RequestHandler = async ({ params, request }) => {
	const set = checkSet(params.set);
	const b = await readJson(request);
	const caseId = typeof b.caseId === 'string' ? b.caseId : '';
	if (!findCase(set, caseId)) error(400, 'unknown case');
	const createdAt = clientTime(b.createdAt);
	const known = createdAt !== undefined ? findAttemptId(set, caseId, createdAt) : null;
	if (known !== null) return json({ id: known, card: getCard(set, caseId) ?? null, stats: statFor(set, caseId) });
	const time = typeof b.timeMs === 'number' && Number.isFinite(b.timeMs) && b.timeMs >= 0 ? b.timeMs : null;
	const mode = MODES.includes(b.mode as string) ? (b.mode as string) : 'random';
	const grade = toGrade(b.grade);
	let card: Card | null = null;
	let prev: Card | null = null;
	if (grade) {
		prev = getCard(set, caseId) ?? newCard(caseId);
		card = schedule(prev, grade);
		saveCard(set, card);
	}
	const id = addAttempt(set, caseId, mode, time, grade, prev, b.untimed === true, createdAt);
	return json({ id, card, stats: statFor(set, caseId) });
};

/**
 * Amend the newest attempt of a case: `dnf` drops its time (an untimed attempt becomes a DNF), `grade` re-grades it.
 * A re-grade schedules again from the card as it was before that attempt.
 */
export const PATCH: RequestHandler = async ({ params, request }) => {
	const set = checkSet(params.set);
	const b = await readJson(request);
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
	updateAttempt(a.id, time, grade, b.dnf !== true && a.untimed === 1);
	return json({ id: a.id, card, stats: statFor(set, a.case_id) });
};

export const DELETE: RequestHandler = ({ params }) => {
	resetCards(checkSet(params.set));
	return json({ ok: true });
};
