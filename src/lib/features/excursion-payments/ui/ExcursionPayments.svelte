<script lang="ts">
	import { hasAnyPrice, tierLabel } from '$lib/entities/excursion/model/pricing';
	import type { Excursion } from '$lib/entities/excursion/model/types';
	import {
		collectCandidates,
		collectParticipants,
		summarisePayments
	} from '$lib/features/excursion-payments/model/participants';
	import type { TourReportStore } from '$lib/features/tour-report/model/tour-report-store.svelte';
	import * as m from '$lib/paraglide/messages';
	import { getLocale } from '$lib/paraglide/runtime';
	import { formatAmount } from '$lib/shared/lib/number';
	import { entityRoute } from '$lib/shared/model/navigation';

	let { store, excursion }: { store: TourReportStore; excursion: Excursion } = $props();

	const locale = getLocale();

	const candidates = $derived(collectCandidates(store.data, excursion));
	const participants = $derived(collectParticipants(store.data, excursion));
	const summary = $derived(summarisePayments(participants));

	/** The tourist whose note is open for editing — only ever one at a time. */
	let editingId = $state<string | null>(null);
	let draft = $state('');

	function edit(touristId: string, note: string): void {
		editingId = touristId;
		draft = note;
	}

	function save(touristId: string): void {
		store.setExcursionTouristNote(excursion.id, touristId, draft);
		editingId = null;
	}
</script>

