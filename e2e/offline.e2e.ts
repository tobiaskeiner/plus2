/**
 * Nothing is lost when the page goes away before the server has a change, and plus2 keeps
 * working with no connection at all (src/lib/sync.svelte.ts, src/service-worker.ts).
 */
import type { APIRequestContext, Page } from '@playwright/test';
import { test, expect, open, spaceSolve, notice, breakRoute } from './fixtures';

const solvesOf = async (request: APIRequestContext) => {
	const sessions = await (await request.get('/api/sessions')).json();
	return (await request.get(`/api/sessions/${sessions[0].id}/solves`)).json();
};
const solveItems = (page: Page) => page.locator('.list ol li');
const outbox = (page: Page) => page.evaluate(() => JSON.parse(localStorage.getItem('plus2.outbox') ?? '[]').length as number);

test.describe('changes kept in the browser', () => {
	test('a solve the server never got is still there after a reload, and is sent then', async ({ page, request }) => {
		await open(page, '/');
		const broken = await breakRoute(page, '**/api/sessions/*/solves', 'abort', 'POST');
		await spaceSolve(page);
		await expect(notice(page)).toContainText('a solve');
		await page.getByLabel('Last solve').getByRole('button', { name: '+2' }).click();
		expect(await outbox(page)).toBe(1);

		// still down after the reload: the solve shows from the browser's copy
		await page.reload({ waitUntil: 'networkidle' });
		await expect(solveItems(page)).toHaveCount(1);
		await expect(notice(page)).toContainText('a solve');
		expect(await solvesOf(request)).toHaveLength(0);

		broken.heal();
		await notice(page).getByRole('button', { name: 'Try again' }).click();
		await expect(notice(page)).toBeHidden();
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		expect((await solvesOf(request))[0].penalty).toBe('+2');
		await expect.poll(() => outbox(page)).toBe(0);
		await expect(solveItems(page)).toHaveCount(1);
	});

	test('a solve sent twice (answer lost, page reloaded) is stored once', async ({ page, request }) => {
		await open(page, '/');
		// the server stores it, but the answer never arrives
		await page.route('**/api/sessions/*/solves', async (route) => {
			if (route.request().method() !== 'POST') return route.fallback();
			await route.fetch();
			return route.abort('connectionfailed');
		});
		await spaceSolve(page);
		await expect(notice(page)).toContainText('a solve');
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		await page.unrouteAll();
		await page.reload({ waitUntil: 'networkidle' });
		await expect.poll(() => outbox(page)).toBe(0);
		expect(await solvesOf(request)).toHaveLength(1);
		await expect(solveItems(page)).toHaveCount(1);
	});

	test('a solve deleted before the server had it is never stored', async ({ page, request }) => {
		await open(page, '/');
		const broken = await breakRoute(page, '**/api/sessions/*/solves', 'abort', 'POST');
		await spaceSolve(page);
		await expect(notice(page)).toContainText('a solve');
		await solveItems(page).first().locator('button').first().click();
		await page.getByRole('dialog').getByRole('button', { name: /Delete/ }).click();
		await expect(solveItems(page)).toHaveCount(0);
		expect(await outbox(page)).toBe(0);
		broken.heal();
		await page.reload({ waitUntil: 'networkidle' });
		await expect(solveItems(page)).toHaveCount(0);
		expect(await solvesOf(request)).toHaveLength(0);
	});

	test('a training result is kept over a reload and stored once', async ({ page, request }) => {
		await open(page, '/train/pll');
		await expect(page.getByRole('button', { name: /Skip/ })).toBeEnabled();
		const broken = await breakRoute(page, '**/api/train/pll', 'abort', 'POST');
		await spaceSolve(page);
		await expect(notice(page)).toContainText('a training result');
		broken.heal();
		await page.reload({ waitUntil: 'networkidle' });
		const count = async () =>
			(await (await request.get('/api/train/pll')).json()).stats.reduce((n: number, s: { count: number }) => n + s.count, 0);
		await expect.poll(count).toBe(1);
		await expect.poll(() => outbox(page)).toBe(0);
	});
});

test.describe('no connection', () => {
	test('opens, times and scrambles offline, and sends the solves once back online', async ({ page, context, request }) => {
		await open(page, '/');
		await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
		// the worker controls the page from the next load on
		await page.reload({ waitUntil: 'networkidle' });
		await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

		await context.setOffline(true);
		await page.reload();
		await expect(page.getByRole('heading', { name: 'Scramble' })).toBeVisible();
		const scramble = page.locator('.scramble');
		await expect(scramble).not.toHaveText(/^\s*$/);
		const first = await scramble.textContent();

		await spaceSolve(page);
		await expect(scramble).not.toHaveText(first!, { timeout: 20_000 });
		await spaceSolve(page);
		await expect(solveItems(page)).toHaveCount(2);
		await expect(notice(page)).toContainText('2 solves');

		// other pages open too
		await page.getByRole('link', { name: 'Cross' }).first().click();
		await expect(page).toHaveURL(/\/cross$/);
		await expect(page.locator('.scramble').first()).not.toHaveText(/^\s*$/, { timeout: 20_000 });

		await context.setOffline(false);
		await expect.poll(async () => (await solvesOf(request)).length, { timeout: 15_000 }).toBe(2);
		await expect.poll(() => outbox(page)).toBe(0);
	});

	test('a subset scramble is made in the browser when the server has none', async ({ page }) => {
		await open(page, '/');
		const broken = await breakRoute(page, '**/api/scramble**', 'abort');
		await page.getByLabel('Scramble type').selectOption('2gen-lu');
		await expect(page.locator('.scramble')).toHaveText(/^[LU]['2]?( [LU]['2]?)+$/, { timeout: 20_000 });
		await page.getByLabel('Scramble type').selectOption('lsll');
		await expect(page.locator('.scramble')).not.toHaveText(/^[LU]['2]?( [LU]['2]?)+$/, { timeout: 20_000 });
		broken.heal();
	});

	test('the app can be installed', async ({ page }) => {
		await open(page, '/');
		const href = await page.locator('link[rel="manifest"]').getAttribute('href');
		const res = await page.request.get(href!);
		expect(res.ok()).toBe(true);
		const m = await res.json();
		expect(m).toMatchObject({ name: 'plus2', display: 'standalone', start_url: '/' });
		for (const icon of m.icons) expect((await page.request.get(icon.src)).headers()['content-type']).toBe('image/png');
	});
});
