import { listCrossAttempts } from '#lib/server/db.ts';
import { randomScramble } from '#lib/cube/scramble.ts';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = () => ({ attempts: listCrossAttempts(100), first: randomScramble() });
