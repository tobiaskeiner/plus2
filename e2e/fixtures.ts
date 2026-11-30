import { test as base, expect, type APIRequestContext, type Page, type Route } from '@playwright/test';

export interface Settings {
	[key: string]: unknown;
}

export const emptyBackup = (settings: Settings = {}) => ({
	app: 'plus2',
	version: 1,
	exported_at: 0,
	settings,
	sessions: [] as { id: number; name: string; created_at: number }[],
	solves: [] as Record<string, unknown>[],
	cards: [],
	attempts: [],
	cross_attempts: []
});

/** Settings every test starts with: no hold delay so the timer is quick to drive, and no speech. */
export const BASE_SETTINGS: Settings = { theme: 'light', holdMs: 0, inspectionAlerts: false };

/** Wipe the server's data (a "replace" import of an empty backup) and apply `settings`. */
export async function resetData(request: APIRequestContext, settings: Settings = {}) {
	const res = await request.post('/api/import', { data: { mode: 'replace', data: emptyBackup({ ...BASE_SETTINGS, ...settings }) } });
	expect(res.ok(), await res.text()).toBeTruthy();
}

/** Open a page and wait until the app has started, so key presses reach it. */
export async function open(page: Page, path: string) {
	await page.goto(path, { waitUntil: 'networkidle' });
}

/** Do one timed solve with the space bar and return the time the timer shows. */
export async function spaceSolve(page: Page, ms = 60) {
	const pad = page.getByRole('timer');
	await page.keyboard.down('Space');
	await expect(pad).toHaveAttribute('data-phase', 'ready');
	await page.keyboard.up('Space');
	await expect(pad).toHaveAttribute('data-phase', 'running');
	await page.waitForTimeout(ms);
	await page.keyboard.down('Space');
	await expect(pad).toHaveAttribute('data-phase', 'stopped');
	await page.keyboard.up('Space');
}

/** The app's "waiting for the server" / "refused" notice. */
export const notice = (page: Page) => page.getByRole('alert').filter({ hasText: /Waiting for the server|The server refused/ });

/**
 * Make requests matching `url` (and `method`) fail. `kind`:
 * - 'abort': the connection fails, like being offline
 * - a status code: the server answers with it
 * Returns a function that lets requests through again.
 */
export async function breakRoute(page: Page, url: string | RegExp, kind: 'abort' | number, method?: string) {
	let broken = true;
	const hits: string[] = [];
	await page.route(url, async (route: Route) => {
		const req = route.request();
		if (!broken || (method && req.method() !== method)) return route.fallback();
		hits.push(`${req.method()} ${req.url()}`);
		if (kind === 'abort') return route.abort('connectionfailed');
		return route.fulfill({ status: kind, contentType: 'application/json', body: JSON.stringify({ message: `forced ${kind}` }) });
	});
	return {
		hits,
		heal: () => {
			broken = false;
		}
	};
}

/** Hold requests matching `url` without an answer until `release()`, like a server that hangs. */
export async function holdRoute(page: Page, url: string | RegExp) {
	let release!: () => void;
	const held = new Promise<void>((r) => (release = r));
	await page.route(url, async (route: Route) => {
		await held;
		await route.fallback().catch(() => {}); // the page may have given up on it meanwhile
	});
	return { release };
}

/**
 * `page` starts on a clean database, and fails the test on any uncaught exception in the
 * page: the failure tests must show an error to the user, not crash.
 */
export const test = base.extend({
	page: async ({ page, request }, use) => {
		await resetData(request);
		const errors: string[] = [];
		page.on('pageerror', (e) => errors.push(e.message));
		await use(page);
		expect(errors, 'uncaught errors in the page').toEqual([]);
	}
});

export { expect };
