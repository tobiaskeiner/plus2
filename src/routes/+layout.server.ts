import { getSettings } from '#lib/server/db.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = () => ({ settings: getSettings() });
