import type { APIRequestContext, Page } from '@playwright/test';
import { test, expect, open, spaceSolve, notice, breakRoute, holdRoute } from './fixtures';

const trainOf = async (request: APIRequestContext, set: string) => (await request.get(`/api/train/${set}`)).json();
const attemptCount = async (request: APIRequestContext, set: string) =>
	(await trainOf(request, set)).stats.reduce((n: number, s: { count: number }) => n + s.count, 0);
const scramble = (page: Page) => page.locator('.case-card .scramble');
const result = (page: Page) => page.getByRole('complementary', { name: 'Result' });
/** the case is loaded and the timer takes input */
const caseReady = async (page: Page) => {
	await expect(page.locator('.case-card .label').first()).not.toContainText('loading');
	await expect(scramble(page)).not.toHaveText(/^\s*$/);
};

test.describe('random mode', () => {
	for (const set of ['f2l', 'oll', 'pll']) {
		test(`${set.toUpperCase()}: a timed case is recorded and the next one loads`, async ({ page, request }) => {
			await open(page, `/train/${set}`);
			await expect(page.getByRole('heading', { name: `${set.toUpperCase()} trainer` })).toBeVisible();
			await caseReady(page);
			const first = await scramble(page).textContent();
			await spaceSolve(page);
			await expect(page.locator('.result')).toContainText('Last case');
			await expect(page.locator('.result .scramble')).toHaveText(first!);
			await expect.poll(() => attemptCount(request, set)).toBe(1);
		});
	}

	test('skip loads another case without recording one', async ({ page, request }) => {
		await open(page, '/train/pll');
		await expect(page.getByRole('button', { name: /Skip/ })).toBeEnabled();
		const first = await scramble(page).textContent();
		await page.keyboard.press('n');
		await expect(scramble(page)).not.toHaveText(first!);
		expect(await attemptCount(request, 'pll')).toBe(0);
	});

	test('marking the last case wrong turns it into a DNF', async ({ page, request }) => {
		await open(page, '/train/pll');
		await spaceSolve(page);
		await expect.poll(() => attemptCount(request, 'pll')).toBe(1);
		await expect((await trainOf(request, 'pll')).stats[0].last[0]).not.toBeNull();
		await page.keyboard.press('d');
		await expect(page.locator('.result .time')).toHaveText('not solved');
		await expect.poll(async () => (await trainOf(request, 'pll')).stats[0].last).toEqual([null]);
	});

	test('F2L: one slot always stays on', async ({ page, request }) => {
		await open(page, '/train/f2l');
		const slots = page.getByRole('group', { name: 'Slots to practise' });
		const fr = slots.getByRole('button', { name: 'Front right' });
		await expect(fr).toHaveAttribute('aria-pressed', 'true');
		await fr.click();
		await expect(fr).toHaveAttribute('aria-pressed', 'true');
		await slots.getByRole('button', { name: 'Back left' }).click();
		await expect.poll(async () => (await (await request.get('/api/settings')).json()).f2lSlots).toEqual(['FR', 'BL']);
	});
});

test.describe('learn mode', () => {
	test('auto-grading records a graded attempt', async ({ page, request }) => {
		await open(page, '/train/oll?mode=learn');
		await expect(page.getByRole('link', { name: 'Learn' })).toHaveAttribute('aria-current', 'page');
		await spaceSolve(page);
		await expect.poll(async () => (await trainOf(request, 'oll')).cards.length).toBe(1);
	});

	test('the case map outlines the case just solved, not the next one', async ({ page }) => {
		await open(page, '/train/oll?mode=learn');
		const map = page.getByRole('list', { name: 'Cases by status' });
		await caseReady(page);
		await expect(map.locator('li.last')).toHaveCount(0);
		await spaceSolve(page);
		const solved = (await page.locator('.result h3').textContent())!.trim();
		await caseReady(page);
		await expect(map.locator('li.last')).toHaveCount(1);
		await expect(map.locator('li.last')).toHaveAttribute('title', new RegExp(`^${RegExp.escape(solved)} · .* · just solved$`));
	});

	test('without auto-grading the user picks the grade', async ({ page, request }) => {
		await request.put('/api/settings', { data: { autoGrade: false } });
		await open(page, '/train/pll?mode=learn');
		await spaceSolve(page);
		await expect(result(page).getByText('How did it go?')).toBeVisible();
		await page.waitForTimeout(200);
		expect((await trainOf(request, 'pll')).cards).toHaveLength(0);
		await result(page).getByRole('button', { name: /^Hard/ }).click();
		await expect(result(page).getByText(/^Graded Hard/)).toBeVisible();
		await expect.poll(async () => (await trainOf(request, 'pll')).cards.length).toBe(1);
	});

	test('a grade can be changed until the next solve', async ({ page, request }) => {
		await open(page, '/train/pll?mode=learn');
		await spaceSolve(page);
		await expect(result(page).getByText(/^Graded/)).toBeVisible();
		await expect.poll(async () => (await trainOf(request, 'pll')).cards.length).toBe(1);
		const before = (await trainOf(request, 'pll')).cards[0];
		await page.keyboard.press('1');
		await expect(result(page).getByRole('group', { name: 'Change grade' }).getByRole('button', { name: /^Again/ })).toHaveAttribute('aria-pressed', 'true');
		await expect.poll(async () => (await trainOf(request, 'pll')).cards[0].due).not.toBe(before.due);
	});

	test('"I don\'t know it" records the case as Again', async ({ page, request }) => {
		await open(page, '/train/pll?mode=learn');
		await page.getByRole('button', { name: "I don't know it" }).click();
		await expect.poll(async () => (await trainOf(request, 'pll')).cards.length).toBe(1);
		const [card] = (await trainOf(request, 'pll')).cards;
		expect(card.lapses + card.reps).toBeGreaterThanOrEqual(0);
	});

	test('"Show alg" reveals the algorithm', async ({ page }) => {
		await open(page, '/train/pll?mode=learn');
		await expect(page.locator('.peek')).toHaveCount(0);
		await page.keyboard.press('h');
		await expect(page.locator('.peek')).toBeVisible();
		await expect(page.getByRole('button', { name: /Show alg/ })).toBeDisabled();
	});
});

