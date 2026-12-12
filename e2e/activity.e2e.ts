import { test, expect, open, spaceSolve, emptyBackup, BASE_SETTINGS } from './fixtures';

const DAY = 86_400_000;

/** Replace the data with one session of the given solves, `ago` days back at noon. */
async function seed(request: import('@playwright/test').APIRequestContext, solves: { ms: number; ago: number; session?: number }[]) {
	const noon = new Date();
	noon.setHours(12, 0, 0, 0);
	const data = emptyBackup(BASE_SETTINGS);
	data.sessions = [
		{ id: 1, name: 'Main', created_at: noon.getTime() - 400 * DAY },
		{ id: 2, name: 'Fresh', created_at: noon.getTime() - 400 * DAY }
	];
	data.solves = solves.map((s, i) => ({
		session_id: s.session ?? 1,
		time_ms: s.ms,
		penalty: 'none',
		scramble: 'R',
		comment: '',
		created_at: noon.getTime() - s.ago * DAY + i * 1000
	}));
	const res = await request.post('/api/import', { data: { mode: 'replace', data } });
	expect(res.ok(), await res.text()).toBeTruthy();
}

test.describe('personal bests', () => {
	test('a solve faster than every session shows a new personal best, and a DNF takes it back', async ({ page, request }) => {
		// the record sits in another session: the active one has none to beat
		await seed(request, [
			{ ms: 60_000, ago: 3 },
			{ ms: 50_000, ago: 3 },
			{ ms: 55_000, ago: 3 },
			{ ms: 90_000, ago: 1, session: 2 },
			{ ms: 95_000, ago: 1, session: 2 }
		]);
		await request.put('/api/settings', { data: { activeSession: 2 } });
		await open(page, '/');
		await spaceSolve(page);

		const toast = page.getByRole('status').filter({ hasText: 'New personal best' });
		await expect(toast).toBeVisible();
		await expect(toast).toContainText('Single');
		await expect(toast).toContainText('beating 50.00');

		await page.getByLabel('Last solve').getByRole('button', { name: 'DNF' }).click();
		await expect(toast).toHaveCount(0);
	});

	test('the first solves of a new database celebrate nothing', async ({ page }) => {
		await open(page, '/');
		await spaceSolve(page);
		// slower than the first: a faster second single would be a record, and is meant to be
		await spaceSolve(page, 400);
		await expect(page.locator('.digits')).not.toHaveText('0.00');
		await expect(page.getByRole('status').filter({ hasText: /best/ })).toHaveCount(0);
	});
});

test.describe('activity page', () => {
	test('shows the streak, the year and the records', async ({ page, request }) => {
		await seed(request, [
			{ ms: 20_000, ago: 2 },
			{ ms: 18_000, ago: 1 },
			{ ms: 19_000, ago: 0 },
			{ ms: 30_000, ago: 40 }
		]);
		await open(page, '/activity');
		await expect(page.getByRole('heading', { name: 'Activity', level: 1 })).toBeVisible();
		const streak = page.locator('.tile', { hasText: 'Current streak' });
		await expect(streak).toContainText('3');
		await expect(streak).toContainText('days');
		await expect(page.getByText('4 days at the cube in the last year')).toBeVisible();
		await expect(page.locator('.tile', { hasText: 'All-time solves' })).toContainText('4');
		await expect(page.locator('.recs__list li', { hasText: 'Single' })).toContainText('18.00');
		await expect(page.locator('.ms__card', { hasText: 'Longest streak' })).toContainText('3 days');

		// the filter narrows the year to one kind
		await page.getByRole('button', { name: 'Training' }).click();
		await expect(page.getByText(/0 days at the cube in the last year/)).toBeVisible();
	});

	test('loads on an empty database without records', async ({ page }) => {
		await open(page, '/activity');
		await expect(page.locator('.tile', { hasText: 'Current streak' })).toContainText('Do a solve to start one');
		await expect(page.locator('.recs__list li', { hasText: 'ao100' })).toContainText('Not set yet');
	});
});
