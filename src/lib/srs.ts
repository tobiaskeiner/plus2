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
	// A known case reviewed before it is due grows from the time that actually passed,
	// so practising ahead doesn't push it out further than it has earned.
	const early = card.interval_min >= DAY_MIN && now < card.due;
	const base = early ? Math.max(0, (now - (card.due - card.interval_min * MIN)) / MIN) : card.interval_min;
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
			// Hard on a known case reviewed early keeps it known: it can shrink the interval
			// but not drop it back below a day, so practising ahead can't refill the learning pile.
			c.interval_min = c.reps === 0 ? 5 : early ? Math.max(DAY_MIN, Math.min(card.interval_min, base * 1.2)) : Math.max(5, base * 1.2);
			break;
		case 3:
			c.interval_min = c.reps === 0 ? 10 : c.reps === 1 ? DAY_MIN : Math.max(early ? card.interval_min : 0, base * c.ease);
			break;
		case 4:
			c.ease += 0.15;
			c.interval_min = c.reps === 0 ? 4 * DAY_MIN : Math.max(4 * DAY_MIN, early ? card.interval_min : 0, base * c.ease * 1.3);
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

/** A case missed this many times is a leech: it keeps being practised but no longer blocks new cases. */
export const LEECH_LAPSES = 8;

/** How much a case has been struggled with: lapses plus ease lost to Hard/Again grades. */
export function struggle(c: Card): number {
	return Math.min(c.lapses, 8) + 4 * Math.max(0, 2.5 - c.ease);
}

/**
 * Weight of a seen case when practising ahead: cases you struggled with and cases
 * that are close to due come up more often, but every known case keeps a chance.
 */
export function aheadWeight(c: Card, now: number): number {
	const interval = Math.max(1, c.interval_min) * MIN;
	const progress = Math.min(1, Math.max(0, (now - (c.due - interval)) / interval));
	return Math.sqrt(1 + struggle(c)) * (0.2 + progress);
}

/**
 * Pick the next case:
 *  1. due cards first (earliest due),
 *  2. a random new card (not in list order, so the easy ones don't all come first), but only while fewer than `maxLearning` cases are still being learned
 *     (leeches, see `LEECH_LAPSES`, don't count, so a few stubborn cases can't hold back new ones forever),
 *  3. otherwise practise ahead: a weighted random pick over all seen cases, favouring
 *     ones you struggled with (see `aheadWeight`), then any new card.
 * A case shown in the last `gap` picks (up to 3, fewer for tiny pools) is skipped, so
 * two weak cases can't ping-pong back to back.
 * `recent` is the ids shown so far, newest first.
 */
export function pickNext(
	caseIds: string[],
	cards: Map<string, Card>,
	recent: readonly string[],
	now = Date.now(),
	maxLearning = 4,
	rng: () => number = Math.random
): { id: string; reason: 'due' | 'new' | 'ahead' } {
	const gap = Math.max(0, Math.min(3, caseIds.length - 1));
	const skip = new Set(recent.slice(0, gap));
	const pool = caseIds.filter((id) => !skip.has(id));
	const bySoonest = (a: string, b: string) => cards.get(a)!.due - cards.get(b)!.due;
	const seen = pool.filter((id) => (cards.get(id)?.seen ?? 0) > 0);
	const due = seen.filter((id) => cards.get(id)!.due <= now).sort(bySoonest);
	if (due.length) return { id: due[0], reason: 'due' };
	// count learning cases over the whole pool (including the recent ones), leaving out leeches
	const learningCount = caseIds.filter((id) => {
		const c = cards.get(id);
		return status(c) === 'learning' && c!.lapses < LEECH_LAPSES;
	}).length;
	const fresh = pool.filter((id) => (cards.get(id)?.seen ?? 0) === 0);
	const randomFresh = () => fresh[Math.floor(rng() * fresh.length)];
	if (fresh.length && learningCount < maxLearning) return { id: randomFresh(), reason: 'new' };
	if (seen.length) {
		const weights = seen.map((id) => aheadWeight(cards.get(id)!, now));
		let r = rng() * weights.reduce((a, b) => a + b, 0);
		for (let i = 0; i < seen.length; i++) {
			r -= weights[i];
			if (r < 0) return { id: seen[i], reason: 'ahead' };
		}
		return { id: seen[seen.length - 1], reason: 'ahead' };
	}
	return { id: fresh.length ? randomFresh() : pool[0], reason: 'new' };
}
