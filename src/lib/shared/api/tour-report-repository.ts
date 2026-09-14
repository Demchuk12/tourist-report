import type { Attachment } from '$lib/entities/attachment/model/types';
import type { PriceTier } from '$lib/entities/excursion/model/pricing';
import type { Excursion } from '$lib/entities/excursion/model/types';
import type { Tour } from '$lib/entities/tour/model/types';
import type { Tourist } from '$lib/entities/tourist/model/types';
import { createId } from '$lib/shared/lib/id';

/** Bump when the stored shape changes, and extend `parseTourReportData` to migrate. */
export const DATA_VERSION = 3;

export type TourReportData = {
	version: typeof DATA_VERSION;
	tours: Tour[];
	tourists: Tourist[];
	excursions: Excursion[];
};

export interface TourReportRepository {
	load(): Promise<TourReportData>;
	save(data: TourReportData): Promise<void>;
}

type StoredShape = {
	version?: unknown;
	tours?: unknown;
	tourists?: unknown;
	excursions?: unknown;
};

/**
 * Stored records are only as trustworthy as whatever wrote them — an older
 * build, a hand-seeded document, a partial write. Every field is therefore
 * optional on the way in and defaulted on the way out.
 */
type Loose<T> = { [K in keyof T]?: unknown };

const text = (value: unknown): string => (typeof value === 'string' ? value : '');
const idList = (value: unknown): string[] =>
	Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
const noteMap = (value: unknown): Record<string, string> => {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

	const notes: Record<string, string> = {};
	for (const [id, note] of Object.entries(value as Record<string, unknown>)) {
		if (typeof note === 'string' && note.trim()) notes[id] = note;
	}
	return notes;
};
const amount = (value: unknown): number =>
	typeof value === 'number' && !Number.isNaN(value) ? value : 0;

/**
 * Validates and upgrades whatever is on disk. Returns null when the value is
 * not recognisable data at all, so callers can fall back to an empty document.
 */
export function parseTourReportData(value: unknown): TourReportData | null {
	if (!value || typeof value !== 'object') return null;

	const data = value as StoredShape;
	if (data.version !== 1 && data.version !== 2 && data.version !== DATA_VERSION) return null;
	if (!Array.isArray(data.tours) || !Array.isArray(data.tourists)) return null;
	if (!Array.isArray(data.excursions)) return null;

	const tours = (data.tours as Loose<Tour>[]).map(normalizeTour);

	return {
		version: DATA_VERSION,
		tours,
		tourists: (data.tourists as Loose<Tourist>[]).map(normalizeTourist),
		excursions: (data.excursions as Loose<Excursion>[]).map((excursion) =>
			normalizeExcursion(excursion, tours)
		)
	};
}

function normalizeTour(tour: Loose<Tour>): Tour {
	return {
		id: text(tour.id),
		name: text(tour.name),
		destination: text(tour.destination),
		startDate: text(tour.startDate),
		endDate: text(tour.endDate),
		status: isTourStatus(tour.status) ? tour.status : 'planned',
		// Missing relation arrays were the cause of a blank tour page: every
		// consumer calls .includes() on these without checking.
		touristIds: idList(tour.touristIds),
		excursionIds: idList(tour.excursionIds),
		notes: text(tour.notes),
		createdAt: text(tour.createdAt),
		updatedAt: text(tour.updatedAt)
	};
}

function normalizeTourist(tourist: Loose<Tourist>): Tourist {
	return {
		id: text(tourist.id),
		fullName: text(tourist.fullName),
		phone: text(tourist.phone),
		email: text(tourist.email),
		documentNumber: text(tourist.documentNumber),
		notes: text(tourist.notes),
		createdAt: text(tourist.createdAt),
		updatedAt: text(tourist.updatedAt)
	};
}

function normalizeExcursion(excursion: Loose<Excursion>, tours: Tour[]): Excursion {
	const id = text(excursion.id);
	// `price` is the pre-tier shape and no longer part of the type.
	const legacyPrice = amount((excursion as { price?: unknown }).price);
	const priceTiers = normalizeTiers(excursion.priceTiers, legacyPrice);

	return {
		id,
		title: text(excursion.title),
		location: text(excursion.location),
		date: text(excursion.date),
		time: text(excursion.time),
		guide: text(excursion.guide),
		notes: text(excursion.notes),
		// Before price tiers an excursion had one `price`; it becomes the unnamed
		// base tier, so old documents keep charging exactly what they charged.
		priceTiers,
		defaultTierId: priceTiers.some((tier) => tier.id === text(excursion.defaultTierId))
			? text(excursion.defaultTierId)
			: priceTiers[0].id,
		touristTiers: tierAssignments(excursion.touristTiers, priceTiers),
		// Literals rather than imported constants: `shared` must not depend on
		// `entities` at runtime. The types still check the values.
		status: isExcursionStatus(excursion.status) ? excursion.status : 'pending',
		// Before v3 everyone in a tour went on every excursion of that tour, so a
		// missing list is upgraded to exactly that; an empty one stays empty.
		touristIds: Array.isArray(excursion.touristIds)
			? idList(excursion.touristIds)
			: enrolledThroughTours(id, tours),
		paidTouristIds: idList(excursion.paidTouristIds),
		// Added after v3; documents written before it simply carry no notes.
		touristNotes: noteMap(excursion.touristNotes),
		receipts: Array.isArray(excursion.receipts) ? (excursion.receipts as Attachment[]) : [],
		createdAt: text(excursion.createdAt),
		updatedAt: text(excursion.updatedAt)
	};
}

/** Always yields at least one tier, so `priceTiers[0]` is safe everywhere above. */
function normalizeTiers(value: unknown, legacyPrice: number): PriceTier[] {
	const tiers = Array.isArray(value)
		? value
				.filter((tier): tier is Record<string, unknown> => !!tier && typeof tier === 'object')
				.map((tier) => ({
					id: text(tier.id) || createId(),
					label: text(tier.label),
					price: amount(tier.price)
				}))
		: [];

	return tiers.length ? tiers : [{ id: 'base', label: '', price: legacyPrice }];
}

/** Assignments pointing at a tier that no longer exists fall back to the default. */
function tierAssignments(value: unknown, tiers: PriceTier[]): Record<string, string> {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return {};

	const assignments: Record<string, string> = {};
	for (const [touristId, tierId] of Object.entries(value as Record<string, unknown>)) {
		if (typeof tierId === 'string' && tiers.some((tier) => tier.id === tierId)) {
			assignments[touristId] = tierId;
		}
	}
	return assignments;
}

function enrolledThroughTours(excursionId: string, tours: Tour[]): string[] {
	const ids = new Set<string>();
	for (const tour of tours) {
		if (!tour.excursionIds.includes(excursionId)) continue;
		for (const touristId of tour.touristIds) ids.add(touristId);
	}
	return [...ids];
}

function isTourStatus(value: unknown): value is Tour['status'] {
	return value === 'planned' || value === 'active' || value === 'completed';
}

function isExcursionStatus(value: unknown): value is Excursion['status'] {
	return value === 'pending' || value === 'completed' || value === 'cancelled';
}

export function createEmptyData(): TourReportData {
	return { version: DATA_VERSION, tours: [], tourists: [], excursions: [] };
}
