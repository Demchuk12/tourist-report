<script lang="ts">
	import { untrack } from 'svelte';
	import type { ExcursionCandidate } from '$lib/features/excursion-payments/model/participants';
	import * as m from '$lib/paraglide/messages';
	import { scoreEntity, toQueryTokens } from '$lib/shared/lib/search';

	let {
		candidates,
		onSubmit,
		onCancel
	}: {
		/** Everyone reachable through the excursion's tours, ticked or not. */
		candidates: ExcursionCandidate[];
		onSubmit: (touristIds: string[]) => void;
		onCancel: () => void;
	} = $props();

	let selectedIds = $state<string[]>(
		untrack(() =>
			candidates.filter((candidate) => candidate.enrolled).map(({ tourist }) => tourist.id)
		)
	);

	let query = $state('');

	// Filtering only narrows what is shown; ticks made before a search survive it.
	const visible = $derived.by(() => {
		const tokens = toQueryTokens(query);
		if (!tokens.length) return candidates;

		return candidates.filter(
			({ tourist, viaTours }) =>
				scoreEntity(tourist.fullName, [tourist.phone, tourist.email, ...viaTours], tokens) > 0
		);
	});

	function toggle(id: string): void {
		selectedIds = selectedIds.includes(id)
			? selectedIds.filter((item) => item !== id)
			: [...selectedIds, id];
	}

	/** Applies to the visible rows only, so "select all" on a search picks that group. */
	function setAll(enrolled: boolean): void {
		const ids = visible.map(({ tourist }) => tourist.id);
		selectedIds = enrolled
			? [...selectedIds, ...ids.filter((id) => !selectedIds.includes(id))]
			: selectedIds.filter((id) => !ids.includes(id));
	}

	function submit(event: SubmitEvent): void {
		event.preventDefault();
		onSubmit($state.snapshot(selectedIds));
	}
</script>

<form onsubmit={submit}>
	<p class="form-help">{m.participants_help()}</p>

	{#if candidates.length}
		<label class="search participants-search">
			<span aria-hidden="true">⌕</span>
			<input bind:value={query} placeholder={m.search_tourists()} autocomplete="off" />
		</label>

		<div class="bulk">
			<span class="bulk-count">
				{m.participants_selected({ selected: selectedIds.length, total: candidates.length })}
			</span>
			<button class="link" type="button" onclick={() => setAll(true)}>
				{m.participants_select_all()}
			</button>
			<button class="link" type="button" onclick={() => setAll(false)}>
				{m.participants_select_none()}
			</button>
		</div>

		<div class="choice-grid participants">
			{#each visible as candidate (candidate.tourist.id)}
				<label class="choice">
					<input
						type="checkbox"
						checked={selectedIds.includes(candidate.tourist.id)}
						onchange={() => toggle(candidate.tourist.id)}
					/>
					<span class="choice-body">
						<strong>{candidate.tourist.fullName}</strong>
						<small>{candidate.viaTours.join(' · ')}</small>
					</span>
				</label>
			{:else}
				<p class="form-help">{m.participants_no_match()}</p>
			{/each}
		</div>
	{:else}
		<p class="form-help">{m.payments_empty()}</p>
	{/if}

	<div class="form-actions">
		<button class="button ghost" type="button" onclick={onCancel}>{m.action_cancel()}</button>
		<button class="button primary" type="submit" disabled={!candidates.length}>
			{m.action_save()}
		</button>
	</div>
</form>

<style>
	.participants-search {
		width: 100%;
		margin-bottom: 0.65rem;
	}

	.bulk {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.75rem;
		margin-bottom: 0.65rem;
	}

	.bulk-count {
		margin-right: auto;
		color: var(--text-muted);
		font-size: 0.74rem;
		font-weight: 700;
	}

	.link {
		padding: 0;
		border: 0;
		background: none;
		color: var(--brand-dark);
		font: inherit;
		font-size: 0.74rem;
		font-weight: 750;
		cursor: pointer;
	}

	.link:hover {
		text-decoration: underline;
	}

	/* Names plus the tour they come through need more room than the shared two-column grid. */
	.participants {
		grid-template-columns: 1fr;
		max-height: min(50vh, 22rem);
	}

	.choice-body {
		display: grid;
		gap: 0.1rem;
		min-width: 0;
		white-space: normal;
	}

	.choice-body strong {
		overflow: hidden;
		font-size: 0.82rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.choice-body small {
		overflow: hidden;
		color: var(--text-muted);
		font-size: 0.7rem;
		font-weight: 600;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
</style>
