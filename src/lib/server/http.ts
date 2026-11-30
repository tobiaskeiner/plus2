import { error } from '@sveltejs/kit';

/** The request's JSON object, or a 400 when the body is not one. */
export async function readJson(request: Request): Promise<Record<string, unknown>> {
	let b: unknown;
	try {
		b = await request.json();
	} catch (e) {
		// a body over BODY_SIZE_LIMIT fails while it is read: say so instead of "not JSON"
		if ((e as { status?: unknown } | null)?.status === 413) error(413, 'The request is larger than the server accepts.');
		error(400, 'The request is not JSON.');
	}
	if (!b || typeof b !== 'object' || Array.isArray(b)) error(400, 'The request is not a JSON object.');
	return b as Record<string, unknown>;
}

/** A positive integer route parameter, or a 404. */
export function idParam(v: string): number {
	const n = Number(v);
	if (!Number.isSafeInteger(n) || n <= 0) error(404, 'Not found');
	return n;
}

export const isPenalty = (v: unknown): v is 'none' | '+2' | 'dnf' => v === 'none' || v === '+2' || v === 'dnf';

/**
 * When the client says a solve or attempt happened (ms since 1970). It doubles as the
 * write's identity: the client sends it again after a reload, and the server finds the
 * first copy instead of storing a second. Anything implausible: undefined (now).
 */
export function clientTime(v: unknown): number | undefined {
	if (typeof v !== 'number' || !Number.isSafeInteger(v) || v <= 0) return undefined;
	return v > Date.now() + 60_000 ? undefined : v;
}
