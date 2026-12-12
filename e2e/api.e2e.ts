/**
 * The JSON API on its own: what it accepts, and that it answers bad input with a 4xx
 * (never a 500 or a stored half-record).
 */
import { test, expect, resetData, emptyBackup } from './fixtures';
import type { APIRequestContext } from '@playwright/test';

const JSON_HEADERS = { 'content-type': 'application/json' };
const del = (request: APIRequestContext, url: string) => request.delete(url, { headers: JSON_HEADERS });
const mainSession = async (request: APIRequestContext) => (await (await request.get('/api/sessions')).json())[0];

test.beforeEach(async ({ request }) => resetData(request));

test('health', async ({ request }) => {
	const res = await request.get('/api/health');
	expect(res.status()).toBe(200);
	expect(await res.json()).toEqual({ ok: true });
});

test.describe('request bodies', () => {
	const writes: [string, string][] = [
		['POST', '/api/sessions'],
		['PATCH', '/api/sessions/1'],
		['POST', '/api/sessions/{sid}/solves'],
		['PATCH', '/api/solves/1'],
		['PUT', '/api/settings'],
		['POST', '/api/cross'],
		['POST', '/api/train/oll'],
		['PATCH', '/api/train/oll'],
		['POST', '/api/import']
	];
	for (const [method, url] of writes) {
		test(`${method} ${url} answers 400 to a body that is not JSON or not an object`, async ({ request }) => {
			const sid = (await mainSession(request)).id;
			for (const data of ['{not json', '[1,2]', 'null', '"text"']) {
				const res = await request.fetch(url.replace('{sid}', String(sid)), { method, headers: JSON_HEADERS, data });
				expect(res.status(), `${method} ${url} with ${data}`).toBe(400);
			}
		});
	}
});

test.describe('sessions', () => {
	test('create, rename, list and delete', async ({ request }) => {
		await mainSession(request);
		const created = await (await request.post('/api/sessions', { data: { name: '  OH  ' } })).json();
		expect(created.name).toBe('  OH  '.slice(0, 60));
		const renamed = await request.patch(`/api/sessions/${created.id}`, { data: { name: ' One-handed ' } });
		expect(renamed.ok()).toBe(true);
		let list = await (await request.get('/api/sessions')).json();
		expect(list.map((s: { name: string }) => s.name)).toEqual(['Main', 'One-handed']);
		expect((await del(request, `/api/sessions/${created.id}`)).ok()).toBe(true);
		list = await (await request.get('/api/sessions')).json();
		expect(list).toHaveLength(1);
	});

	test('a missing name falls back to "Session" and long names are cut', async ({ request }) => {
		expect((await (await request.post('/api/sessions', { data: {} })).json()).name).toBe('Session');
		expect((await (await request.post('/api/sessions', { data: { name: 'x'.repeat(200) } })).json()).name).toHaveLength(60);
	});

	test('rename needs a non-empty name', async ({ request }) => {
		const { id } = await mainSession(request);
		for (const name of ['', '   ', 42, null]) {
			expect((await request.patch(`/api/sessions/${id}`, { data: { name } })).status(), String(name)).toBe(400);
		}
		expect((await mainSession(request)).name).toBe('Main');
	});

	test('bad ids are 404', async ({ request }) => {
		for (const id of ['0', '-1', '1.5', 'abc', '99999999999999999999']) {
			expect((await request.patch(`/api/sessions/${id}`, { data: { name: 'x' } })).status(), id).toBe(404);
			expect((await del(request, `/api/sessions/${id}`)).status(), id).toBe(404);
			expect((await request.get(`/api/sessions/${id}/solves`)).status(), id).toBe(404);
		}
	});

	test('deleting the last session leaves a fresh one', async ({ request }) => {
		const { id } = await mainSession(request);
		await del(request, `/api/sessions/${id}`);
		const list = await (await request.get('/api/sessions')).json();
		expect(list).toHaveLength(1);
		expect(list[0].id).not.toBe(id);
	});
});

