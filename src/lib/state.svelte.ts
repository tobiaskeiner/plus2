import { api } from './api';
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
	saveTimer = setTimeout(() => api.saveSettings($state.snapshot(settings)).catch((e) => console.error('[plus2] settings not saved:', e)), 250);
}
