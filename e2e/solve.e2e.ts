import { test, expect, open, spaceSolve, notice, breakRoute } from './fixtures';

const solvesOf = async (request: import('@playwright/test').APIRequestContext) => {
	const sessions = await (await request.get('/api/sessions')).json();
	return (await request.get(`/api/sessions/${sessions[0].id}/solves`)).json();
};

test.describe('solve timer', () => {
	test('a space-bar solve is timed, listed and saved', async ({ page, request }) => {
		await open(page, '/');
		const firstScramble = await page.locator('.scramble').textContent();
		await expect(page.getByText('No solves in this session yet')).toBeVisible();

		await spaceSolve(page);

		const list = page.locator('.list ol li');
		await expect(list).toHaveCount(1);
		// the next scramble is loaded after a solve
		await expect(page.locator('.scramble')).not.toHaveText(firstScramble!);
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		const [saved] = await solvesOf(request);
		expect(saved.scramble).toBe(firstScramble);
		expect(saved.penalty).toBe('none');
		expect(saved.time_ms).toBeGreaterThan(0);
	});

	test('a subset scramble type is used, saved and kept after a reload', async ({ page, request }) => {
		await open(page, '/');
		const type = page.getByLabel('Scramble type');
		await expect(type).toHaveValue('333');
		await type.selectOption('2gen-ru');
		const scramble = page.locator('.scramble');
		await expect(scramble).toHaveText(/^[RU]['2]?( [RU]['2]?)+$/);
		await expect.poll(async () => (await (await request.get('/api/settings')).json()).scrambleType).toBe('2gen-ru');
		await spaceSolve(page);
		await expect(page.locator('.list ol li')).toHaveCount(1);
		await expect(scramble).toHaveText(/^[RU]['2]?( [RU]['2]?)+$/);
		await page.waitForLoadState('networkidle');
		await page.reload({ waitUntil: 'networkidle' });
		await expect(type).toHaveValue('2gen-ru');
		await expect(scramble).toHaveText(/^[RU]['2]?( [RU]['2]?)+$/);
		await type.selectOption('half');
		await expect(scramble).toHaveText(/^[URFDLB]2( [URFDLB]2)+$/);
	});

	test('the solve survives a reload', async ({ page }) => {
		await open(page, '/');
		await spaceSolve(page);
		await spaceSolve(page);
		await expect(page.locator('.list ol li')).toHaveCount(2);
		await page.waitForLoadState('networkidle');
		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.locator('.list ol li')).toHaveCount(2);
		await expect(page.getByText('2 solves')).toBeVisible();
	});

	test('releasing space before the hold time does not start the timer', async ({ page, request }) => {
		await request.put('/api/settings', { data: { holdMs: 1000 } });
		await open(page, '/');
		const pad = page.getByRole('timer');
		await page.keyboard.down('Space');
		await expect(pad).toHaveAttribute('data-phase', 'holding');
		await page.keyboard.up('Space');
		await expect(pad).toHaveAttribute('data-phase', 'idle');
		await page.waitForTimeout(100);
		expect(await solvesOf(request)).toHaveLength(0);
	});

	test('Escape cancels a hold without recording anything', async ({ page, request }) => {
		await request.put('/api/settings', { data: { holdMs: 1000 } });
		await open(page, '/');
		const pad = page.getByRole('timer');
		await page.keyboard.down('Space');
		await expect(pad).toHaveAttribute('data-phase', 'holding');
		await page.keyboard.press('Escape');
		await expect(pad).toHaveAttribute('data-phase', 'idle');
		await page.keyboard.up('Space');
		await expect(pad).toHaveAttribute('data-phase', 'idle');
		expect(await solvesOf(request)).toHaveLength(0);
	});

	test('space typed into the note field does not start the timer', async ({ page }) => {
		await open(page, '/');
		await spaceSolve(page);
		await page.locator('.list ol li button').first().click();
		const note = page.getByLabel('Note');
		await note.fill('a');
		await note.press('Space');
		await expect(note).toHaveValue('a ');
		await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'stopped');
	});

	test('+2, DNF and delete on the last solve', async ({ page, request }) => {
		await open(page, '/');
		await spaceSolve(page);
		const actions = page.getByLabel('Last solve');
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);

		await actions.getByRole('button', { name: '+2' }).click();
		await expect(actions.getByRole('button', { name: '+2' })).toHaveAttribute('aria-pressed', 'true');
		await expect.poll(async () => (await solvesOf(request))[0].penalty).toBe('+2');

		await actions.getByRole('button', { name: 'DNF' }).click();
		await expect(page.locator('.digits')).toHaveText('DNF');
		await expect.poll(async () => (await solvesOf(request))[0].penalty).toBe('dnf');

		// pressing it again takes the penalty off
		await actions.getByRole('button', { name: 'DNF' }).click();
		await expect.poll(async () => (await solvesOf(request))[0].penalty).toBe('none');

		await actions.getByRole('button', { name: 'Delete' }).click();
		await expect(page.getByText('No solves in this session yet')).toBeVisible();
		await expect.poll(async () => (await solvesOf(request)).length).toBe(0);
	});

	test('a note written in the solve dialog is kept however it is closed', async ({ page, request }) => {
		await open(page, '/');
		await spaceSolve(page);
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);

		await page.locator('.list ol li button').first().click();
		const dialog = page.getByRole('dialog');
		await dialog.getByLabel('Note').fill('lockup on last pair');
		await page.keyboard.press('Escape');
		await expect(dialog).toBeHidden();
		await expect.poll(async () => (await solvesOf(request))[0].comment).toBe('lockup on last pair');

		await page.locator('.list ol li button').first().click();
		await expect(dialog.getByLabel('Note')).toHaveValue('lockup on last pair');
		await dialog.getByLabel('Note').fill('second try');
		await dialog.getByRole('button', { name: 'Close' }).click();
		await expect.poll(async () => (await solvesOf(request))[0].comment).toBe('second try');
	});

	test('deleting from the solve dialog', async ({ page, request }) => {
		await open(page, '/');
		await spaceSolve(page);
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		await page.locator('.list ol li button').first().click();
		await page.getByRole('dialog').getByRole('button', { name: 'Delete' }).click();
		await expect(page.getByRole('dialog')).toBeHidden();
		await expect.poll(async () => (await solvesOf(request)).length).toBe(0);
	});

	test('a solve deleted before the server saved it is removed there too', async ({ page, request }) => {
		await open(page, '/');
		// hold the save back until after the delete
		let release!: () => void;
		const held = new Promise<void>((r) => (release = r));
		await page.route('**/api/sessions/*/solves', async (route) => {
			if (route.request().method() !== 'POST') return route.fallback();
			await held;
			await route.fallback();
		});
		await spaceSolve(page);
		await page.getByLabel('Last solve').getByRole('button', { name: 'Delete' }).click();
		release();
		await expect.poll(async () => (await solvesOf(request)).length).toBe(0);
	});
});

