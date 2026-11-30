import { json, error } from '@sveltejs/kit';
import { addCrossAttempt, findCrossAttempt, listCrossAttempts } from '#lib/server/db.ts';
import { clientTime, readJson } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => json(listCrossAttempts(100));
export const POST: RequestHandler = async ({ request }) => {
	const b = await readJson(request);
	if (typeof b.scramble !== 'string' || typeof b.optimal !== 'number' || !Number.isInteger(b.optimal)) error(400, 'bad request');
	const created_at = clientTime(b.created_at);
	const known = created_at !== undefined ? findCrossAttempt(created_at, b.scramble.slice(0, 2000)) : null;
	if (known) return json(known);
	return json(
		addCrossAttempt({
			face: String(b.face).slice(0, 3),
			scramble: b.scramble.slice(0, 2000),
			optimal: b.optimal,
			time_ms: typeof b.time_ms === 'number' && Number.isFinite(b.time_ms) ? b.time_ms : null,
			created_at
		})
	);
};
