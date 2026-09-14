import * as m from '$lib/paraglide/messages';
import type { Locale } from '$lib/paraglide/runtime';
import { createId } from '$lib/shared/lib/id';
import { formatAmount } from '$lib/shared/lib/number';

/**
 * One ticket price of an excursion — adult, child, guide's own ticket…
 * An excursion always has at least one tier, and exactly one of them is the
 * default that every participant gets until the leader picks another.
 */
export type PriceTier = {
	id: string;
	/** Free text; empty means the unnamed base tier migrated from the old single price. */
	label: string;
	price: number;
};

/** The pricing-relevant part of an excursion — lets pure helpers take a draft too. */
export type Priced = {
	priceTiers: PriceTier[];
	defaultTierId: string;
	touristTiers: Record<string, string>;
};

export function createPriceTier(label = '', price = 0): PriceTier {
	return { id: createId(), label, price };
}

/** An unnamed tier is still shown with a name, so a select never has a blank row. */
export function tierLabel(tier: PriceTier): string {
	return tier.label.trim() || m.price_tier_base();
}

/** Never returns undefined: a stored `defaultTierId` that no longer exists falls back to the first tier. */
export function defaultTier(excursion: Priced): PriceTier {
	return (
		excursion.priceTiers.find((tier) => tier.id === excursion.defaultTierId) ??
		excursion.priceTiers[0] ?? { id: '', label: '', price: 0 }
	);
}

/** Absence from `touristTiers` means the default tier — nothing is pre-populated on enrolment. */
export function tierFor(excursion: Priced, touristId: string): PriceTier {
	const assigned = excursion.touristTiers[touristId];
	return (
		(assigned && excursion.priceTiers.find((tier) => tier.id === assigned)) ||
		defaultTier(excursion)
	);
}

export function priceFor(excursion: Priced, touristId: string): number {
	return tierFor(excursion, touristId).price;
}

/** What the given tourists owe together — the only way money is summed. */
export function sumPrices(excursion: Priced, touristIds: string[]): number {
	return touristIds.reduce((total, touristId) => total + priceFor(excursion, touristId), 0);
}

export function hasAnyPrice(excursion: Priced): boolean {
	return excursion.priceTiers.some((tier) => tier.price > 0);
}

/**
 * Compact price summary for tables and cards: a single tier prints as a bare
 * amount, several print as `Adult 500 · Child 300`.
 */
export function describePriceTiers(excursion: Priced, locale: Locale): string {
	if (excursion.priceTiers.length <= 1) {
		return formatAmount(defaultTier(excursion).price, locale);
	}

	return excursion.priceTiers
		.map((tier) => `${tierLabel(tier)} ${formatAmount(tier.price, locale)}`)
		.join(' · ');
}
