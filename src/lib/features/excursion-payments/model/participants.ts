import { tierFor, type PriceTier } from '$lib/entities/excursion/model/pricing';
import type { Excursion } from '$lib/entities/excursion/model/types';
import type { Tourist } from '$lib/entities/tourist/model/types';
import type { TourReportData } from '$lib/shared/api/tour-report-repository';

export type ExcursionCandidate = {
	tourist: Tourist;
	/** Names of the tours through which this tourist can join the excursion. */
	viaTours: string[];
	/** Whether the tourist actually goes (`excursion.touristIds`). */
	enrolled: boolean;
};

export type ExcursionParticipant = ExcursionCandidate & {
	paid: boolean;
	/** Remark recorded for this tourist on this excursion; '' when there is none. */
	note: string;
	/** The ticket price this participant pays — the excursion's default unless reassigned. */
	tier: PriceTier;
};

export type PaymentSummary = {
	total: number;
	paid: number;
	expectedAmount: number;
	collectedAmount: number;
};

/**
 * Everyone who *could* go: the tourists of the tours that include the
 * excursion. A tourist booked through two tours still appears once.
 */
export function collectCandidates(
	data: TourReportData,
	excursion: Excursion
): ExcursionCandidate[] {
	const toursByTourist = new Map<string, string[]>();

	for (const tour of data.tours) {
		if (!tour.excursionIds.includes(excursion.id)) continue;

		for (const touristId of tour.touristIds) {
			const tours = toursByTourist.get(touristId);
			if (tours) tours.push(tour.name);
			else toursByTourist.set(touristId, [tour.name]);
		}
	}

	return data.tourists
		.filter((tourist) => toursByTourist.has(tourist.id))
		.map((tourist) => ({
			tourist,
			viaTours: toursByTourist.get(tourist.id) ?? [],
			enrolled: excursion.touristIds.includes(tourist.id)
		}));
}

/** The candidates the leader kept on the list, with their payment state. */
export function collectParticipants(
	data: TourReportData,
	excursion: Excursion
): ExcursionParticipant[] {
	return collectCandidates(data, excursion)
		.filter((candidate) => candidate.enrolled)
		.map((candidate) => ({
			...candidate,
			paid: excursion.paidTouristIds.includes(candidate.tourist.id),
			note: excursion.touristNotes[candidate.tourist.id] ?? '',
			tier: tierFor(excursion, candidate.tourist.id)
		}));
}

/** Amounts add up each participant's own tier, so mixed adult/child prices stay correct. */
export function summarisePayments(participants: ExcursionParticipant[]): PaymentSummary {
	const paidParticipants = participants.filter((participant) => participant.paid);
	const sum = (list: ExcursionParticipant[]): number =>
		list.reduce((total, participant) => total + participant.tier.price, 0);

	return {
		total: participants.length,
		paid: paidParticipants.length,
		expectedAmount: sum(participants),
		collectedAmount: sum(paidParticipants)
	};
}
