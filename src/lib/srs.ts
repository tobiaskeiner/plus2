/**
 * Small SM-2 style scheduler for last-layer cases.
 * Short learning steps in minutes so cases you miss come back within the same session.
 */

export type Grade = 1 | 2 | 3 | 4; // again, hard, good, easy
export const GRADE_LABEL: Record<Grade, string> = { 1: 'Again', 2: 'Hard', 3: 'Good', 4: 'Easy' };

export interface Card {
	case_id: string;
	ease: number;
	interval_min: number;
	due: number; // epoch ms
	reps: number;
	lapses: number;
	seen: number; // total attempts
}

const MIN = 60_000;
const DAY_MIN = 1440;

export function newCard(case_id: string): Card {
	return { case_id, ease: 2.5, interval_min: 0, due: 0, reps: 0, lapses: 0, seen: 0 };
}

export function schedule(card: Card, grade: Grade, now = Date.now()): Card {
	const c = { ...card, seen: card.seen + 1 };
	switch (grade) {
		case 1:
			c.lapses += 1;
			c.reps = 0;
			c.ease = Math.max(1.3, c.ease - 0.2);
			c.interval_min = 0;
			c.due = now + 1 * MIN;
			return c;
		case 2:
			c.ease = Math.max(1.3, c.ease - 0.15);
			c.interval_min = c.reps === 0 ? 5 : Math.max(5, c.interval_min * 1.2);
			break;
		case 3:
			c.interval_min = c.reps === 0 ? 10 : c.reps === 1 ? DAY_MIN : c.interval_min * c.ease;
			break;
		case 4:
			c.ease += 0.15;
			c.interval_min = c.reps === 0 ? 4 * DAY_MIN : Math.max(4 * DAY_MIN, c.interval_min * c.ease * 1.3);
			break;
	}
	c.reps += 1;
	c.due = now + c.interval_min * MIN;
	return c;
}

/** Suggest a grade from solve time vs. target (ms). Peeking at the alg caps it at Hard. */
export function suggestGrade(timeMs: number | null, targetMs: number, peeked: boolean): Grade {
	let g: Grade;
	if (timeMs === null) g = 1;
	else if (timeMs <= targetMs * 0.75) g = 4;
	else if (timeMs <= targetMs) g = 3;
	else if (timeMs <= targetMs * 1.8) g = 2;
	else g = 1;
	if (peeked && g > 2) g = 2;
	return g;
}

export type CardStatus = 'new' | 'learning' | 'review';
export function status(c: Card | undefined): CardStatus {
	if (!c || c.seen === 0) return 'new';
	return c.interval_min < DAY_MIN ? 'learning' : 'review';
}

/**
 * Pick the next case:
 *  1. due cards first (earliest due),
 *  2. a new card, but only while fewer than `maxLearning` cases are still being learned,
 *  3. otherwise the learning card due soonest (practice ahead), then any card due soonest.
 * Never the same case twice in a row when there is a choice.
 */
export function pickNext(
	caseIds: string[],
	cards: Map<string, Card>,
	lastId: string | null,
	now = Date.now(),
	maxLearning = 4
): { id: string; reason: 'due' | 'new' | 'ahead' } {
	const pool = caseIds.length > 1 ? caseIds.filter((id) => id !== lastId) : caseIds;
	const bySoonest = (a: string, b: string) => cards.get(a)!.due - cards.get(b)!.due;
	const seen = pool.filter((id) => (cards.get(id)?.seen ?? 0) > 0);
	const due = seen.filter((id) => cards.get(id)!.due <= now).sort(bySoonest);
	if (due.length) return { id: due[0], reason: 'due' };
	// count learning cases over the whole pool (including the one just shown)
	const learningCount = caseIds.filter((id) => status(cards.get(id)) === 'learning').length;
	const fresh = pool.filter((id) => (cards.get(id)?.seen ?? 0) === 0);
	if (fresh.length && learningCount < maxLearning) return { id: fresh[0], reason: 'new' };
	const learning = seen.filter((id) => status(cards.get(id)) === 'learning').sort(bySoonest);
	if (learning.length) return { id: learning[0], reason: 'ahead' };
	if (fresh.length) return { id: fresh[0], reason: 'new' };
	const ahead = seen.sort(bySoonest);
	return { id: ahead[0] ?? pool[0], reason: 'ahead' };
}
