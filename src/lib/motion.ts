/**
 * Motion helpers. Every motion here moves transform and opacity only, eases out with no overshoot, and
 * rests under `prefers-reduced-motion` (the CSS ones are cut to 1ms by app.css; these check it themselves,
 * since animations started from script don't see that rule).
 */
import type { TransitionConfig } from 'svelte/transition';

export const reduced = () => typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** --ease-enter, cubic-bezier(.22, 1, .36, 1), for script transitions */
export function easeEnter(t: number): number {
	// solve the bezier's x for t, then read its y (a few Newton steps are plenty at 60fps)
	const x1 = 0.22, y1 = 1, x2 = 0.36, y2 = 1;
	const bx = (s: number) => 3 * x1 * s * (1 - s) ** 2 + 3 * x2 * s * s * (1 - s) + s ** 3;
	const dx = (s: number) => 3 * x1 * (1 - s) ** 2 + 6 * (x2 - x1) * s * (1 - s) + 3 * (1 - x2) * s * s;
	let s = t;
	for (let i = 0; i < 6; i++) {
		const d = dx(s);
		if (Math.abs(d) < 1e-6) break;
		s -= (bx(s) - t) / d;
	}
	s = Math.min(1, Math.max(0, s));
	return 3 * y1 * s * (1 - s) ** 2 + 3 * y2 * s * s * (1 - s) + s ** 3;
}

/** A digit arriving from below (the odometer in RollingNumber). */
export function rollIn(_: Element, { delay = 0 } = {}): TransitionConfig {
	if (reduced()) return { duration: 0 };
	return { delay, duration: 420, easing: easeEnter, css: (t) => `transform: translateY(${(1 - t) * 70}%); opacity: ${t}` };
}
/** The digit it replaces, leaving upwards. */
export function rollOut(_: Element, { delay = 0 } = {}): TransitionConfig {
	if (reduced()) return { duration: 0 };
	return { delay, duration: 220, css: (t) => `transform: translateY(${-(1 - t) * 70}%); opacity: ${t}` };
}

/** A new row settling into a list: down from where the row above it was. */
export function rowIn(_: Element): TransitionConfig {
	if (reduced()) return { duration: 0 };
	return { duration: 360, easing: easeEnter, css: (t) => `transform: translateY(${(t - 1) * 10}px); opacity: ${t}` };
}

/**
 * The ink pill of a `.segmented` group slides to the picked option instead of jumping (app.css draws it
 * as the group's ::before). It takes the new option's size at once, starts scaled to the old one and
 * settles to scale 1, so only transform moves. Without script the picked option keeps its own fill.
 */
export function pill(node: HTMLElement) {
	let last: { x: number; y: number; w: number; h: number } | null = null;
	let frame = 0;
	const picked = () =>
		node.querySelector<HTMLElement>(':scope > :is(a, button):is([aria-pressed="true"], [aria-current="page"])');

	function place(jump = false) {
		const a = picked();
		if (!a) {
			node.style.setProperty('--pill-o', '0');
			last = null;
			return;
		}
		const r = { x: a.offsetLeft, y: a.offsetTop, w: a.offsetWidth, h: a.offsetHeight };
		if (last && r.x === last.x && r.y === last.y && r.w === last.w && r.h === last.h) return;
		const set = (x: number, y: number, sx: number, sy: number) => {
			node.style.setProperty('--pill-x', `${x}px`);
			node.style.setProperty('--pill-y', `${y}px`);
			node.style.setProperty('--pill-sx', String(sx));
			node.style.setProperty('--pill-sy', String(sy));
		};
		node.style.setProperty('--pill-w', `${r.w}px`);
		node.style.setProperty('--pill-h', `${r.h}px`);
		node.style.setProperty('--pill-o', '1');
		const from = last;
		last = r;
		node.dataset.pill = 'jump';
		if (!from || jump || reduced()) {
			set(r.x, r.y, 1, 1);
			cancelAnimationFrame(frame);
			frame = requestAnimationFrame(() => (node.dataset.pill = ''));
			return;
		}
		set(from.x, from.y, from.w / r.w, from.h / r.h);
		node.getBoundingClientRect(); // start from there
		node.dataset.pill = '';
		set(r.x, r.y, 1, 1);
	}

	const mo = new MutationObserver(() => place());
	mo.observe(node, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-pressed', 'aria-current'] });
	// a resize (fonts arriving, the window, a label changing) moves it without a slide
	const ro = new ResizeObserver(() => {
		last = null;
		place(true);
	});
	ro.observe(node);
	for (const c of node.children) ro.observe(c);
	place(true);
	return {
		destroy() {
			mo.disconnect();
			ro.disconnect();
			cancelAnimationFrame(frame);
			delete node.dataset.pill;
		}
	};
}
