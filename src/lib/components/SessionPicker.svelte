<script lang="ts">
	import { api } from '#lib/api.ts';
	import { persist } from '#lib/sync.svelte.ts';

	interface Session {
		id: number;
		name: string;
		count?: number;
	}
	interface Props {
		sessions: Session[];
		activeId: number;
		onchange: (id: number) => void;
		onsessions: (s: Session[]) => void;
	}
	let { sessions, activeId, onchange, onsessions }: Props = $props();

	let dialog: HTMLDialogElement;
	let mode = $state<'new' | 'rename'>('new');
	let name = $state('');
	let confirmDelete = $state(false);

	function open(m: 'new' | 'rename') {
		mode = m;
		confirmDelete = false;
		name = m === 'rename' ? (sessions.find((s) => s.id === activeId)?.name ?? '') : '';
		dialog.showModal();
	}

	async function submit(e: SubmitEvent) {
		e.preventDefault();
		const n = name.trim();
		if (!n) return;
		if (mode === 'new') {
			const s = await persist('session', () => api.post<Session>('/api/sessions', { name: n }));
			onsessions([...sessions, s]);
			onchange(s.id);
		} else {
			const id = activeId;
			await persist('session', () => api.patch(`/api/sessions/${id}`, { name: n }));
			onsessions(sessions.map((s) => (s.id === id ? { ...s, name: n } : s)));
		}
		dialog.close();
	}

	async function remove() {
		if (!confirmDelete) {
			confirmDelete = true;
			return;
		}
		const id = activeId;
		await persist('session', () => api.del(`/api/sessions/${id}`));
		const rest = await persist('session', () => api.get<Session[]>('/api/sessions'));
		onsessions(rest);
		onchange(rest[rest.length - 1].id);
		dialog.close();
	}
</script>

<label class="label picker__label" for="session-select">Session</label>
<div class="picker">
	<select id="session-select" class="input" value={activeId} onchange={(e) => onchange(+e.currentTarget.value)}>
		{#each sessions as s (s.id)}
			<option value={s.id}>{s.name}</option>
		{/each}
	</select>
	<button class="icon-btn" aria-label="New session" title="New session" onclick={() => open('new')}>
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14" /></svg>
	</button>
	<button class="icon-btn" aria-label="Rename or delete session" title="Edit session" onclick={() => open('rename')}>
		<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M4 20h4L19 9l-4-4L4 16v4Z" /></svg>
	</button>
</div>

<dialog bind:this={dialog} class="dlg panel" onclick={(e) => e.target === dialog && dialog.close()}>
	<form onsubmit={submit}>
		<h2 class="dlg__title">{mode === 'new' ? 'New session' : 'Edit session'}</h2>
		<div class="field">
			<label for="session-name">Session name</label>
			<input id="session-name" class="input" bind:value={name} maxlength="60" autocomplete="off" />
		</div>
		<div class="dlg__row">
			{#if mode === 'rename'}
				<button type="button" class="btn btn--secondary danger" onclick={remove} disabled={sessions.length < 2}>
					{confirmDelete ? 'Delete with all solves' : 'Delete session'}
				</button>
			{/if}
			<span class="spacer"></span>
			<button type="button" class="btn btn--secondary" onclick={() => dialog.close()}>Cancel</button>
			<button class="btn btn--primary">{mode === 'new' ? 'Create session' : 'Save name'}</button>
		</div>
	</form>
</dialog>

<style>
	.picker {
		display: flex;
		gap: var(--s-1);
		align-items: center;
	}
	.picker__label {
		margin-bottom: calc(-1 * var(--s-3));
	}
	.picker select {
		flex: 1;
		/* a select is as wide as its longest option: a long session name must not widen the page */
		min-width: 0;
		text-overflow: ellipsis;
		margin-right: var(--s-1);
	}
	.dlg__title {
		font-size: var(--t-h3);
		margin-bottom: var(--s-5);
	}
	.dlg__row {
		display: flex;
		flex-wrap: wrap;
		gap: var(--s-2);
		margin-top: var(--s-6);
	}
	.spacer {
		flex: 1;
	}
	/* too narrow for three buttons in a row: delete on its own line, then Cancel and Save side by side */
	@media (max-width: 480px) {
		.dlg__row .spacer {
			flex-basis: 100%;
		}
		.dlg__row .btn {
			flex: 1;
		}
	}
	.danger {
		color: var(--p-hold);
	}
</style>
