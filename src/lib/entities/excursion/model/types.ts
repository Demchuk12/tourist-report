import type { Attachment } from '$lib/entities/attachment/model/types';
import type { PriceTier } from '$lib/entities/excursion/model/pricing';
import type { ExcursionStatus } from '$lib/entities/excursion/model/status';

export type Excursion = {
	id: string;
	title: string;
	location: string;
	date: string;
	time: string;
	guide: string;
	notes: string;
	/** Set by hand — it is never derived from the date. */
	status: ExcursionStatus;
	/** Ticket prices per participant — adult, child… Never empty. */
	priceTiers: PriceTier[];
	/** The tier every participant gets until the leader picks another one for them. */
	defaultTierId: string;
	/** Tourist id → tier id; absence means the default tier, so enrolment pre-populates nothing. */
	touristTiers: Record<string, string>;
	/**
	 * Who actually goes. Only tourists of the tours this excursion belongs to are
	 * eligible; joining such a tour enrols a tourist here automatically, and the
	 * leader unticks those who skip the excursion.
	 */
	touristIds: string[];
	/** Only the paid participants are stored here — anyone absent from the list is unpaid. */
	paidTouristIds: string[];
	/**
	 * Per-participant remark that belongs to *this* excursion only (allergy, late
	 * pickup, paid in cash…). Keyed by tourist id; a missing or empty entry means
	 * no note, so nothing needs pre-populating when membership changes. A remark
	 * about the person in general belongs on `Tourist.notes` instead.
	 */
	touristNotes: Record<string, string>;
	/** Receipt photos for the group leader's reporting; managed outside the form. */
	receipts: Attachment[];
	createdAt: string;
	updatedAt: string;
};

export type ExcursionDraft = Pick<
	Excursion,
	| 'title'
	| 'location'
	| 'date'
	| 'time'
	| 'guide'
	| 'notes'
	| 'status'
	| 'priceTiers'
	| 'defaultTierId'
>;
