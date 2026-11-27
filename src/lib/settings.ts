import type { Face } from './cube/cube';

export interface Settings {
	inspection: boolean;
	inspectionAlerts: boolean;
	holdMs: number;
	timerDisplay: 'live' | 'seconds' | 'hidden';
	theme: 'system' | 'light' | 'dark';
	activeSession: number | null;
	crossFace: Face | 'all';
	ollTargetMs: number;
	pllTargetMs: number;
	showCase: boolean;
	learnPool: 'all' | 'selected';
	maxLearning: number;
	selected: { oll: string[]; pll: string[] };
}

export const DEFAULT_SETTINGS: Settings = {
	inspection: false,
	inspectionAlerts: true,
	holdMs: 300,
	timerDisplay: 'live',
	theme: 'system',
	activeSession: null,
	crossFace: 'U',
	ollTargetMs: 2500,
	pllTargetMs: 3000,
	showCase: true,
	learnPool: 'all',
	maxLearning: 4,
	selected: { oll: [], pll: [] }
};
