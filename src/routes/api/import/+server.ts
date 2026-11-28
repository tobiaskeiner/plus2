import { error, json } from '@sveltejs/kit';
import { ImportError, parseImport } from '#lib/backup.ts';
import { importBackup, snapshot, type ImportMode } from '#lib/server/backup.ts';
import { getSettings } from '#lib/server/db.ts';
import type { RequestHandler } from './$types';

/** Body: { mode: 'merge' | 'replace', data: <the file's JSON> } */
export const POST: RequestHandler = async ({ request }) => {
	let body: { mode?: unknown; data?: unknown };
	try {
		body = await request.json();
	} catch {
		error(400, 'The request is not JSON.');
	}
	const mode = body.mode as ImportMode;
	if (mode !== 'merge' && mode !== 'replace') error(400, 'mode must be merge or replace');

	let parsed;
	try {
		parsed = parseImport(body.data);
	} catch (e) {
		if (e instanceof ImportError) error(400, e.message);
		throw e;
	}
	if (mode === 'replace' && parsed.source !== 'plus2') error(400, 'Only a plus2 backup can replace your data.');

	const savedAs = mode === 'replace' ? snapshot('before-restore') : null;
	const added = importBackup(parsed.backup, mode);
	return json({ source: parsed.source, mode, added, savedAs, settings: getSettings() });
};
