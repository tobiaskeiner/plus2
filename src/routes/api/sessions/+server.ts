import { json } from '@sveltejs/kit';
import { listSessions, createSession } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => json(listSessions());
export const POST: RequestHandler = async ({ request }) => {
	const { name } = await request.json();
	return json(createSession(String(name || 'Session').slice(0, 60)));
};
