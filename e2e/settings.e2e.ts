import { test, expect, open, emptyBackup, notice } from './fixtures';
import type { Page } from '@playwright/test';

const settingsOf = async (request: import('@playwright/test').APIRequestContext) => (await request.get('/api/settings')).json();

/** Pick a file in the hidden import input. */
const chooseFile = (page: Page, name: string, content: string | object) =>
	page.locator('input[type=file]').setInputFiles({
		name,
		mimeType: 'application/json',
		buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content))
	});

const backupWith = (n: number) => {
	const b = emptyBackup({ holdMs: 700 });
	b.sessions = [{ id: 1, name: 'Restored', created_at: 1 }];
	b.solves = Array.from({ length: n }, (_, i) => ({ session_id: 1, time_ms: 10000 + i * 10, penalty: 'none', scramble: 'R U', comment: '', created_at: 1000 + i }));
	return b;
};

test.describe('settings', () => {
	test('changes are saved on the server and survive a reload', async ({ page, request }) => {
		await open(page, '/settings');
		await page.getByRole('checkbox', { name: 'WCA inspection' }).check({ force: true });
		await page.getByRole('group', { name: 'While solving show' }).getByRole('button', { name: 'Seconds' }).click();
		await page.getByLabel('Cross colour').selectOption('Colour neutral');
		await expect(page.getByRole('status').first()).toHaveText('Saved');
		await expect.poll(async () => settingsOf(request)).toMatchObject({ inspection: true, timerDisplay: 'seconds', crossFace: 'all' });

		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.getByRole('checkbox', { name: 'WCA inspection' })).toBeChecked();
		await expect(page.getByRole('group', { name: 'While solving show' }).getByRole('button', { name: 'Seconds' })).toHaveAttribute('aria-pressed', 'true');
	});

	test('the theme switches and is served without a flash', async ({ page, request }) => {
		await open(page, '/settings');
		await page.getByRole('group', { name: 'Theme' }).getByRole('button', { name: 'Dark' }).click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
		await expect.poll(async () => (await settingsOf(request)).theme).toBe('dark');
		const html = await (await request.get('/')).text();
		expect(html).toContain('data-theme-pref="dark"');
		await page.getByRole('button', { name: 'Switch to light mode' }).click();
		await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
	});

	test('a failed settings save is reported, then saved on retry', async ({ page, request }) => {
		await open(page, '/settings');
		let fail = true;
		await page.route('**/api/settings', (r) => (fail && r.request().method() === 'PUT' ? r.fulfill({ status: 502, body: 'bad gateway' }) : r.fallback()));
		await page.getByRole('checkbox', { name: 'WCA inspection' }).check({ force: true });
		await expect(notice(page)).toContainText('your settings');
		fail = false;
		await notice(page).getByRole('button', { name: 'Try again' }).click();
		await expect(notice(page)).toBeHidden();
		await expect.poll(async () => (await settingsOf(request)).inspection).toBe(true);
	});
});

test.describe('backup download', () => {
	test('the download link gives a plus2 backup file', async ({ page }) => {
		await open(page, '/settings');
		const download = page.waitForEvent('download');
		await page.getByRole('link', { name: 'Download backup' }).click();
		const file = await download;
		expect(file.suggestedFilename()).toMatch(/^plus2-backup-\d{4}-\d{2}-\d{2}\.json$/);
		const body = JSON.parse(await (await file.createReadStream()).toArray().then((c) => Buffer.concat(c).toString()));
		expect(body.app).toBe('plus2');
	});
});

