import { describe, expect, it } from 'vitest';
import { LEECH_LAPSES, newCard, pickNext, schedule, status, type Card } from './srs';

const MIN = 60_000;
const DAY = 1440;
const T = 1_800_000_000_000;

function card(id: string, over: Partial<Card> = {}): Card {
	return { ...newCard(id), seen: 5, reps: 2, ...over };
}

describe('schedule: Hard on an early review', () => {
	it('keeps a known case known when practised ahead', () => {
		// graduated to 4 days, practised again 10 minutes later and graded Hard
		const c = card('a', { interval_min: 4 * DAY, due: T + 4 * DAY * MIN });
		const next = schedule(c, 2, T + 10 * MIN);
		expect(next.interval_min).toBe(DAY);
		expect(status(next)).toBe('review');
	});

	it('still shrinks the interval when the review is early', () => {
		const c = card('a', { interval_min: 10 * DAY, due: T + 10 * DAY * MIN });
		const next = schedule(c, 2, T + 3 * DAY * MIN);
		expect(next.interval_min).toBeCloseTo(3 * DAY * 1.2);
	});

	it('Again still sends it back to learning', () => {
		const c = card('a', { interval_min: 4 * DAY, due: T + 4 * DAY * MIN });
		expect(status(schedule(c, 1, T + 10 * MIN))).toBe('learning');
	});
});

describe('pickNext: learning limit', () => {
	const learning = (id: string, lapses = 0) => card(id, { interval_min: 10, due: T + 60 * MIN, lapses });

	it('holds back new cases while the limit is reached', () => {
		const cards = new Map(['a', 'b'].map((id) => [id, learning(id)]));
		const pick = pickNext(['a', 'b', 'c'], cards, [], T, 2, () => 0);
		expect(pick.reason).toBe('ahead');
	});

	it('does not count leeches toward the limit', () => {
		const cards = new Map([
			['a', learning('a')],
			['b', learning('b', LEECH_LAPSES)]
		]);
		expect(pickNext(['a', 'b', 'c'], cards, [], T, 2, () => 0)).toEqual({ id: 'c', reason: 'new' });
	});
});
