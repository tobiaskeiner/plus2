import { json, error } from '@sveltejs/kit';
import { renameSession, deleteSession } from '#lib/server/db.ts';
import { idParam, readJson } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const PATCH: RequestHandler = async ({ params, request }) => {
	const id = idParam(params.id);
	const { name } = await readJson(request);
	if (typeof name !== 'string' || !name.trim()) error(400, 'name required');
	renameSession(id, name.trim().slice(0, 60));
	return json({ ok: true });
};
export const DELETE: RequestHandler = ({ params }) => {
	deleteSession(idParam(params.id));
	return json({ ok: true });
};