test.describe('inspection', () => {
	test('space starts a 15 second inspection, holding then starts the solve', async ({ page, request }) => {
		await request.put('/api/settings', { data: { inspection: true } });
		await open(page, '/');
		const pad = page.getByRole('timer');
		await page.keyboard.press('Space');
		await expect(pad).toHaveAttribute('data-phase', 'inspecting');
		await expect(page.locator('.digits')).toHaveText(/^1[45]$/);
		await spaceSolve(page);
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		expect((await solvesOf(request))[0].penalty).toBe('none');
	});

	test('running out of inspection time records a DNF', async ({ page, request }) => {
		await request.put('/api/settings', { data: { inspection: true } });
		await page.clock.install();
		await open(page, '/');
		await page.keyboard.press('Space');
		await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'inspecting');
		await page.clock.runFor(18_000);
		await expect(page.getByRole('timer')).toHaveAttribute('data-phase', 'stopped');
		await expect(page.locator('.digits')).toHaveText('DNF');
		await expect.poll(async () => (await solvesOf(request))[0]?.penalty).toBe('dnf');
	});
});

test.describe('sessions', () => {
	test('create, switch, rename and delete a session', async ({ page, request }) => {
		await open(page, '/');
		await spaceSolve(page);
		await expect(page.locator('.list ol li')).toHaveCount(1);

		await page.getByRole('button', { name: 'New session' }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByLabel('Session name').fill('OH');
		await dialog.getByRole('button', { name: 'Create session' }).click();
		await expect(dialog).toBeHidden();
		const select = page.getByRole('combobox', { name: 'Session' });
		await expect(select.locator('option:checked')).toHaveText('OH');
		await expect(page.getByText('No solves in this session yet')).toBeVisible();

		// switching back shows that session's solves
		await select.selectOption({ label: 'Main' });
		await expect(page.locator('.list ol li')).toHaveCount(1);
		await select.selectOption({ label: 'OH' });
		await expect(page.getByText('No solves in this session yet')).toBeVisible();

		// the active session is remembered
		await expect.poll(async () => (await (await request.get('/api/settings')).json()).activeSession).not.toBeNull();
		await page.reload({ waitUntil: 'networkidle' });
		await expect(select.locator('option:checked')).toHaveText('OH');

		await page.getByRole('button', { name: 'Rename or delete session' }).click();
		await dialog.getByLabel('Session name').fill('One-handed');
		await dialog.getByRole('button', { name: 'Save name' }).click();
		await expect(select.locator('option:checked')).toHaveText('One-handed');

		await page.getByRole('button', { name: 'Rename or delete session' }).click();
		await dialog.getByRole('button', { name: 'Delete session' }).click();
		// the first click only asks for confirmation
		await expect(dialog.getByRole('button', { name: 'Delete with all solves' })).toBeVisible();
		await expect.poll(async () => (await (await request.get('/api/sessions')).json()).length).toBe(2);
		await dialog.getByRole('button', { name: 'Delete with all solves' }).click();
		await expect(dialog).toBeHidden();
		await expect(select.locator('option')).toHaveText(['Main']);
		await expect(page.locator('.list ol li')).toHaveCount(1);
	});

	test('an empty session name is not accepted', async ({ page, request }) => {
		await open(page, '/');
		await page.getByRole('button', { name: 'New session' }).click();
		const dialog = page.getByRole('dialog');
		await dialog.getByLabel('Session name').fill('   ');
		await dialog.getByRole('button', { name: 'Create session' }).click();
		await expect(dialog).toBeVisible();
		await dialog.getByRole('button', { name: 'Cancel' }).click();
		await expect(dialog).toBeHidden();
		expect(await (await request.get('/api/sessions')).json()).toHaveLength(1);
	});

	test('the only session cannot be deleted', async ({ page }) => {
		await open(page, '/');
		await page.getByRole('button', { name: 'Rename or delete session' }).click();
		await expect(page.getByRole('dialog').getByRole('button', { name: 'Delete session' })).toBeDisabled();
	});
});

test('a long session lists the newest 50 solves and shows older ones on request', async ({ page, request }) => {
	const { id } = (await (await request.get('/api/sessions')).json())[0];
	for (let i = 0; i < 55; i++) await request.post(`/api/sessions/${id}/solves`, { data: { time_ms: 10_000 + i * 10, created_at: 1_700_000_000_000 + i } });
	await page.goto('/', { waitUntil: 'networkidle' });
	const rows = page.locator('.list ol li');
	await expect(rows).toHaveCount(50);
	await expect(rows.first()).toContainText('55');
	await page.getByRole('button', { name: /Show 5 more/ }).click();
	await expect(rows).toHaveCount(55);
	await expect(page.getByRole('button', { name: /more/ })).toHaveCount(0);
});

test.describe('keyboard shortcuts', () => {
	test('2, D and N change the last solve and the scramble', async ({ page, request }) => {
		await open(page, '/');
		await spaceSolve(page);
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		const actions = page.getByLabel('Last solve');
		await page.keyboard.press('2');
		await expect(actions.getByRole('button', { name: '+2' })).toHaveAttribute('aria-pressed', 'true');
		await expect.poll(async () => (await solvesOf(request))[0].penalty).toBe('+2');
		await page.keyboard.press('d');
		await expect(actions.getByRole('button', { name: 'DNF' })).toHaveAttribute('aria-pressed', 'true');
		await expect.poll(async () => (await solvesOf(request))[0].penalty).toBe('dnf');
		await page.keyboard.press('d');
		await expect.poll(async () => (await solvesOf(request))[0].penalty).toBe('none');

		const scramble = await page.locator('.scramble').textContent();
		await page.keyboard.press('n');
		await expect(page.locator('.scramble')).not.toHaveText(scramble!);
	});

	test('shortcuts do nothing while typing in a field', async ({ page, request }) => {
		await open(page, '/');
		await spaceSolve(page);
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		await page.getByRole('button', { name: /Solve 1:/ }).click();
		await page.getByRole('dialog').getByRole('textbox').fill('d2');
		await page.keyboard.press('Backspace');
		await page.keyboard.press('Escape');
		await expect(page.getByRole('dialog')).toBeHidden();
		await expect(page.locator('.list ol li')).toHaveCount(1);
		expect((await solvesOf(request))[0].penalty).toBe('none');
	});

	test('Backspace deletes the last solve and Z puts it back with its penalty and note', async ({ page, request }) => {
		await open(page, '/');
		await spaceSolve(page);
		await spaceSolve(page);
		await expect.poll(async () => (await solvesOf(request)).length).toBe(2);
		await page.keyboard.press('2');
		await expect.poll(async () => (await solvesOf(request))[1].penalty).toBe('+2');
		const before = (await solvesOf(request))[1];

		await page.keyboard.press('Backspace');
		await expect(page.locator('.list ol li')).toHaveCount(1);
		await expect(page.getByRole('button', { name: /Undo delete/ })).toBeVisible();
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);

		await page.keyboard.press('z');
		await expect(page.locator('.list ol li')).toHaveCount(2);
		await expect(page.getByRole('button', { name: /Undo delete/ })).toBeHidden();
		await expect.poll(async () => (await solvesOf(request)).length).toBe(2);
		const back = (await solvesOf(request))[1];
		expect(back).toMatchObject({ time_ms: before.time_ms, penalty: '+2', scramble: before.scramble, created_at: before.created_at });
		// the one put back is the last solve again
		await page.keyboard.press('d');
		await expect.poll(async () => (await solvesOf(request))[1].penalty).toBe('dnf');
	});

	test('undo after switching sessions puts the solve back in its own session', async ({ page, request }) => {
		await open(page, '/');
		await spaceSolve(page);
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		const [before] = await solvesOf(request);
		const other = await (await request.post('/api/sessions', { data: { name: 'Other' } })).json();
		await request.put('/api/settings', { data: { activeSession: before.session_id } }); // not the newest one
		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.locator('.list ol li')).toHaveCount(1);
		await page.keyboard.press('Backspace');
		await expect.poll(async () => (await solvesOf(request)).length).toBe(0);

		const session = page.getByRole('combobox', { name: 'Session' });
		await session.selectOption(String(other.id));
		await expect(session).toHaveValue(String(other.id));
		await page.getByRole('button', { name: /Undo delete/ }).click();
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		expect((await solvesOf(request))[0]).toMatchObject({ time_ms: before.time_ms, created_at: before.created_at });
		// not in the one shown, and there after switching back
		await expect(page.locator('.list ol li')).toHaveCount(0);
		expect(await (await request.get(`/api/sessions/${other.id}/solves`)).json()).toHaveLength(0);
		await session.selectOption(String(before.session_id));
		await expect(page.locator('.list ol li')).toHaveCount(1);
	});

	test('a solve deleted and put back while offline is there once the server is back', async ({ page, request }) => {
		await open(page, '/');
		await spaceSolve(page);
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		const broken = await breakRoute(page, /\/api\/(sessions\/\d+\/)?solves/, 'abort');
		await page.getByLabel('Last solve').getByRole('button', { name: 'Delete' }).click();
		await expect(notice(page)).toBeVisible();
		await page.getByRole('button', { name: /Undo delete/ }).click();
		await expect(page.locator('.list ol li')).toHaveCount(1);
		broken.heal();
		await notice(page).getByRole('button', { name: 'Try again' }).click();
		await expect(notice(page)).toBeHidden();
		await expect.poll(async () => (await solvesOf(request)).length).toBe(1);
		await page.reload({ waitUntil: 'networkidle' });
		await expect(page.locator('.list ol li')).toHaveCount(1);
	});
});
