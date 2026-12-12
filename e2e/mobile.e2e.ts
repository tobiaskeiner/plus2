/** Phones: touch-and-hold to start, a tap anywhere to stop (runs in the "phone" project). */
import type { Page, CDPSession, Locator } from '@playwright/test';
import { test, expect, open } from './fixtures';

async function point(l: Locator) {
	const b = (await l.boundingBox())!;
	return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
const touch = (cdp: CDPSession, type: 'touchStart' | 'touchEnd', p: { x: number; y: number }) =>
	cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: p.x, y: p.y }] });

async function touchSolve(page: Page, cdp: CDPSession, stopAt?: Locator) {
	const pad = page.getByRole('timer');
	const at = await point(pad);
	await touch(cdp, 'touchStart', at);
	await expect(pad).toHaveAttribute('data-phase', 'ready');
	await touch(cdp, 'touchEnd', at);
	await expect(pad).toHaveAttribute('data-phase', 'running');
	await page.waitForTimeout(80);
	const stop = stopAt ? await point(stopAt) : at;
	await touch(cdp, 'touchStart', stop);
	await expect(pad).toHaveAttribute('data-phase', 'stopped');
	await touch(cdp, 'touchEnd', stop);
}

test('touch and hold starts the timer, a tap stops it', async ({ page, request }) => {
	await open(page, '/');
	const cdp = await page.context().newCDPSession(page);
	await touchSolve(page, cdp);
	await expect.poll(async () => {
		const [s] = await (await request.get('/api/sessions')).json();
		return (await (await request.get(`/api/sessions/${s.id}/solves`)).json()).length;
	}).toBe(1);
});

test('the tap that stops the timer does not press the button under the finger', async ({ page, request }) => {
	await open(page, '/');
	const cdp = await page.context().newCDPSession(page);
	await touchSolve(page, cdp);
	// the DNF button of the last solve sits where the finger lands
	const dnf = page.getByLabel('Last solve').getByRole('button', { name: 'DNF' });
	await expect(dnf).toBeVisible();
	await touchSolve(page, cdp, dnf);
	await page.waitForTimeout(700);
	await expect(dnf).toHaveAttribute('aria-pressed', 'false');
	const [s] = await (await request.get('/api/sessions')).json();
	const solves = await (await request.get(`/api/sessions/${s.id}/solves`)).json();
	expect(solves.map((x: { penalty: string }) => x.penalty)).toEqual(['none', 'none']);
});

for (const path of ['/', '/cross']) {
	test(`inspection can be cancelled by touch on ${path}`, async ({ page, request }) => {
		await request.put('/api/settings', { data: { inspection: true } });
		await open(page, path);
		const cdp = await page.context().newCDPSession(page);
		const pad = page.getByRole('timer');
		const cancel = page.getByRole('button', { name: 'Cancel inspection' });
		await expect(cancel).toBeHidden();
		const digits = await page.locator('.digits').boundingBox();

		await pad.tap();
		await expect(pad).toHaveAttribute('data-phase', 'inspecting');
		await expect(cancel).toBeVisible();
		expect((await page.locator('.digits').boundingBox())!.y).toBe(digits!.y);
		const at = await point(cancel);
		await page.waitForTimeout(600);
		await cancel.tap();
		await expect(pad).toHaveAttribute('data-phase', 'idle');
		await expect(cancel).toBeHidden();

		// a tap where the button is about to appear starts inspection and does not cancel it
		await page.touchscreen.tap(at.x, at.y);
		await page.waitForTimeout(700);
		await expect(pad).toHaveAttribute('data-phase', 'inspecting');

		// holding the pad still starts the solve
		await touchSolve(page, cdp);
	});
}

test('cancelling inspection records no solve', async ({ page, request }) => {
	await request.put('/api/settings', { data: { inspection: true } });
	await page.clock.install();
	await open(page, '/');
	const pad = page.getByRole('timer');
	await pad.tap();
	await page.clock.runFor(1000);
	await page.getByRole('button', { name: 'Cancel inspection' }).tap();
	await expect(pad).toHaveAttribute('data-phase', 'idle');
	// past the 17 seconds that would have been a DNF
	await page.clock.runFor(18_000);
	await expect(pad).toHaveAttribute('data-phase', 'idle');
	const [s] = await (await request.get('/api/sessions')).json();
	expect(await (await request.get(`/api/sessions/${s.id}/solves`)).json()).toHaveLength(0);
});

test('the menu opens on a phone and navigates', async ({ page }) => {
	await open(page, '/');
	await page.getByRole('button', { name: 'Menu' }).click();
	const sheet = page.locator('#sheet');
	await expect(sheet).toBeVisible();
	await sheet.getByRole('link', { name: 'PLL algorithms' }).click();
	await expect(page).toHaveURL(/\/algs\/pll$/);
	await expect(sheet).toBeHidden();
});

test('a long session name does not make the page wider than the phone', async ({ page, request }) => {
	await request.post('/api/sessions', { data: { name: 'One handed practice with a very long session name' } });
	for (const path of ['/', '/stats', '/cross', '/settings']) {
		await open(page, path);
		// a phone zooms out to fit a page that is too wide, which widens innerWidth too: compare with the screen
		const { scroll, width } = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, width: screen.width }));
		expect(scroll, path).toBeLessThanOrEqual(width);
	}
});

test('the scramble type can be picked by touch without starting the timer, and fits the phone', async ({ page }) => {
	await open(page, '/');
	const cdp = await page.context().newCDPSession(page);
	const type = page.getByLabel('Scramble type');
	const at = await point(type);
	await touch(cdp, 'touchStart', at);
	await page.waitForTimeout(400); // longer than the hold time
	await touch(cdp, 'touchEnd', at);
	await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'idle');
	await type.selectOption('lsll');
	await expect(type).toHaveValue('lsll');
	await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'idle');
	// 16px, or iOS zooms in when it is tapped; nothing wider than the screen
	expect(await type.evaluate((el) => getComputedStyle(el).fontSize)).toBe('16px');
	expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
