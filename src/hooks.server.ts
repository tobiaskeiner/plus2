import type { Handle } from '@sveltejs/kit/hooks';
import { initSolver } from '#lib/server/scramble.ts';
import { getSettings } from '#lib/server/db.ts';

export const init = async () => {
	// build the Kociemba tables in the background right after start-up
	setTimeout(initSolver, 0);
};

/** The page arrives in the chosen theme, so a dark theme doesn't flash light before the app starts. */
export const handle: Handle = ({ event, resolve }) =>
	resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%plus2.theme%', getSettings().theme)
	});
