/**
 * What the user sees when the server can't be reached or refuses a change, and that
 * nothing is lost once it can be reached again (src/lib/sync.svelte.ts).
 */
import type { APIRequestContext } from '@playwright/test';
import { test, expect, open, spaceSolve, notice, breakRoute } from './fixtures';

const solvesOf = async (request: APIRequestContext) => {
	const sessions = await (await request.get('/api/sessions')).json();
	return (await request.get(`/api/sessions/${sessions[0].id}/solves`)).json();
};
const settingsOf = async (request: APIRequestContext) => (await request.get('/api/settings')).json();

test.describe('server unreachable', () => {
	for (const kind of ['abort', 500, 503] as const) {
		test(`a solve is kept and sent again after "Try again" (${kind === 'abort' ? 'connection failed' : `HTTP ${kind}`})`, async ({ page, request }) => {
			await open(page, '/');
			const broken = await breakRoute(page, '**/api/sessions/*/solves', kind, 'POST');

			await spaceSolve(page);
			await expect(notice(page)).toContainText('Waiting for the server');
			await expect(notice(page)).toContainText('a solve');
			// the solve still shows locally
			await expect(page.locator('.list ol li')).toHaveCount(1);
			expect(await solvesOf(request)).toHaveLength(0);

			// still down: trying again keeps the notice
			await notice(page).getByRole('button', { name: 'Try again' }).click();
			await expect.poll(() => broken.hits.length).toBe(2);
			await expect(notice(page)).toContainText('a solve');

			broken.heal();
			await notice(page).getByRole('button', { name: 'Try again' }).click();
			await expect(notice(page)).toBeHidden();
			await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		});
	}

	test('several waiting changes are counted in the notice and all saved', async ({ page, request }) => {
		await open(page, '/');
		const broken = await breakRoute(page, '**/api/sessions/*/solves', 'abort', 'POST');
		await spaceSolve(page);
		await spaceSolve(page);
		await spaceSolve(page);
		await expect(notice(page)).toContainText('3 solves');
		broken.heal();
		await notice(page).getByRole('button', { name: 'Try again' }).click();
		await expect(notice(page)).toBeHidden();
		await expect.poll(async () => (await solvesOf(request)).length).toBe(3);
	});

	test('a penalty given while the solve waits is saved with it', async ({ page, request }) => {
		await open(page, '/');
		const broken = await breakRoute(page, '**/api/sessions/*/solves', 'abort', 'POST');
		await spaceSolve(page);
		await expect(notice(page)).toBeVisible();
		await page.getByLabel('Last solve').getByRole('button', { name: '+2' }).click();
		broken.heal();
		await notice(page).getByRole('button', { name: 'Try again' }).click();
		await expect(notice(page)).toBeHidden();
		await expect.poll(async () => (await solvesOf(request))[0]?.penalty).toBe('+2');
	});

	test('coming back online sends waiting changes without a click', async ({ page, context, request }) => {
		await open(page, '/');
		await context.setOffline(true);
		await spaceSolve(page);
		await expect(notice(page)).toContainText('a solve');
		await context.setOffline(false);
		await expect(notice(page)).toBeHidden();
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
	});

	for (const kind of ['abort', 500] as const) {
		test(`a scramble the server can't give is made in the browser (${kind === 'abort' ? 'connection failed' : `HTTP ${kind}`})`, async ({ page }) => {
			await open(page, '/');
			const before = await page.locator('.scramble').textContent();
			const broken = await breakRoute(page, '**/api/scramble**', kind);
			await page.getByRole('button', { name: 'New scramble' }).click();
			await expect(page.locator('.scramble')).not.toHaveText(before!, { timeout: 20_000 });
			expect(broken.hits.length).toBeGreaterThan(0);
			await expect(notice(page)).toBeHidden();
			await expect(page.getByRole('button', { name: 'New scramble' })).toBeEnabled();
			// a real scramble: 3x3 moves only
			expect(await page.locator('.scramble').textContent()).toMatch(/^([URFDLB][2']? ?){15,}$/);
		});
	}

	test('the trainer needs no server for case scrambles', async ({ page }) => {
		await open(page, '/train/pll');
		await expect(page.getByRole('button', { name: /Skip/ })).toBeEnabled();
		const broken = await breakRoute(page, '**/api/scramble**', 'abort');
		const scramble = page.locator('.case-card .scramble');
		for (let i = 0; i < 3; i++) {
			const before = await scramble.textContent();
			await page.keyboard.press('n');
			await expect(scramble).not.toHaveText(before!);
		}
		expect(broken.hits).toEqual([]);
		await expect(notice(page)).toBeHidden();
	});

	test('a settings change waits and the newest value wins', async ({ page, request }) => {
		await open(page, '/settings');
		const broken = await breakRoute(page, '**/api/settings', 'abort', 'PUT');
		const timer = page.getByRole('group', { name: 'While solving show' });
		await timer.getByRole('button', { name: 'Seconds' }).click();
		await expect(notice(page)).toContainText('your settings');
		await timer.getByRole('button', { name: 'Nothing' }).click();
		// its save goes out a moment later (debounced): let it fail too, or it saves itself once the server is back
		await expect.poll(() => broken.hits.length).toBe(2);
		// one waiting entry, not two
		await expect(notice(page)).toContainText('Waiting for the server: your settings.');
		broken.heal();
		await notice(page).getByRole('button', { name: 'Try again' }).click();
		await expect(notice(page)).toBeHidden();
		await expect.poll(async () => (await settingsOf(request)).timerDisplay).toBe('hidden');
	});

	test('a session switch that fails keeps waiting and then shows the right solves', async ({ page, request }) => {
		const s = await (await request.post('/api/sessions', { data: { name: 'Second' } })).json();
		await request.post(`/api/sessions/${s.id}/solves`, { data: { time_ms: 12340, scramble: 'R U' } });
		await open(page, '/');
		const broken = await breakRoute(page, `**/api/sessions/${s.id}/solves`, 503, 'GET');
		await page.getByRole('combobox', { name: 'Session' }).selectOption({ label: 'Second' });
		await expect(notice(page)).toContainText('a session change');
		broken.heal();
		await notice(page).getByRole('button', { name: 'Try again' }).click();
		await expect(notice(page)).toBeHidden();
		await expect(page.locator('.list ol li')).toHaveCount(1);
		await expect(page.locator('.list')).toContainText('12.34');
	});
});

test.describe('server refuses', () => {
	test('a refused solve is reported, not retried, and can be dismissed', async ({ page, request }) => {
		await open(page, '/');
		const broken = await breakRoute(page, '**/api/sessions/*/solves', 400, 'POST');
		await spaceSolve(page);
		await expect(notice(page)).toContainText('The server refused a solve, so it was not saved.');
		await expect(notice(page).getByRole('button', { name: 'Try again' })).toHaveCount(0);
		await page.waitForTimeout(300);
		expect(broken.hits).toHaveLength(1);
		await notice(page).getByRole('button', { name: 'Dismiss' }).click();
		await expect(notice(page)).toBeHidden();
		expect(await solvesOf(request)).toHaveLength(0);
	});

	test('a solve whose session was deleted elsewhere is refused (404)', async ({ page, request }) => {
		await open(page, '/');
		// another device deletes the session this page is on
		const [main] = await (await request.get('/api/sessions')).json();
		await request.post('/api/sessions', { data: { name: 'Other' } });
		expect((await request.delete(`/api/sessions/${main.id}`, { headers: { 'content-type': 'application/json' } })).ok()).toBe(true);
		await spaceSolve(page);
		await expect(notice(page)).toContainText('The server refused a solve');
	});

	test('a refused note is reported', async ({ page, request }) => {
		await open(page, '/');
		await spaceSolve(page);
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		await breakRoute(page, '**/api/solves/*', 422, 'PATCH');
		await page.locator('.list ol li button').first().click();
		await page.getByRole('dialog').getByLabel('Note').fill('will not save');
		await page.keyboard.press('Escape');
		await expect(notice(page)).toContainText('The server refused a note');
	});
});
