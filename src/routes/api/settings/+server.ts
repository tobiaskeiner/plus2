import { json } from '@sveltejs/kit';
import { getSettings, saveSettings } from '#lib/server/db.ts';
import { readJson } from '#lib/server/http.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => json(getSettings());
export const PUT: RequestHandler = async ({ request }) => json(saveSettings(await readJson(request)));
