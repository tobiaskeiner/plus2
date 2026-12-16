<script lang="ts">
	import '../app.css';
	import favicon from '#lib/assets/favicon.svg';
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { onNavigate } from '$app/navigation';
	import { reduced } from '#lib/motion.ts';
	import { settings, initSettings, updateSettings } from '#lib/state.svelte.ts';
	import SyncNotice from '#lib/components/SyncNotice.svelte';
	import type { LayoutProps } from './$types';

	let { children, data }: LayoutProps = $props();
	// svelte-ignore state_referenced_locally
	initSettings(data.settings);

	let menuOpen = $state(false);
	let systemDark = $state(typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches);

	const links = [
		{ href: '/', label: 'Solve', match: (p: string) => p === '/' },
		{ href: '/cross', label: 'Cross', match: (p: string) => p.startsWith('/cross') },
		{ href: '/train/f2l', label: 'F2L', match: (p: string) => p.startsWith('/train/f2l') || p.startsWith('/algs/f2l') },
		{ href: '/train/oll', label: 'OLL', match: (p: string) => p.startsWith('/train/oll') || p.startsWith('/algs/oll') },
		{ href: '/train/pll', label: 'PLL', match: (p: string) => p.startsWith('/train/pll') || p.startsWith('/algs/pll') },
		{ href: '/stats', label: 'Stats', match: (p: string) => p.startsWith('/stats') },
		{ href: '/activity', label: 'Activity', match: (p: string) => p.startsWith('/activity') }
	];

	const dark = $derived(settings.theme === 'dark' || (settings.theme === 'system' && systemDark));

	$effect(() => {
		document.documentElement.dataset.theme = dark ? 'dark' : 'light';
	});

	onMount(() => {
		const mq = matchMedia('(prefers-color-scheme: dark)');
		systemDark = mq.matches;
		const on = () => (systemDark = mq.matches);
		mq.addEventListener('change', on);
		return () => mq.removeEventListener('change', on);
	});

	// between pages: the old one fades out, the new one fades in under the header, and the bar under the
	// current nav word travels to the new one (app.css, view transitions)
	onNavigate((nav) => {
		if (!document.startViewTransition || reduced()) return;
		if (nav.from?.url.pathname === nav.to?.url.pathname) return;
		return new Promise((resolve) => {
			document.startViewTransition(async () => {
				resolve();
				await nav.complete;
			});
		});
	});

	function toggleTheme() {
		updateSettings({ theme: dark ? 'light' : 'dark' });
	}

	$effect(() => {
		page.url.pathname;
		menuOpen = false;
	});
</script>

<svelte:head>
	<link rel="icon" href={favicon} />
	<meta name="theme-color" content={dark ? '#1f1e19' : '#dfdedb'} />
	<meta name="description" content="plus2: a self-hosted speedcubing timer with F2L, OLL, PLL and cross trainers." />
</svelte:head>