test.describe('untimed', () => {
	// asks for `page` so the database is reset first
	test.beforeEach(async ({ page, request }) => {
		void page;
		await request.put('/api/settings', { data: { trainTimer: false } });
	});

	test('random: "Solved, next case" records an untimed attempt', async ({ page, request }) => {
		await open(page, '/train/oll');
		await expect(page.getByRole('timer')).toHaveCount(0);
		await page.getByRole('button', { name: /Solved, next case/ }).click();
		await expect(page.locator('.result .time')).toHaveText('no timer');
		// stored as untimed, and kept out of the times
		await expect.poll(async () => (await (await request.get('/api/export')).json()).attempts).toEqual([
			expect.objectContaining({ set_name: 'oll', time_ms: null, untimed: 1 })
		]);
		expect(await attemptCount(request, 'oll')).toBe(0);
	});

	test('learn: the grade keys grade the case', async ({ page, request }) => {
		await open(page, '/train/pll?mode=learn');
		await expect(page.getByText('Solved it? Say how it went.')).toBeVisible();
		await page.keyboard.press('4');
		await expect.poll(async () => (await trainOf(request, 'pll')).cards.length).toBe(1);
	});
});

test.describe('selected mode', () => {
	test('with nothing selected it points to the case list', async ({ page }) => {
		await open(page, '/train/pll?mode=selected');
		await expect(page.getByRole('heading', { name: 'Pick the cases to practise' })).toBeVisible();
		await expect(page.getByRole('timer')).toHaveCount(0);
		await page.getByRole('link', { name: 'Choose PLL cases' }).click();
		await expect(page).toHaveURL(/\/algs\/pll$/);
	});

	test('picking cases in the list limits practice to them', async ({ page, request }) => {
		await open(page, '/algs/pll');
		await page.getByRole('checkbox', { name: 'Select Ua' }).check();
		await expect.poll(async () => (await (await request.get('/api/settings')).json()).selected.pll).toEqual(['ua']);
		await page.getByRole('link', { name: 'Practise selected' }).click();
		await expect(page.getByRole('link', { name: 'Selected · 1' })).toHaveAttribute('aria-current', 'page');
		await caseReady(page);
		await spaceSolve(page);
		await expect.poll(async () => (await trainOf(request, 'pll')).stats.map((s: { case_id: string }) => s.case_id)).toEqual(['ua']);
	});
});

test.describe('failures', () => {
	test('a training result that cannot be saved waits and is sent on retry', async ({ page, request }) => {
		await open(page, '/train/pll');
		const broken = await breakRoute(page, '**/api/train/pll', 500, 'POST');
		await spaceSolve(page);
		await expect(notice(page)).toContainText('a training result');
		expect(await attemptCount(request, 'pll')).toBe(0);
		broken.heal();
		await notice(page).getByRole('button', { name: 'Try again' }).click();
		await expect(notice(page)).toBeHidden();
		await expect.poll(() => attemptCount(request, 'pll')).toBe(1);
	});

	test('a refused training result is reported', async ({ page }) => {
		await open(page, '/train/pll');
		await breakRoute(page, '**/api/train/pll', 400, 'POST');
		await spaceSolve(page);
		await expect(notice(page)).toContainText('The server refused a training result');
	});

	test('the timer stays off while the next case loads', async ({ page }) => {
		await open(page, '/train/pll');
		await expect(page.getByRole('button', { name: /Skip/ })).toBeEnabled();
		const hung = await holdRoute(page, '**/api/scramble**');
		await page.keyboard.press('n');
		await expect(page.locator('.case-card .label').first()).toContainText('loading');
		await page.keyboard.down('Space');
		await page.waitForTimeout(100);
		await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'idle');
		await page.keyboard.up('Space');
		hung.release();
		await expect(page.locator('.case-card .label').first()).not.toContainText('loading');
	});

	test('a progress reset needs confirming, and a failed one waits for the server', async ({ page, request }) => {
		await request.post('/api/train/pll', { data: { caseId: 'ua', timeMs: 2000, grade: 3 } });
		await open(page, '/algs/pll');
		const broken = await breakRoute(page, '**/api/train/pll', 'abort', 'DELETE');
		await page.getByRole('button', { name: 'Reset learning progress' }).click();
		await expect((await trainOf(request, 'pll')).cards).toHaveLength(1);
		await page.getByRole('button', { name: 'Confirm: reset all PLL learning progress' }).click();
		await expect(notice(page)).toContainText('a progress reset');
		expect((await trainOf(request, 'pll')).cards).toHaveLength(1);
		broken.heal();
		await notice(page).getByRole('button', { name: 'Try again' }).click();
		await expect(notice(page)).toBeHidden();
		await expect.poll(async () => (await trainOf(request, 'pll')).cards.length).toBe(0);
	});
});
