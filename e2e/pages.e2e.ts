import { test, expect, open } from './fixtures';

const pages: [string, string | RegExp][] = [
	['/', 'Solve · plus2'],
	['/cross', 'Cross trainer · plus2'],
	['/train/f2l', 'F2L trainer · plus2'],
	['/train/oll', 'OLL trainer · plus2'],
	['/train/pll', 'PLL trainer · plus2'],
	['/train/pll/stats', /PLL/],
	['/algs/f2l', /F2L/],
	['/algs/oll', /OLL/],
	['/algs/pll', /PLL/],
	['/stats', /Stat/],
	['/activity', 'Activity · plus2'],
	['/settings', 'Settings · plus2']
];

for (const [path, title] of pages) {
	test(`${path} loads on an empty database`, async ({ page }) => {
		const res = await page.goto(path, { waitUntil: 'networkidle' });
		expect(res?.status()).toBe(200);
		await expect(page).toHaveTitle(title);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	});
}

for (const path of ['/train/zbll', '/algs/coll', '/train/zbll/stats', '/nope']) {
	test(`${path} is a 404`, async ({ page }) => {
		const res = await page.goto(path);
		expect(res?.status()).toBe(404);
	});
}

test('the main navigation reaches every page', async ({ page }) => {
	await open(page, '/');
	const nav = page.getByRole('navigation', { name: 'Main' }).first();
	for (const [name, url] of [
		['Cross', /\/cross$/],
		['F2L', /\/train\/f2l$/],
		['OLL', /\/train\/oll$/],
		['PLL', /\/train\/pll$/],
		['Stats', /\/stats$/],
		['Activity', /\/activity$/],
		['Solve', /\/$/]
	] as const) {
		await nav.getByRole('link', { name, exact: true }).click();
		await expect(page).toHaveURL(url);
		await expect(nav.getByRole('link', { name, exact: true })).toHaveAttribute('aria-current', 'page');
	}
});

test('stats show the solves of the chosen session', async ({ page, request }) => {
	const [main] = await (await request.get('/api/sessions')).json();
	for (const t of [10000, 11000, 12000, 13000, 14000])
		await request.post(`/api/sessions/${main.id}/solves`, { data: { time_ms: t, scramble: 'R' } });
	await open(page, '/stats');
	await expect(page.getByText('5 solves').first()).toBeVisible();
	const empty = await (await request.post('/api/sessions', { data: { name: 'Empty' } })).json();
	await open(page, `/stats?session=${empty.id}`);
	await expect(page.getByText('5 solves')).toHaveCount(0);
});

test('stats for an unknown session fall back to an existing one', async ({ page }) => {
	const res = await page.goto('/stats?session=999999', { waitUntil: 'networkidle' });
	expect(res?.status()).toBe(200);
	await expect(page.getByRole('heading', { name: 'Statistics' })).toBeVisible();
});

test('the page still works when the active session in the settings is gone', async ({ page, request }) => {
	await request.put('/api/settings', { data: { activeSession: 999999 } });
	const res = await page.goto('/', { waitUntil: 'networkidle' });
	expect(res?.status()).toBe(200);
	await expect(page.getByRole('combobox', { name: 'Session' }).locator('option:checked')).toHaveText('Main');
});

test('unreadable stored settings fall back to the defaults', async ({ page, request }) => {
	// a backup can only carry settings through cleanSettings, so garbage values are dropped
	await request.put('/api/settings', { data: { holdMs: 'abc', theme: 42, timerDisplay: null } });
	const res = await page.goto('/settings', { waitUntil: 'networkidle' });
	expect(res?.status()).toBe(200);
	await expect(page.getByRole('group', { name: 'While solving show' }).getByRole('button', { name: 'Live time' })).toHaveAttribute('aria-pressed', 'true');
});
