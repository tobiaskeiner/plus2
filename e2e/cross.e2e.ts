import type { APIRequestContext } from '@playwright/test';
import { test, expect, open, spaceSolve, notice, breakRoute } from './fixtures';

const crossOf = async (request: APIRequestContext) => (await request.get('/api/cross')).json();
const solutions = (page: import('@playwright/test').Page) => page.getByRole('complementary', { name: 'Optimal solutions' });

test('a timed cross shows the optimal solutions and is saved', async ({ page, request }) => {
	await open(page, '/cross');
	const scramble = await page.locator('.scr .scramble').textContent();
	await spaceSolve(page);
	await expect(solutions(page).getByText('Previous scramble')).toBeVisible();
	await expect(solutions(page).locator('.prev')).toHaveText(scramble!);
	await expect(solutions(page).getByRole('button', { name: /white cross/i })).toBeVisible();
	await expect(page.locator('.scr .scramble')).not.toHaveText(scramble!);
	await expect.poll(async () => (await crossOf(request)).length).toBe(1);
	const [a] = await crossOf(request);
	expect(a).toMatchObject({ scramble, face: 'U' });
	expect(a.time_ms).toBeGreaterThan(0);
	expect(a.optimal).toBeGreaterThanOrEqual(0);
	expect(a.optimal).toBeLessThanOrEqual(8);
});

test('"Show solution" records an attempt without a time, once', async ({ page, request }) => {
	await open(page, '/cross');
	await page.keyboard.press('s');
	await expect(solutions(page).getByText('Previous scramble')).toBeVisible();
	await expect.poll(async () => (await crossOf(request)).length).toBe(1);
	expect((await crossOf(request))[0].time_ms).toBeNull();
});

test('colour neutral compares all six colours', async ({ page, request }) => {
	await open(page, '/cross');
	await page.getByRole('group', { name: 'Cross colour' }).getByRole('button', { name: 'Colour neutral' }).click();
	await expect.poll(async () => (await (await request.get('/api/settings')).json()).crossFace).toBe('all');
	await page.getByRole('button', { name: /Show solution/ }).click();
	await expect(solutions(page).locator('.results > li')).toHaveCount(6);
});

test('a cross attempt that cannot be saved waits and is sent on retry', async ({ page, request }) => {
	await open(page, '/cross');
	const broken = await breakRoute(page, '**/api/cross', 503, 'POST');
	await spaceSolve(page);
	// the solutions are shown even though the save failed
	await expect(solutions(page).getByText('Previous scramble')).toBeVisible();
	await expect(notice(page)).toContainText('a cross attempt');
	broken.heal();
	await notice(page).getByRole('button', { name: 'Try again' }).click();
	await expect(notice(page)).toBeHidden();
	await expect.poll(async () => (await crossOf(request)).length).toBe(1);
});

test('the timer waits while the next scramble cannot load', async ({ page }) => {
	await open(page, '/cross');
	const broken = await breakRoute(page, '**/api/scramble**', 'abort');
	await page.keyboard.press('n');
	await expect(notice(page)).toContainText('the next scramble');
	await expect(page.getByRole('button', { name: /New scramble/ })).toBeDisabled();
	await page.keyboard.down('Space');
	await page.waitForTimeout(100);
	await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'idle');
	await page.keyboard.up('Space');
	broken.heal();
	await notice(page).getByRole('button', { name: 'Try again' }).click();
	await expect(page.getByRole('button', { name: /New scramble/ })).toBeEnabled();
});