test.describe('solves', () => {
	test('add, update and delete', async ({ request }) => {
		const { id: sid } = await mainSession(request);
		const s = await (await request.post(`/api/sessions/${sid}/solves`, { data: { time_ms: 9876, penalty: '+2', scramble: "R U R'" } })).json();
		expect(s).toMatchObject({ session_id: sid, time_ms: 9876, penalty: '+2', scramble: "R U R'" });
		await request.patch(`/api/solves/${s.id}`, { data: { penalty: 'dnf', comment: 'pop' } });
		let [row] = await (await request.get(`/api/sessions/${sid}/solves`)).json();
		expect(row).toMatchObject({ penalty: 'dnf', comment: 'pop' });
		expect((await del(request, `/api/solves/${s.id}`)).ok()).toBe(true);
		expect(await (await request.get(`/api/sessions/${sid}/solves`)).json()).toEqual([]);
		[row] = await (await request.get(`/api/sessions/${sid}/solves`)).json();
		expect(row).toBeUndefined();
	});

	test('a solve needs a finite, non-negative time', async ({ request }) => {
		const { id: sid } = await mainSession(request);
		for (const time_ms of [undefined, null, '1000', -1, 'NaN']) {
			const res = await request.post(`/api/sessions/${sid}/solves`, { data: { time_ms, scramble: 'R' } });
			expect(res.status(), String(time_ms)).toBe(400);
		}
		// 1e999 is Infinity once parsed
		const inf = await request.fetch(`/api/sessions/${sid}/solves`, { method: 'POST', headers: JSON_HEADERS, data: '{"time_ms":1e999}' });
		expect(inf.status()).toBe(400);
		expect(await (await request.get(`/api/sessions/${sid}/solves`)).json()).toEqual([]);
	});

	test('an unknown penalty is stored as none, and a long scramble or note is cut', async ({ request }) => {
		const { id: sid } = await mainSession(request);
		const s = await (await request.post(`/api/sessions/${sid}/solves`, { data: { time_ms: 1, penalty: 'bogus', scramble: 'R '.repeat(2000) } })).json();
		expect(s.penalty).toBe('none');
		expect(s.scramble.length).toBe(2000);
		await request.patch(`/api/solves/${s.id}`, { data: { penalty: 'bogus', comment: 'x'.repeat(900) } });
		const [row] = await (await request.get(`/api/sessions/${sid}/solves`)).json();
		expect(row.penalty).toBe('none');
		expect(row.comment).toHaveLength(500);
	});

	test('a solve for a session that does not exist is 404', async ({ request }) => {
		expect((await request.post('/api/sessions/424242/solves', { data: { time_ms: 1000 } })).status()).toBe(404);
	});

	test('bad solve ids are 404', async ({ request }) => {
		for (const id of ['0', 'x', '-3']) {
			expect((await request.patch(`/api/solves/${id}`, { data: { penalty: 'dnf' } })).status(), id).toBe(404);
			expect((await del(request, `/api/solves/${id}`)).status(), id).toBe(404);
		}
	});
});

test.describe('settings', () => {
	test('known settings of the right type are saved, everything else is ignored', async ({ request }) => {
		const res = await request.put('/api/settings', {
			data: { holdMs: 550, theme: 'dark', timerDisplay: 'sparkles', inspection: 'yes', evil: '<script>', maxLearning: 'NaN', f2lSlots: ['FL', 'XX'] }
		});
		expect(res.ok()).toBe(true);
		const s = await (await request.get('/api/settings')).json();
		expect(s).toMatchObject({ holdMs: 550, theme: 'dark', timerDisplay: 'live', inspection: false, f2lSlots: ['FL'] });
		expect(s).not.toHaveProperty('evil');
		expect(typeof s.maxLearning).toBe('number');
	});
});

