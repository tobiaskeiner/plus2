import { json } from '@sveltejs/kit';
import { renameSession, deleteSession } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ params, request }) => {
	const { name } = await request.json();
	renameSession(+params.id, String(name).slice(0, 60));
	return json({ ok: true });
};
export const DELETE: RequestHandler = ({ params }) => {
	deleteSession(+params.id);
	return json({ ok: true });
};
