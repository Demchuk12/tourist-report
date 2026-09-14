import { sumPrices } from '$lib/entities/excursion/model/pricing';
import { isBillable } from '$lib/entities/excursion/model/status';
import type { Excursion } from '$lib/entities/excursion/model/types';
import type { Tour } from '$lib/entities/tour/model/types';
import type { TourReportData } from '$lib/shared/api/tour-report-repository';

export type SettlementLine = {
	excursion: Excursion;
	/** Enrolled tourists of *this* tour — an excursion shared with another tour is billed per tour. */
	participants: number;
	paidCount: number;
	expectedAmount: number;
	collectedAmount: number;
	/** False for pending and cancelled excursions: shown, but not summed. */
	billable: boolean;
};

export type TourSettlement = {
	lines: SettlementLine[];
	billableCount: number;
	excludedCount: number;
	expectedTotal: number;
	collectedTotal: number;
};

/**
 * Money owed for a tour. Only excursions marked as having taken place count
 * toward the totals; the rest stay visible so the leader can see what is still
 * open, but contribute nothing.
 */
export function calculateTourSettlement(data: TourReportData, tour: Tour): TourSettlement {
	const lines: SettlementLine[] = data.excursions
		.filter((excursion) => tour.excursionIds.includes(excursion.id))
		.map((excursion) => {
			const participantIds = tourParticipantIds(tour, excursion);
			const paidIds = participantIds.filter((touristId) =>
				excursion.paidTouristIds.includes(touristId)
			);

			return {
				excursion,
				participants: participantIds.length,
				paidCount: paidIds.length,
				// Each participant is billed at their own tier, not at one price.
				expectedAmount: sumPrices(excursion, participantIds),
				collectedAmount: sumPrices(excursion, paidIds),
				billable: isBillable(excursion.status)
			};
		});

	const billableLines = lines.filter((line) => line.billable);

	return {
		lines,
		billableCount: billableLines.length,
		excludedCount: lines.length - billableLines.length,
		expectedTotal: billableLines.reduce((total, line) => total + line.expectedAmount, 0),
		collectedTotal: billableLines.reduce((total, line) => total + line.collectedAmount, 0)
	};
}

/** Tourists of the tour who are on the excursion's own participant list. */
export function tourParticipantIds(tour: Tour, excursion: Excursion): string[] {
	return tour.touristIds.filter((touristId) => excursion.touristIds.includes(touristId));
}
