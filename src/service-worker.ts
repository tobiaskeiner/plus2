/// <reference types="@sveltejs/kit" />
/// <reference no-default-lib="true"/>
/// <reference lib="esnext" />
/// <reference lib="webworker" />

/**
 * Lets plus2 open and keep working without a connection.
 *
 * - The app's own files (scripts, styles, fonts, icons) are cached on install and served
 *   from the cache: they never change within a version.
 * - Pages and their data are fetched from the server first, and the last copy is kept for
 *   when it can't be reached. The main pages are fetched once on install, so they open
 *   offline before you have visited them.
 * - /api is never cached: writes wait in the browser (src/lib/sync.svelte.ts) and 3x3
 *   scrambles are made locally (src/lib/local-scramble.ts) when the server is away. The
 *   trainers' case scrambles are build files (src/lib/cube/pools.ts), cached like the rest.
 */
import { immutable, assets } from '$app/manifest';
import { version } from '$app/env';

const sw = self as unknown as ServiceWorkerGlobalScope;

const ASSETS = `assets-${version}`;
const PAGES = `pages-${version}`;
/** The build's files and the static folder, as absolute paths (plus2 runs at the root). */
const OWN = new Set([...immutable, ...assets].map(({ path }) => '/' + String(path).replace(/^\/+/, '')));
const START_PAGES = ['/', '/cross', '/train/f2l', '/train/oll', '/train/pll', '/activity'];
/** A page that takes longer than this comes from the cache, if there is a copy. */
const PAGE_WAIT_MS = 5000;

/** Only plain same-origin answers are kept: not errors, nor a login redirect of an access proxy. */
const keepable = (res: Response) => res.ok && res.type === 'basic' && !res.redirected;

sw.addEventListener('install', (event) => {
	event.waitUntil(
		(async () => {
			const assets = await caches.open(ASSETS);
			await assets.addAll([...OWN]);
			// best effort: a page that fails now is cached on its first visit instead
			const pages = await caches.open(PAGES);
			await Promise.allSettled(
				START_PAGES.map(async (p) => {
					const res = await fetch(p, { credentials: 'include' });
					if (keepable(res)) await pages.put(p, res);
				})
			);
			await sw.skipWaiting();
		})()
	);
});

sw.addEventListener('activate', (event) => {
	event.waitUntil(
		(async () => {
			// an older version's pages point at its own scripts, which are gone with it
			for (const key of await caches.keys()) if (key !== ASSETS && key !== PAGES) await caches.delete(key);
			await sw.clients.claim();
		})()
	);
});

async function fromNetworkFirst(request: Request): Promise<Response> {
	const cache = await caches.open(PAGES);
	const isData = new URL(request.url).pathname.endsWith('/__data.json');
	const cached = await cache.match(request, { ignoreSearch: isData });
	const network = fetch(request).then(async (res) => {
		if (keepable(res)) await cache.put(request, res.clone());
		return res;
	});
	if (!cached) return network;
	const late = new Promise<Response>((resolve) => setTimeout(() => resolve(cached), PAGE_WAIT_MS));
	return Promise.race([network.catch(() => cached), late]);
}

sw.addEventListener('fetch', (event) => {
	const { request } = event;
	if (request.method !== 'GET') return;
	const url = new URL(request.url);
	if (url.origin !== sw.location.origin || url.pathname.startsWith('/api/')) return;

	if (OWN.has(url.pathname)) {
		event.respondWith(caches.match(url.pathname).then((hit) => hit ?? fetch(request)));
		return;
	}
	if (request.mode === 'navigate' || url.pathname.endsWith('/__data.json')) event.respondWith(fromNetworkFirst(request));
});
