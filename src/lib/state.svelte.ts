import { send } from './sync.svelte';
import { DEFAULT_SETTINGS, type Settings } from './settings';

/** App-wide settings, loaded by the root layout and saved on change. */
export const settings = $state<Settings>({ ...DEFAULT_SETTINGS });

let saveTimer: ReturnType<typeof setTimeout> | null = null;
export function initSettings(s: Settings) {
	Object.assign(settings, s);
}
export function updateSettings(patch: Partial<Settings>) {
	Object.assign(settings, patch);
	if (saveTimer) clearTimeout(saveTimer);
	// one waiting save at most: a newer one replaces it, so an older save never overwrites a newer one
	saveTimer = setTimeout(() => send('settings', 'PUT', '/api/settings', $state.snapshot(settings) as unknown as Record<string, unknown>, { key: 'settings' }), 250);
}
