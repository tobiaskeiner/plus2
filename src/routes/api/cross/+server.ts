import { json, error } from '@sveltejs/kit';
import { addCrossAttempt, listCrossAttempts } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => json(listCrossAttempts(100));
export const POST: RequestHandler = async ({ request }) => {
	const b = await request.json();
	if (typeof b.scramble !== 'string' || typeof b.optimal !== 'number') error(400, 'bad request');
	return json(
		addCrossAttempt({
			face: String(b.face).slice(0, 3),
			scramble: b.scramble,
			optimal: b.optimal,
			time_ms: typeof b.time_ms === 'number' ? b.time_ms : null
		})
	);
};
