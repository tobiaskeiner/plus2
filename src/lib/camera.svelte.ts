/**
 * The webcam helper (`cubevision serve`) on this computer: it films each solve and answers its moves and
 * splits. Kept per browser, not on the server: only the computer with the camera and the GPU runs it.
 */
import { parseAnalysis, type SolveAnalysis } from './analysis';

const KEY = 'plus2.camera';
export const DEFAULT_HELPER = 'http://localhost:4731';

export type CameraStatus = 'off' | 'connecting' | 'ready' | 'error';

export const camera = $state({
	enabled: false,
	/** the live camera shown on the Solve page */
	preview: true,
	url: DEFAULT_HELPER,
	status: 'off' as CameraStatus,
	error: '',
	device: ''
});

export function loadCamera() {
	try {
		const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}');
		camera.enabled = saved.enabled === true;
		camera.preview = saved.preview !== false;
		camera.url = typeof saved.url === 'string' && saved.url ? saved.url : DEFAULT_HELPER;
	} catch {
		/* a broken entry: the defaults */
	}
}

export function setCamera(patch: { enabled?: boolean; preview?: boolean; url?: string }) {
	Object.assign(camera, patch);
	if (!camera.enabled) {
		camera.status = 'off';
		camera.error = '';
	}
	localStorage.setItem(KEY, JSON.stringify({ enabled: camera.enabled, preview: camera.preview, url: camera.url }));
}

async function call<T>(method: 'GET' | 'POST', path: string, body?: unknown, timeoutMs = 8000): Promise<T> {
	const ctl = new AbortController();
	const timer = setTimeout(() => ctl.abort(), timeoutMs);
	try {
		const res = await fetch(camera.url.replace(/\/+$/, '') + path, {
			method,
			headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
			body: body !== undefined ? JSON.stringify(body) : undefined,
			signal: ctl.signal
		});
		const data = await res.json().catch(() => ({}));
		if (!res.ok) throw new Error(data.error ?? `The camera helper answered ${res.status}.`);
		return data as T;
	} catch (e) {
		if (e instanceof DOMException && e.name === 'AbortError') throw new Error('The camera helper did not answer in time.');
		if (e instanceof TypeError) throw new Error(`No camera helper at ${camera.url}. Is cubevision serve running, and does it allow this page's address?`);
		throw e;
	} finally {
		clearTimeout(timer);
	}
}

function fail(e: unknown) {
	camera.status = 'error';
	camera.error = e instanceof Error ? e.message : String(e);
}

let armedFor = '';
let started = false;

/** Opens the camera for this scramble's solve (`force`: even while filming is off, to look through it) */
export async function arm(scramble: string, force = false) {
	if ((!camera.enabled && !force) || !scramble) return;
	armedFor = scramble;
	camera.status = 'connecting';
	try {
		await call('POST', '/arm', { scramble });
		const s = await call<{ device: string }>('GET', '/status');
		if (armedFor !== scramble || (!camera.enabled && !force)) return;
		camera.device = s.device;
		camera.status = 'ready';
		camera.error = '';
	} catch (e) {
		if (armedFor === scramble) fail(e);
	}
}

/** The solve started: sent at once, the helper times it on arrival */
export function startSolve() {
	started = false;
	if (!camera.enabled || camera.status !== 'ready') return;
	started = true;
	call('POST', '/start').catch((e) => {
		started = false;
		fail(e);
	});
}

/**
 * The solve stopped: its analysis, once the helper has decoded it. null when no solve was filmed. Rejects
 * with the helper's reason when the moves could not be read.
 */
export function stopSolve(): Promise<SolveAnalysis> | null {
	if (!started) return null;
	started = false;
	return call<unknown>('POST', '/stop', undefined, 120_000).then((raw) => {
		const a = parseAnalysis(raw);
		if (!a) throw new Error('The camera helper answered something that is not an analysis.');
		return a;
	});
}

/** A solve that did not count (inspection ran out, the timer was reset) */
export function cancelSolve() {
	if (!started) return;
	started = false;
	call('POST', '/cancel').catch(() => {});
}

/** The camera live (MJPEG); `attempt` makes a new address to ask again after the stream ended */
export const streamUrl = (attempt = 0) => `${camera.url.replace(/\/+$/, '')}/stream.mjpg?n=${attempt}`;
