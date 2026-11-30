import type { Settings } from './settings';
import type { Slot } from './cube/f2l';

/** The server answered with an error status (a network failure is a TypeError from fetch instead). */
export class ApiError extends Error {
	constructor(
		message: string,
		readonly status: number
	) {
		super(message);
	}
}

async function req<T>(method: string, url: string, body?: unknown): Promise<T> {
	const res = await fetch(url, {
		method,
		// also on a bodiless DELETE: SvelteKit treats a write without a content type as a form
		// submission and refuses it (403) unless ORIGIN is set, e.g. on http://localhost
		headers: method !== 'GET' ? { 'content-type': 'application/json' } : undefined,
		body: body !== undefined ? JSON.stringify(body) : undefined
	});
	if (!res.ok) throw new ApiError(`${method} ${url} failed: ${res.status}`, res.status);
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
	/** F2L: the slot the case was set up in */
	slot?: Slot;
}
export const fetchScramble = (type = '333', caseId?: string, opts: { randomPll?: boolean; slots?: Slot[] } = {}) =>
	api.get<ScrambleResult>(
		`/api/scramble?type=${type}${caseId ? `&case=${encodeURIComponent(caseId)}` : ''}${opts.randomPll ? '&pll=1' : ''}${
			opts.slots?.length ? `&slots=${opts.slots.join(',')}` : ''
		}`
	);
