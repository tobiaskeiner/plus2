import type { Settings } from './settings';

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
	const res = await fetch(url, {
		method,
		headers: body !== undefined ? { 'content-type': 'application/json' } : undefined,
		body: body !== undefined ? JSON.stringify(body) : undefined
	});
	if (!res.ok) throw new Error(`${method} ${url} failed: ${res.status}`);
	return res.json();
}

export const api = {
	get: <T>(url: string) => req<T>('GET', url),
	post: <T>(url: string, body: unknown) => req<T>('POST', url, body),
	patch: <T>(url: string, body: unknown) => req<T>('PATCH', url, body),
	put: <T>(url: string, body: unknown) => req<T>('PUT', url, body),
	del: <T>(url: string) => req<T>('DELETE', url),
	saveSettings: (patch: Partial<Settings>) => req<Settings>('PUT', '/api/settings', patch)
};

export interface ScrambleResult {
	scramble: string;
	state: string;
}
export const fetchScramble = (type = '333', caseId?: string, randomPll = false) =>
	api.get<ScrambleResult>(
		`/api/scramble?type=${type}${caseId ? `&case=${encodeURIComponent(caseId)}` : ''}${randomPll ? '&pll=1' : ''}`
	);