test.describe('import', () => {
	test('merging a plus2 backup', async ({ page, request }) => {
		await open(page, '/settings');
		await chooseFile(page, 'backup.json', backupWith(3));
		await expect(page.getByText('plus2 backup with 1 session, 3 solves.')).toBeVisible();
		await page.getByRole('button', { name: 'Import 3 solves' }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Added' })).toHaveText('Added 1 session, 3 solves.');
		// settings are left alone when merging
		expect((await settingsOf(request)).holdMs).toBe(0);

		// the same file again adds nothing
		await chooseFile(page, 'backup.json', backupWith(3));
		await page.getByRole('button', { name: 'Import 3 solves' }).click();
		await expect(page.getByText('Nothing new: every solve in the file is already here.')).toBeVisible();
	});

	test('replacing needs a second click and then restores the backup', async ({ page, request }) => {
		await open(page, '/settings');
		await chooseFile(page, 'backup.json', backupWith(2));
		await page.getByRole('group', { name: 'How to import' }).getByRole('button', { name: 'Replace everything' }).click();
		await page.getByRole('button', { name: 'Replace my data' }).click();
		await expect(page.getByRole('button', { name: 'Yes, replace my data' })).toBeVisible();
		// nothing happened yet
		expect((await (await request.get('/api/sessions')).json())[0].name).toBe('Main');
		await page.getByRole('button', { name: 'Yes, replace my data' }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Restored' })).toContainText(/Restored 1 session, 2 solves\. Your old data is in backups\/.+/);
		expect((await (await request.get('/api/sessions')).json()).map((s: { name: string }) => s.name)).toEqual(['Restored']);
		expect((await settingsOf(request)).holdMs).toBe(700);
	});

	test('cancel leaves the data alone', async ({ page, request }) => {
		await open(page, '/settings');
		await chooseFile(page, 'backup.json', backupWith(2));
		await page.getByRole('button', { name: 'Cancel' }).click();
		await expect(page.getByText('backup.json')).toBeHidden();
		expect((await (await request.get('/api/sessions')).json())[0].name).toBe('Main');
	});

	test('a csTimer export can only be added', async ({ page }) => {
		await open(page, '/settings');
		await chooseFile(page, 'cstimer.txt', { session1: [[[0, 12340], 'R U F', '', 1700000000]], properties: {} });
		await expect(page.getByText(/csTimer export with/)).toBeVisible();
		await expect(page.getByRole('group', { name: 'How to import' })).toHaveCount(0);
		await page.getByRole('button', { name: 'Import 1 solve' }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Added' })).toContainText('1 solve');
	});

	const invalid: [string, string, string | RegExp][] = [
		['notes.json', 'this is not json', 'notes.json is not a JSON file.'],
		['other.json', '{"hello":"world"}', 'The file is not a plus2 backup or a csTimer export.'],
		['list.json', '[1,2,3]', 'The file is not a plus2 backup or a csTimer export.'],
		['future.json', JSON.stringify({ ...emptyBackup(), version: 99 }), /newer plus2 \(format 99\)/],
		[
			'broken.json',
			JSON.stringify({ ...emptyBackup(), sessions: [{ id: 1, name: 'a', created_at: 1 }], solves: [{ session_id: 1, time_ms: -5, penalty: 'none', created_at: 1 }] }),
			'solve 1 has a negative time'
		],
		['empty-cstimer.txt', '{"session1":[]}', 'The csTimer file has no solves.']
	];
	for (const [name, content, message] of invalid) {
		test(`an invalid file is explained and nothing is imported: ${name}`, async ({ page, request }) => {
			await open(page, '/settings');
			await chooseFile(page, name, content);
			await expect(page.locator('.note--error')).toHaveText(message);
			await expect(page.getByRole('button', { name: /^Import|Replace my data/ })).toHaveCount(0);
			expect((await (await request.get('/api/sessions')).json())).toHaveLength(1);
		});
	}

	test('a file too large for the server says how to fix it', async ({ page }) => {
		await open(page, '/settings');
		await chooseFile(page, 'big.json', backupWith(6000));
		await page.getByRole('button', { name: 'Import 6,000 solves' }).click();
		await expect(page.locator('.note--error')).toHaveText('The file is larger than the server accepts. Raise BODY_SIZE_LIMIT.');
		await expect(page.getByRole('button', { name: 'Import 6,000 solves' })).toBeEnabled();
	});

	test('a server error during import is shown and the import can be tried again', async ({ page, request }) => {
		await open(page, '/settings');
		let fail = true;
		await page.route('**/api/import', (r) => (fail ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"message":"Internal Error"}' }) : r.fallback()));
		await chooseFile(page, 'backup.json', backupWith(2));
		await page.getByRole('button', { name: 'Import 2 solves' }).click();
		await expect(page.locator('.note--error')).toHaveText('Internal Error');
		fail = false;
		await page.getByRole('button', { name: 'Import 2 solves' }).click();
		await expect(page.getByRole('status').filter({ hasText: 'Added' })).toBeVisible();
		await expect(page.locator('.note--error')).toHaveCount(0);
		const names = (await (await request.get('/api/sessions')).json()).map((s: { name: string }) => s.name);
		expect(names).toContain('Restored');
	});

	test('an import that cannot reach the server is reported', async ({ page }) => {
		await open(page, '/settings');
		await page.route('**/api/import', (r) => r.abort('connectionfailed'));
		await chooseFile(page, 'backup.json', backupWith(2));
		await page.getByRole('button', { name: 'Import 2 solves' }).click();
		await expect(page.locator('.note--error')).toBeVisible();
		await expect(page.getByRole('button', { name: 'Import 2 solves' })).toBeEnabled();
	});
});
