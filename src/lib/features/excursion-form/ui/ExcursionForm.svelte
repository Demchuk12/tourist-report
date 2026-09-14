<script lang="ts">
	import { untrack } from 'svelte';
	import { createPriceTier, defaultTier } from '$lib/entities/excursion/model/pricing';
	import {
		EXCURSION_STATUS_FALLBACK,
		EXCURSION_STATUSES,
		excursionStatusLabels
	} from '$lib/entities/excursion/model/status';
	import type { Excursion, ExcursionDraft } from '$lib/entities/excursion/model/types';
	import * as m from '$lib/paraglide/messages';

	let {
		excursion,
		onSubmit,
		onCancel
	}: {
		excursion: Excursion | null;
		onSubmit: (draft: ExcursionDraft) => void;
		onCancel: () => void;
	} = $props();

	let form = $state<ExcursionDraft>(
		untrack(() => {
			// Copies, not the stored tiers: an abandoned edit must not reach the store.
			const priceTiers = excursion?.priceTiers.length
				? excursion.priceTiers.map((tier) => ({ ...tier }))
				: [createPriceTier()];

			return {
				title: excursion?.title ?? '',
				location: excursion?.location ?? '',
				date: excursion?.date ?? '',
				time: excursion?.time ?? '',
				guide: excursion?.guide ?? '',
				notes: excursion?.notes ?? '',
				priceTiers,
				defaultTierId: excursion ? defaultTier(excursion).id : priceTiers[0].id,
				status: excursion?.status ?? EXCURSION_STATUS_FALLBACK
			};
		})
	);

	function addTier(): void {
		form.priceTiers = [...form.priceTiers, createPriceTier()];
	}

	function removeTier(id: string): void {
		// One tier is the minimum — it is what an excursion with a single price is.
		if (form.priceTiers.length <= 1) return;

		form.priceTiers = form.priceTiers.filter((tier) => tier.id !== id);
		if (form.defaultTierId === id) form.defaultTierId = form.priceTiers[0].id;
	}

	function submit(event: SubmitEvent): void {
		event.preventDefault();
		const draft = $state.snapshot(form);

		onSubmit({
			...draft,
			// An emptied number input binds as null, which must never reach the store.
			priceTiers: draft.priceTiers.map((tier) => ({
				...tier,
				label: tier.label.trim(),
				price: Number(tier.price) || 0
			}))
		});
	}
</script>

<form onsubmit={submit}>
	<div class="form-grid">
		<label class="span-2">
			<span>{m.field_excursion_title()}</span>
			<input
				required
				maxlength="120"
				bind:value={form.title}
				placeholder={m.placeholder_excursion_title()}
			/>
		</label>

		<label class="span-2">
			<span>{m.field_location()}</span>
			<input
				required
				maxlength="120"
				bind:value={form.location}
				placeholder={m.placeholder_location()}
			/>
		</label>

		<label>
			<span>{m.field_date()}</span>
			<input required type="date" bind:value={form.date} />
		</label>

		<label>
			<span>{m.field_time()}</span>
			<input required type="time" bind:value={form.time} />
		</label>

		<label>
			<span>{m.field_status()}</span>
			<select bind:value={form.status}>
				{#each EXCURSION_STATUSES as status (status)}
					<option value={status}>{excursionStatusLabels[status]()}</option>
				{/each}
			</select>
		</label>

		<label>
			<span>{m.field_guide()}</span>
			<input maxlength="120" bind:value={form.guide} placeholder={m.placeholder_guide()} />
		</label>
	</div>

	<fieldset class="price-tiers">
		<legend>{m.field_price_tiers()}</legend>

		{#each form.priceTiers as tier, index (tier.id)}
			<div class="tier-row">
				<label class="tier-default" title={m.price_tier_default()}>
					<input type="radio" name="default-tier" value={tier.id} bind:group={form.defaultTierId} />
					<span class="visually-hidden">{m.price_tier_default()}</span>
				</label>

				<input
					class="tier-label"
					maxlength="40"
					bind:value={form.priceTiers[index].label}
					placeholder={m.price_tier_label_placeholder()}
				/>

				<input
					class="tier-price"
					type="number"
					min="0"
					step="0.01"
					bind:value={form.priceTiers[index].price}
					placeholder="0"
				/>

				<button
					class="tier-remove"
					type="button"
					disabled={form.priceTiers.length <= 1}
					title={m.action_remove_price_tier()}
					aria-label={m.action_remove_price_tier()}
					onclick={() => removeTier(tier.id)}
				>
					✕
				</button>
			</div>
		{/each}

		<div class="tier-footer">
			<button class="button ghost" type="button" onclick={addTier}>
				+ {m.action_add_price_tier()}
			</button>
			<small>{m.price_tier_default_hint()}</small>
		</div>
	</fieldset>

	<label>
		<span>{m.field_notes()}</span>
		<textarea rows="3" maxlength="500" bind:value={form.notes} placeholder={m.placeholder_notes()}
		></textarea>
	</label>

	<div class="form-actions">
		<button class="button ghost" type="button" onclick={onCancel}>{m.action_cancel()}</button>
		<button class="button primary" type="submit">{m.action_save()}</button>
	</div>
</form>

<style>
	.price-tiers {
		margin: 0 0 1rem;
		padding: 0.75rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}

	legend {
		padding: 0 0.35rem;
		color: var(--text-muted);
		font-size: 0.72rem;
		font-weight: 750;
		text-transform: uppercase;
		letter-spacing: 0.04em;
	}

	.tier-row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}

	.tier-row + .tier-row {
		margin-top: 0.5rem;
	}

	.tier-default {
		display: inline-flex;
		flex: 0 0 auto;
		align-items: center;
	}

	.tier-default input {
		width: 1.15rem;
		height: 1.15rem;
		margin: 0;
		accent-color: var(--brand);
	}

	.tier-label {
		min-width: 0;
		flex: 1;
	}

	.tier-price {
		flex: 0 0 7rem;
		text-align: right;
	}

	.tier-remove {
		flex: 0 0 auto;
		width: 2.2rem;
		min-height: 2.2rem;
		border: 1px solid var(--border-strong);
		border-radius: 999px;
		background: white;
		color: var(--text-muted);
		font: inherit;
		cursor: pointer;
	}

	.tier-remove:hover:not(:disabled) {
		border-color: var(--danger);
		color: var(--danger);
	}

	.tier-remove:disabled {
		opacity: 0.4;
		cursor: not-allowed;
	}

	.tier-footer {
		display: flex;
		align-items: center;
		flex-wrap: wrap;
		gap: 0.5rem 0.75rem;
		margin-top: 0.75rem;
	}

	.tier-footer small {
		min-width: 12rem;
		flex: 1;
		color: var(--text-muted);
		font-size: 0.72rem;
		line-height: 1.4;
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip: rect(0 0 0 0);
		white-space: nowrap;
	}
</style>
