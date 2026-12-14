<script lang="ts" module>
	export type TimerPhase = 'idle' | 'inspecting' | 'holding' | 'ready' | 'running' | 'stopped';
	export interface TimerResult {
		timeMs: number;
		penalty: 'none' | '+2' | 'dnf';
	}
</script>

<script lang="ts">
	import { onMount } from 'svelte';
	import { formatTime } from '#lib/stats.ts';

	interface Props {
		holdMs?: number;
		inspection?: boolean;
		inspectionAlerts?: boolean;
		display?: 'live' | 'seconds' | 'hidden';
		/** while false, the timer ignores input (e.g. while a result is being graded) */
		enabled?: boolean;
		/** time shown while idle (last result) */
		shown?: number | null;
		shownPenalty?: 'none' | '+2' | 'dnf';
		size?: 'xl' | 'lg';
		onstop?: (r: TimerResult) => void;
		onphase?: (p: TimerPhase) => void;
	}
	let {
		holdMs = 300,
		inspection = false,
		inspectionAlerts = true,
		display = 'live',
		enabled = true,
		shown = null,
		shownPenalty = 'none',
		size = 'xl',
		onstop,
		onphase
	}: Props = $props();

	let phase = $state<TimerPhase>('idle');
	let elapsed = $state(0);
	let inspectLeft = $state(15);
	let inspectPenalty: 'none' | '+2' | 'dnf' = 'none';

	let startAt = 0;
	let inspectAt = 0;
	let holdTimer: ReturnType<typeof setTimeout> | null = null;
	let raf = 0;
	let pressed = false; // a key/touch is currently down that belongs to us
	let waitingRelease = false; // the press that stopped the timer must be released first
	// a tap that changes the phase must not also click whatever appears under the finger
	let swallowClick = false;
	let swallowTimer: ReturnType<typeof setTimeout> | null = null;
	let inInspection = $state(false);
	let alerted = { 8: false, 12: false };

	function setPhase(p: TimerPhase) {
		phase = p;
		onphase?.(p);
		document.documentElement.dataset.timing = String(p === 'running' || p === 'inspecting' || ((p === 'holding' || p === 'ready') && inInspection));
	}

	function speak(text: string) {
		if (!inspectionAlerts || typeof speechSynthesis === 'undefined') return;
		const u = new SpeechSynthesisUtterance(text);
		u.rate = 1.1;
		speechSynthesis.speak(u);
	}

	function tick() {
		const now = performance.now();
		if (phase === 'running') elapsed = now - startAt;
		if (inInspection && phase !== 'running') {
			const t = (now - inspectAt) / 1000;
			inspectLeft = 15 - t;
			if (t >= 8 && !alerted[8]) {
				alerted[8] = true;
				speak('Eight seconds');
			}
			if (t >= 12 && !alerted[12]) {
				alerted[12] = true;
				speak('Twelve seconds');
			}
			if (t > 17) {
				// WCA: not started within 17 s -> DNF
				finish(0, 'dnf');
				return;
			}
		}
		if (phase === 'running' || inInspection) raf = requestAnimationFrame(tick);
	}

	function startInspection() {
		inInspection = true;
		inspectAt = performance.now();
		inspectLeft = 15;
		alerted = { 8: false, 12: false };
		setPhase('inspecting');
		cancelAnimationFrame(raf);
		raf = requestAnimationFrame(tick);
	}

	function beginHold() {
		setPhase('holding');
		clearHold();
		holdTimer = setTimeout(() => {
			if (phase === 'holding') setPhase('ready');
		}, holdMs);
	}

	function clearHold() {
		if (holdTimer) clearTimeout(holdTimer);
		holdTimer = null;
	}

	function start() {
		if (inInspection) {
			const t = (performance.now() - inspectAt) / 1000;
			inspectPenalty = t > 17 ? 'dnf' : t > 15 ? '+2' : 'none';
		} else inspectPenalty = 'none';
		inInspection = false;
		startAt = performance.now();
		elapsed = 0;
		setPhase('running');
		cancelAnimationFrame(raf);
		raf = requestAnimationFrame(tick);
	}

	function finish(time: number, penalty: 'none' | '+2' | 'dnf') {
		cancelAnimationFrame(raf);
		clearHold();
		inInspection = false;
		// still holding when inspection ran out: that release must not start a new inspection
		if (pressed) waitingRelease = true;
		elapsed = time;
		setPhase('stopped');
		onstop?.({ timeMs: Math.round(time), penalty });
	}

	function stop() {
		const t = performance.now() - startAt;
		finish(t, inspectPenalty);
	}

	function cancel() {
		cancelAnimationFrame(raf);
		clearHold();
		inInspection = false;
		pressed = false;
		setPhase('idle');
	}

	// ---- unified press / release ----
	function press(isSpace: boolean) {
		if (!enabled) return;
		if (phase === 'running') {
			stop();
			waitingRelease = true;
			return;
		}
		if (!isSpace || waitingRelease) return;
		pressed = true;
		if (phase === 'idle' || phase === 'stopped') {
			if (inspection) return; // inspection starts on release
			beginHold();
		} else if (phase === 'inspecting') {
			beginHold();
		}
	}

	function release(isSpace: boolean) {
		if (waitingRelease) {
			waitingRelease = false;
			pressed = false;
			return;
		}
		if (!isSpace || !pressed) return;
		pressed = false;
		if (!enabled) return;
		if (phase === 'ready') start();
		else if (phase === 'holding') {
			clearHold();
			setPhase(inInspection ? 'inspecting' : 'idle');
		} else if ((phase === 'idle' || phase === 'stopped') && inspection) startInspection();
	}

	/** Drop the click that follows the current tap. The window's pointerup listener ends the guard. */
	function guardClick() {
		if (swallowTimer) clearTimeout(swallowTimer);
		swallowTimer = null;
		swallowClick = true;
	}

	function isTyping(e: Event) {
		const t = e.target as HTMLElement | null;
		if (!t) return false;
		return t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName);
	}

	onMount(() => {
		const down = (e: KeyboardEvent) => {
			if (isTyping(e) || document.querySelector('dialog[open]')) return;
			if (e.code === 'Escape' && phase !== 'running' && phase !== 'idle' && phase !== 'stopped') {
				cancel();
				return;
			}
			const space = e.code === 'Space';
			if (phase === 'running') {
				if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
				e.preventDefault();
				e.stopImmediatePropagation(); // the stopping key must not trigger page shortcuts
				press(space);
				return;
			}
			if (!space) return;
			e.preventDefault();
			if (e.repeat) return;
			(document.activeElement as HTMLElement | null)?.blur?.();
			press(true);
		};
		const up = (e: KeyboardEvent) => {
			if (isTyping(e)) return;
			const space = e.code === 'Space';
			if (space) e.preventDefault();
			release(space);
		};
		// phones: while running, a tap anywhere stops the timer
		const pdown = (e: PointerEvent) => {
			if (phase !== 'running') return;
			e.preventDefault();
			// preventDefault on pointerdown does not cancel the click that follows the tap,
			// and that click would land on the result buttons (e.g. DNF) rendered by the stop
			guardClick();
			press(false);
		};
		const pup = () => {
			if (waitingRelease) release(true);
			if (swallowClick && !swallowTimer) {
				// the click follows pointerup right away; drop the guard if it never comes
				swallowTimer = setTimeout(() => {
					swallowClick = false;
					swallowTimer = null;
				}, 500);
			}
		};
		const click = (e: MouseEvent) => {
			if (!swallowClick) return;
			swallowClick = false;
			if (swallowTimer) clearTimeout(swallowTimer);
			swallowTimer = null;
			e.preventDefault();
			e.stopImmediatePropagation();
		};
		window.addEventListener('keydown', down);
		window.addEventListener('keyup', up);
		window.addEventListener('pointerdown', pdown);
		window.addEventListener('pointerup', pup);
		window.addEventListener('pointercancel', pup);
		window.addEventListener('click', click, true);
		return () => {
			window.removeEventListener('keydown', down);
			window.removeEventListener('keyup', up);
			window.removeEventListener('pointerdown', pdown);
			window.removeEventListener('pointerup', pup);
			window.removeEventListener('pointercancel', pup);
			window.removeEventListener('click', click, true);
			if (swallowTimer) clearTimeout(swallowTimer);
			cancelAnimationFrame(raf);
			clearHold();
			document.documentElement.dataset.timing = 'false';
		};
	});

	// touch: press-and-hold anywhere on the pad
	function onPointerDown(e: PointerEvent) {
		if (e.pointerType === 'mouse' && e.button !== 0) return;
		if (phase === 'running') return; // the window listener stops it
		if ((e.target as HTMLElement).closest('button, a, input, select')) return;
		e.preventDefault();
		(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
		press(true);
	}
	function onPointerUp(e: PointerEvent) {
		if ((e.target as HTMLElement).closest('button')) return; // a tap on Cancel is not a release of the pad
		release(true);
		// Cancel has just appeared, maybe right under this finger
		if (phase === 'inspecting') guardClick();
	}

	const text = $derived.by(() => {
		if (phase === 'inspecting' || ((phase === 'holding' || phase === 'ready') && inInspection)) {
			if (inspectLeft > 0) return String(Math.ceil(inspectLeft));
			return inspectLeft > -2 ? '+2' : 'DNF';
		}
		if (phase === 'running') {
			if (display === 'hidden') return 'solve';
			if (display === 'seconds') return String(Math.floor(elapsed / 1000));
			return formatTime(elapsed, 2);
		}
		if (phase === 'holding' || phase === 'ready') return formatTime(0, 2);
		if (shown !== null) {
			if (shownPenalty === 'dnf') return 'DNF';
			return formatTime(shown + (shownPenalty === '+2' ? 2000 : 0)) + (shownPenalty === '+2' ? '+' : '');
		}
		return formatTime(phase === 'stopped' ? elapsed : 0, 2);
	});
</script>

<div
	class="pad"
	class:lg={size === 'lg'}
	data-phase={phase}
	data-inspect={inInspection || undefined}
	onpointerdown={onPointerDown}
	onpointerup={onPointerUp}
	onpointercancel={() => release(true)}
	oncontextmenu={(e) => e.preventDefault()}
	role="timer"
	aria-live="off"
	aria-label="Timer. Hold space or touch and hold to start."
>
	<div class="digits tabular" aria-hidden="true">
		{text}{#if holdMs >= 150}<span class="hold" style:--hold="{holdMs}ms"></span>{/if}
	</div>
	<span class="sr-only" aria-live="polite">{phase === 'stopped' ? `Time ${text}` : ''}</span>
	<div class="hint fade-when-timing">
		{#if !enabled}
			&nbsp;
		{:else if phase === 'holding'}
			Keep holding
		{:else if phase === 'ready'}
			Release to start
		{:else if inspection && (phase === 'idle' || phase === 'stopped')}
			<span class="kb fine">Press <kbd>Space</kbd> to start inspection</span>
			<span class="coarse">Tap to start inspection</span>
		{:else}
			<span class="kb fine">Hold <kbd>Space</kbd> then release to start</span>
			<span class="coarse">Touch and hold, then let go to start</span>
		{/if}
	</div>
	{#if phase === 'inspecting'}
		<!-- touch only: keyboards cancel with Escape -->
		<button type="button" class="btn btn--secondary cancel" onclick={cancel}>Cancel inspection</button>
	{/if}
</div>

<style>
	.pad {
		position: relative;
		display: grid;
		place-items: center;
		align-content: center;
		gap: var(--s-3);
		user-select: none;
		-webkit-user-select: none;
		-webkit-touch-callout: none;
		touch-action: none;
		cursor: default;
		min-height: 220px;
		padding: var(--s-5) 0;
	}
	.digits {
		font-family: var(--font-mono);
		font-weight: 500;
		font-size: clamp(72px, 11vw, 168px);
		line-height: 1;
		letter-spacing: -0.04em;
		color: var(--ink);
		transition: color 90ms linear;
	}
	/* the time lands when the clock stops */
	.pad[data-phase='stopped'] .digits {
		animation: land 460ms var(--ease-enter);
	}
	@keyframes land {
		from {
			transform: scale(1.035);
		}
	}
	/* while the key or finger is down, a line fills over the hold time: full and green means let go */
	.digits {
		position: relative;
	}
	.hold {
		position: absolute;
		left: 30%;
		right: 30%;
		bottom: -6px;
		height: 3px;
		border-radius: 2px;
		background: currentColor;
		opacity: 0;
		transform: scaleX(0);
		transition:
			transform 160ms var(--ease),
			opacity 160ms var(--ease);
	}
	.pad:is([data-phase='holding'], [data-phase='ready']) .hold {
		opacity: 1;
		transform: scaleX(1);
		transition:
			transform var(--hold) linear,
			opacity 80ms linear;
	}
	.pad[data-phase='running'] .hold {
		transition: none;
	}
	.lg .digits {
		font-size: clamp(60px, 8vw, 120px);
	}
	.pad[data-phase='holding'] .digits {
		color: var(--p-hold);
	}
	.pad[data-phase='ready'] .digits {
		color: var(--p-ready);
	}
	.pad[data-phase='inspecting'] .digits,
	.pad[data-inspect][data-phase='holding'] .digits {
		color: var(--p-warn);
	}
	.pad[data-inspect][data-phase='ready'] .digits {
		color: var(--p-ready);
	}
	.hint {
		font-size: var(--t-small);
		color: var(--muted);
		min-height: 24px;
	}
	.kb {
		display: inline-flex;
		align-items: center;
		gap: 6px;
	}
	.coarse,
	.cancel {
		display: none;
	}
	/* out of the flow, so the digits stay put when it comes and goes */
	.cancel {
		position: absolute;
		bottom: 0;
		left: 50%;
		translate: -50% 0;
		touch-action: manipulation;
	}
	@media (pointer: coarse) {
		.fine {
			display: none;
		}
		.coarse {
			display: inline;
		}
		.cancel {
			display: inline-flex;
		}
	}
</style>
