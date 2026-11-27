import { initSolver } from '#lib/server/scramble.ts';

export const init = async () => {
	// build the Kociemba tables in the background right after start-up
	setTimeout(initSolver, 0);
};