{#if participants.length}
	<div class="payment-summary">
		<span class="summary-chip">
			{m.payments_summary({ paid: summary.paid, total: summary.total })}
		</span>
		{#if hasAnyPrice(excursion)}
			<span class="summary-chip">
				{m.payments_collected({
					collected: formatAmount(summary.collectedAmount, locale),
					expected: formatAmount(summary.expectedAmount, locale)
				})}
			</span>
		{/if}
	</div>

	<ul class="payment-list">
		{#each participants as participant (participant.tourist.id)}
			<li>
				<div class="participant-row">
					<a class="participant" href={entityRoute.tourist.detail(participant.tourist.id)}>
						<span class="participant-body">
							<strong>{participant.tourist.fullName}</strong>
							<small>{participant.viaTours.join(' · ')}</small>
						</span>
					</a>

					{#if excursion.priceTiers.length > 1}
						<select
							class="tier-select"
							aria-label={m.payment_tier_label({ name: participant.tourist.fullName })}
							value={participant.tier.id}
							onchange={(event) =>
								store.setExcursionTouristTier(
									excursion.id,
									participant.tourist.id,
									event.currentTarget.value
								)}
						>
							{#each excursion.priceTiers as tier (tier.id)}
								<option value={tier.id}>
									{tierLabel(tier)} · {formatAmount(tier.price, locale)}
								</option>
							{/each}
						</select>
					{/if}

					<button
						class="note-toggle"
						class:has-note={participant.note}
						type="button"
						title={participant.note ? m.payment_note_edit() : m.payment_note_add()}
						aria-label={participant.note ? m.payment_note_edit() : m.payment_note_add()}
						onclick={() => edit(participant.tourist.id, participant.note)}
					>
						✎
					</button>

					<button
						class="payment-toggle"
						class:paid={participant.paid}
						type="button"
						aria-pressed={participant.paid}
						onclick={() =>
							store.setExcursionPayment(excursion.id, participant.tourist.id, !participant.paid)}
					>
						{participant.paid ? `✓ ${m.payment_paid()}` : m.payment_unpaid()}
					</button>
				</div>

				{#if editingId === participant.tourist.id}
					<div class="note-editor">
						<!-- svelte-ignore a11y_autofocus -->
						<textarea
							bind:value={draft}
							rows="2"
							autofocus
							aria-label={m.payment_note_label({ name: participant.tourist.fullName })}
							placeholder={m.payment_note_placeholder()}></textarea>
						<div class="note-actions">
							<button
								class="button primary"
								type="button"
								onclick={() => save(participant.tourist.id)}
							>
								{m.action_save()}
							</button>
							<button class="button" type="button" onclick={() => (editingId = null)}>
								{m.action_cancel()}
							</button>
							{#if participant.note}
								<button
									class="button note-remove"
									type="button"
									onclick={() => {
										draft = '';
										save(participant.tourist.id);
									}}
								>
									{m.payment_note_remove()}
								</button>
							{/if}
						</div>
					</div>
				{:else if participant.note}
					<p class="note">{participant.note}</p>
				{/if}
			</li>
		{/each}
	</ul>
{:else}
	<p class="payments-empty">
		{candidates.length ? m.payments_none_enrolled() : m.payments_empty()}
	</p>
{/if}

<style>
	.payment-summary {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
		margin-bottom: 0.75rem;
	}

	.summary-chip {
		display: inline-flex;
		align-items: center;
		min-height: 1.9rem;
		padding: 0.3rem 0.65rem;
		border-radius: 999px;
		background: var(--surface-muted);
		color: var(--text-muted);
		font-size: 0.7rem;
		font-weight: 750;
	}

	.payment-list {
		display: grid;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		gap: 0.5rem;
		padding: 0.6rem 0.25rem;
	}

	li + li {
		border-top: 1px solid var(--border);
	}

	.participant-row {
		display: flex;
		align-items: center;
		gap: 0.75rem;
	}

	.tier-select {
		flex: 0 0 auto;
		max-width: 11rem;
		min-height: 2.2rem;
		padding: 0.3rem 0.5rem;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: white;
		color: var(--text-muted);
		font: inherit;
		font-size: 0.72rem;
		font-weight: 750;
		cursor: pointer;
	}

	.tier-select:hover {
		border-color: var(--brand);
		color: var(--brand-dark);
	}

	.note-toggle {
		display: inline-flex;
		flex: 0 0 auto;
		align-items: center;
		justify-content: center;
		width: 2.2rem;
		min-height: 2.2rem;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: white;
		color: var(--text-muted);
		font: inherit;
		font-size: 0.85rem;
		cursor: pointer;
		transition:
			background 150ms ease,
			border-color 150ms ease,
			color 150ms ease;
	}

	.note-toggle:hover {
		border-color: var(--brand);
		color: var(--brand-dark);
	}

	.note-toggle.has-note {
		border-color: var(--brand);
		background: var(--surface-muted);
		color: var(--brand-dark);
	}

	.note {
		margin: 0;
		padding: 0.5rem 0.65rem;
		border-left: 3px solid var(--brand);
		border-radius: 0.7rem;
		background: var(--surface-muted);
		color: var(--text-muted);
		font-size: 0.8rem;
		line-height: 1.45;
		white-space: pre-wrap;
	}

	.note-editor {
		display: grid;
		gap: 0.5rem;
	}

	.note-editor textarea {
		width: 100%;
		padding: 0.5rem 0.65rem;
		border: 1px solid var(--border-strong);
		border-radius: 0.7rem;
		background: white;
		color: inherit;
		font: inherit;
		font-size: 0.85rem;
		line-height: 1.45;
		resize: vertical;
	}

	.note-editor textarea:focus {
		border-color: var(--brand);
		outline: none;
	}

	.note-actions {
		display: flex;
		flex-wrap: wrap;
		gap: 0.4rem;
	}

	.note-remove {
		color: var(--danger);
	}

	@media (pointer: coarse) {
		.note-editor textarea {
			font-size: 16px;
		}
	}

	.participant {
		min-width: 0;
		flex: 1;
		color: inherit;
		text-decoration: none;
	}

	.participant-body {
		display: grid;
		gap: 0.15rem;
		min-width: 0;
	}

	.participant-body strong {
		overflow: hidden;
		font-size: 0.88rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.participant-body small {
		overflow: hidden;
		color: var(--text-muted);
		font-size: 0.72rem;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.participant:hover strong {
		text-decoration: underline;
	}

	.payment-toggle {
		flex: 0 0 auto;
		min-height: 2.2rem;
		padding: 0.35rem 0.75rem;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: white;
		color: var(--text-muted);
		font: inherit;
		font-size: 0.72rem;
		font-weight: 750;
		cursor: pointer;
		transition:
			background 150ms ease,
			border-color 150ms ease,
			color 150ms ease;
	}

	.payment-toggle:hover {
		border-color: var(--brand);
		color: var(--brand-dark);
	}

	.payment-toggle.paid {
		border-color: #a7f3d0;
		background: #d1fae5;
		color: #047857;
	}

	.payments-empty {
		margin: 0;
		padding: 1.5rem 0.25rem;
		color: var(--text-muted);
		font-size: 0.84rem;
		line-height: 1.5;
	}

	@media (max-width: 560px) {
		.participant-row {
			align-items: flex-start;
			flex-direction: column;
			gap: 0.5rem;
		}

		.payment-toggle {
			width: 100%;
			order: 2;
		}

		.note-toggle {
			width: 100%;
			border-radius: 0.7rem;
			order: 3;
		}

		.tier-select {
			width: 100%;
			max-width: none;
			border-radius: 0.7rem;
			order: 1;
		}
	}
</style>