<header class="nav fade-when-timing">
	<div class="wrap nav__row">
		<a class="skip-link" href="#main">Skip to content</a>
		<a class="brand" href="/" aria-label="plus2, solve timer">
			<svg viewBox="0 0 32 32" width="22" height="22" aria-hidden="true">
				<g fill="currentColor">
					<rect x="2" y="2" width="8" height="8" rx="2" /><rect x="12" y="2" width="8" height="8" rx="2" /><rect x="22" y="2" width="8" height="8" rx="2" />
					<rect x="2" y="12" width="8" height="8" rx="2" /><rect x="12" y="12" width="8" height="8" rx="2" />
					<rect x="2" y="22" width="8" height="8" rx="2" /><rect x="12" y="22" width="8" height="8" rx="2" /><rect x="22" y="22" width="8" height="8" rx="2" />
				</g>
				<rect x="22" y="12" width="8" height="8" rx="2" fill="var(--action)" />
			</svg>
			<span>plus2</span>
		</a>

		<nav class="nav__links" aria-label="Main">
			{#each links as l (l.href)}
				<a href={l.href} aria-current={l.match(page.url.pathname) ? 'page' : undefined}>
					{l.label}{#if l.match(page.url.pathname)}<span class="nav__bar" aria-hidden="true"></span>{/if}
				</a>
			{/each}
		</nav>

		<div class="nav__tools">
			<button class="icon-btn" onclick={toggleTheme} aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}>
				{#if dark}
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" /></svg>
				{:else}
					<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5Z" /></svg>
				{/if}
			</button>
			<a class="icon-btn" href="/settings" aria-label="Settings" aria-current={page.url.pathname === '/settings' ? 'page' : undefined}>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2.2" /><circle cx="8" cy="17" r="2.2" /></svg>
			</a>
			<button class="icon-btn nav__toggle" aria-expanded={menuOpen} aria-controls="sheet" aria-label="Menu" onclick={() => (menuOpen = !menuOpen)}>
				<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round">
					{#if menuOpen}<path d="M6 6l12 12M18 6 6 18" />{:else}<path d="M4 8h16M4 16h16" />{/if}
				</svg>
			</button>
		</div>
	</div>
	{#if menuOpen}
		<nav id="sheet" class="sheet" aria-label="Main">
			{#each links as l (l.href)}
				<a href={l.href} aria-current={l.match(page.url.pathname) ? 'page' : undefined}>{l.label}</a>
			{/each}
			<a href="/algs/f2l">F2L algorithms</a>
			<a href="/algs/oll">OLL algorithms</a>
			<a href="/algs/pll">PLL algorithms</a>
			<a href="/settings">Settings</a>
		</nav>
	{/if}
</header>

<main id="main">
	{@render children()}
</main>
<SyncNotice />

<style>
	.nav {
		view-transition-name: site-nav;
		position: fixed;
		inset: 0 0 auto 0;
		z-index: 10;
		height: var(--nav);
		background: var(--bg);
		border-bottom: 1px solid var(--line);
	}
	.nav__row {
		height: 100%;
		display: flex;
		align-items: center;
		gap: var(--s-6);
		position: relative;
	}
	.brand {
		display: inline-flex;
		align-items: center;
		gap: 10px;
		color: var(--ink);
		text-decoration: none;
		font-family: var(--font-display);
		font-weight: 600;
		font-size: 20px;
		letter-spacing: -0.03em;
		min-height: 44px;
	}
	.nav__links {
		display: flex;
		gap: var(--s-5);
		flex: 1;
	}
	.nav__links a,
	.sheet a {
		position: relative;
		color: var(--muted);
		text-decoration: none;
		font-size: 15px;
		font-weight: 500;
		padding: 10px 0;
		white-space: nowrap;
		transition: color var(--m-out) var(--ease);
	}
	.nav__links a::after {
		content: '';
		position: absolute;
		left: 0;
		right: 0;
		bottom: 4px;
		height: 1px;
		background: currentColor;
		transform: scaleX(0);
		transform-origin: right;
		transition: transform var(--m-out) var(--ease);
	}
	@media (hover: hover) {
		.nav__links a:hover {
			color: var(--ink);
			transition-duration: var(--m-in);
		}
		.nav__links a:hover::after {
			transform: scaleX(1);
			transform-origin: left;
			transition-duration: var(--m-in);
		}
	}
	.nav__links a[aria-current='page'] {
		color: var(--ink);
	}
	.nav__links a[aria-current='page']::after {
		display: none;
	}
	/* the current page's bar: an element of its own, so a page change can carry it to the next word */
	.nav__bar {
		position: absolute;
		left: 0;
		right: 0;
		bottom: 3px;
		height: 2px;
		background: currentColor;
		view-transition-name: nav-bar;
	}
	.nav__tools {
		display: flex;
		gap: var(--s-1);
		margin-left: auto;
	}
	.nav__tools a[aria-current='page'] {
		color: var(--ink);
	}
	.nav__toggle {
		display: none;
	}
	.sheet {
		position: fixed;
		inset: var(--nav) 0 0 0;
		background: var(--bg);
		display: flex;
		flex-direction: column;
		padding: var(--s-4) var(--gut);
		animation: drop 200ms var(--ease) both;
	}
	.sheet a {
		display: flex;
		align-items: center;
		min-height: 56px;
		font-size: 20px;
		border-bottom: 1px solid var(--line);
		color: var(--ink);
	}
	.sheet a[aria-current='page'] {
		color: var(--action);
	}
	@keyframes drop {
		from {
			opacity: 0;
			transform: translateY(-6px);
		}
	}
	@media (max-width: 760px) {
		.nav__links {
			display: none;
		}
		.nav__toggle {
			display: inline-grid;
		}
	}
</style>