test.describe('scrambles', () => {
	test('a random 3x3 scramble', async ({ request }) => {
		const r = await (await request.get('/api/scramble')).json();
		expect(r.scramble).toMatch(/^([URFDLB]['2]? ?)+$/);
		expect(r.state).toHaveLength(54);
	});

	test('a case scramble', async ({ request }) => {
		const r = await (await request.get('/api/scramble?type=pll&case=ua')).json();
		expect(r.scramble.length).toBeGreaterThan(0);
	});

	test('subset scrambles stay in their moves', async ({ request }) => {
		const ru = await (await request.get('/api/scramble?type=2gen-ru')).json();
		expect(ru.scramble).toMatch(/^[RU]['2]?( [RU]['2]?)+$/);
		expect(ru.state).toHaveLength(54);
		const half = await (await request.get('/api/scramble?type=half')).json();
		expect(half.scramble).toMatch(/^[URFDLB]2( [URFDLB]2)+$/);
		const lsll = await (await request.get('/api/scramble?type=lsll')).json();
		expect(lsll.scramble.length).toBeGreaterThan(0);
	});

	test('bad scramble requests', async ({ request }) => {
		expect((await request.get('/api/scramble?type=444')).status()).toBe(400);
		expect((await request.get('/api/scramble?type=2gen-xy')).status()).toBe(400);
		expect((await request.get('/api/scramble?type=pll')).status()).toBe(400);
		expect((await request.get('/api/scramble?type=pll&case=nope')).status()).toBe(404);
		expect((await request.get('/api/scramble?type=oll&case=ua')).status()).toBe(404);
	});
});

test.describe('trainer', () => {
	test('a graded attempt schedules the case and can be amended', async ({ request }) => {
		const a = await (await request.post('/api/train/pll', { data: { caseId: 'ua', mode: 'learn', timeMs: 2500, grade: 3 } })).json();
		expect(a.card).toMatchObject({ case_id: 'ua' });
		expect(a.stats).toMatchObject({ case_id: 'ua' });
		const amended = await request.patch('/api/train/pll', { data: { id: a.id, dnf: true, grade: 1 } });
		expect(amended.ok()).toBe(true);
		const { cards } = await (await request.get('/api/train/pll')).json();
		expect(cards).toHaveLength(1);
	});

	test('unknown sets are 404 and unknown cases 400', async ({ request }) => {
		expect((await request.get('/api/train/zbll')).status()).toBe(404);
		expect((await request.post('/api/train/zbll', { data: { caseId: 'ua' } })).status()).toBe(404);
		expect((await del(request, '/api/train/zbll')).status()).toBe(404);
		for (const caseId of [undefined, '', 'nope', 42, 'anti-sune']) {
			expect((await request.post('/api/train/pll', { data: { caseId } })).status(), String(caseId)).toBe(400);
		}
	});

	test('a bad time or grade is not stored as one', async ({ request }) => {
		const a = await (await request.post('/api/train/pll', { data: { caseId: 'ua', timeMs: -5, grade: 7, mode: 'evil' } })).json();
		expect(a.card).toBeNull();
		const { stats } = await (await request.get('/api/train/pll')).json();
		expect(stats[0]).toMatchObject({ case_id: 'ua' });
	});

	test('only the newest attempt of a case can be changed', async ({ request }) => {
		const first = await (await request.post('/api/train/pll', { data: { caseId: 'ua', timeMs: 2000, grade: 3 } })).json();
		await request.post('/api/train/pll', { data: { caseId: 'ua', timeMs: 2100, grade: 3 } });
		expect((await request.patch('/api/train/pll', { data: { id: first.id, dnf: true } })).status()).toBe(409);
	});

	test('amending an attempt that does not exist, or of another set, is 404', async ({ request }) => {
		expect((await request.patch('/api/train/pll', { data: { id: 999999, dnf: true } })).status()).toBe(404);
		expect((await request.patch('/api/train/pll', { data: { id: 'x' } })).status()).toBe(404);
		const a = await (await request.post('/api/train/pll', { data: { caseId: 'ua', timeMs: 2000 } })).json();
		expect((await request.patch('/api/train/oll', { data: { id: a.id, dnf: true } })).status()).toBe(404);
	});

	test('resetting progress', async ({ request }) => {
		await request.post('/api/train/pll', { data: { caseId: 'ua', timeMs: 2000, grade: 3 } });
		expect((await del(request, '/api/train/pll')).ok()).toBe(true);
		expect((await (await request.get('/api/train/pll')).json()).cards).toEqual([]);
	});
});

test.describe('cross attempts', () => {
	test('stored and listed', async ({ request }) => {
		const a = await (await request.post('/api/cross', { data: { face: 'D', scramble: 'R U', optimal: 4, time_ms: 3000 } })).json();
		expect(a).toMatchObject({ face: 'D', optimal: 4, time_ms: 3000 });
		const list = await (await request.get('/api/cross')).json();
		expect(list).toHaveLength(1);
	});

	test('a scramble and a whole optimal move count are required', async ({ request }) => {
		for (const data of [{}, { scramble: 'R', optimal: 'four' }, { scramble: 1, optimal: 4 }, { scramble: 'R', optimal: 4.5 }]) {
			expect((await request.post('/api/cross', { data })).status(), JSON.stringify(data)).toBe(400);
		}
		expect(await (await request.get('/api/cross')).json()).toEqual([]);
	});

	test('a time that is not a number is stored as none', async ({ request }) => {
		const a = await (await request.post('/api/cross', { data: { face: 'D', scramble: 'R', optimal: 1, time_ms: 'fast' } })).json();
		expect(a.time_ms).toBeNull();
	});
});

test.describe('import and export', () => {
	test('export is a downloadable plus2 backup', async ({ request }) => {
		const res = await request.get('/api/export');
		expect(res.headers()['content-disposition']).toMatch(/attachment; filename="plus2-backup-\d{4}-\d{2}-\d{2}\.json"/);
		const b = await res.json();
		expect(b).toMatchObject({ app: 'plus2', version: 1 });
	});

	test('export then replace-import restores the same data', async ({ request }) => {
		const { id: sid } = await mainSession(request);
		await request.post(`/api/sessions/${sid}/solves`, { data: { time_ms: 11110, scramble: 'R U' } });
		await request.post('/api/train/pll', { data: { caseId: 'ua', timeMs: 2000, grade: 3 } });
		const backup = await (await request.get('/api/export')).json();
		await resetData(request);
		const res = await request.post('/api/import', { data: { mode: 'replace', data: backup } });
		expect(res.ok()).toBe(true);
		expect((await res.json()).savedAs).toMatch(/before-restore/);
		const again = await (await request.get('/api/export')).json();
		expect(again.solves).toEqual(backup.solves);
		expect(again.attempts).toHaveLength(1);
	});

	test('merging the same backup twice adds nothing the second time', async ({ request }) => {
		const b = emptyBackup();
		b.sessions = [{ id: 7, name: 'Imported', created_at: 1 }];
		b.solves = [{ session_id: 7, time_ms: 8000, penalty: 'none', scramble: 'R', comment: '', created_at: 2 }];
		const first = await (await request.post('/api/import', { data: { mode: 'merge', data: b } })).json();
		expect(first.added.solves).toBe(1);
		const second = await (await request.post('/api/import', { data: { mode: 'merge', data: b } })).json();
		expect(second.added.solves).toBe(0);
	});

	test('a bad mode is refused', async ({ request }) => {
		for (const mode of [undefined, 'overwrite', 1]) {
			expect((await request.post('/api/import', { data: { mode, data: emptyBackup() } })).status(), String(mode)).toBe(400);
		}
	});

	test('broken backups are refused with a reason and change nothing', async ({ request }) => {
		const { id: sid } = await mainSession(request);
		await request.post(`/api/sessions/${sid}/solves`, { data: { time_ms: 5000 } });
		const bad: [unknown, RegExp][] = [
			[null, /not a plus2 backup or a csTimer export/],
			[{ hello: 'world' }, /not a plus2 backup or a csTimer export/],
			[{ ...emptyBackup(), version: 99 }, /newer plus2/],
			[{ ...emptyBackup(), sessions: 'many' }, /sessions is not a list/],
			[{ ...emptyBackup(), sessions: [{ id: 1, name: 'a', created_at: 1 }, { id: 1, name: 'b', created_at: 1 }] }, /share an id/],
			[{ ...emptyBackup(), solves: [{ session_id: 5, time_ms: 1, penalty: 'none', created_at: 1 }] }, /not in the file/],
			[
				{ ...emptyBackup(), sessions: [{ id: 1, name: 'a', created_at: 1 }], solves: [{ session_id: 1, time_ms: -1, penalty: 'none', created_at: 1 }] },
				/negative time/
			],
			[
				{ ...emptyBackup(), sessions: [{ id: 1, name: 'a', created_at: 1 }], solves: [{ session_id: 1, time_ms: 1, penalty: 'x', created_at: 1 }] },
				/unknown penalty/
			]
		];
		for (const [data, message] of bad) {
			for (const mode of ['merge', 'replace']) {
				const res = await request.post('/api/import', { data: { mode, data } });
				expect(res.status(), JSON.stringify(data)).toBe(400);
				expect((await res.json()).message).toMatch(message);
			}
		}
		const solves = await (await request.get(`/api/sessions/${sid}/solves`)).json();
		expect(solves).toHaveLength(1);
	});

	test('a csTimer export can be merged but cannot replace', async ({ request }) => {
		const cstimer = { session1: [[[0, 12340], 'R U F', '', 1700000000]], properties: { sessionData: JSON.stringify({ 1: { name: 'cs' } }) } };
		const replace = await request.post('/api/import', { data: { mode: 'replace', data: cstimer } });
		expect(replace.status()).toBe(400);
		expect((await replace.json()).message).toMatch(/Only a plus2 backup can replace/);
		const merge = await request.post('/api/import', { data: { mode: 'merge', data: cstimer } });
		expect(merge.ok(), await merge.text()).toBe(true);
		expect((await merge.json()).added.solves).toBe(1);
	});

	test('a body over the size limit is refused with 413', async ({ request }) => {
		const b = emptyBackup();
		b.sessions = [{ id: 1, name: 'big', created_at: 1 }];
		b.solves = Array.from({ length: 6000 }, (_, i) => ({ session_id: 1, time_ms: 10000 + i, penalty: 'none', scramble: "R U R' U' F2 L2 D B'", comment: '', created_at: i }));
		const res = await request.post('/api/import', { data: { mode: 'merge', data: b } });
		expect(res.status()).toBe(413);
		expect((await res.json()).message).toMatch(/larger than the server accepts/);
	});
});
