import { defaultTier } from '$lib/entities/excursion/model/pricing';
import type { ExcursionStatus } from '$lib/entities/excursion/model/status';
import type { ExcursionDraft } from '$lib/entities/excursion/model/types';
import type { TourDraft } from '$lib/entities/tour/model/types';
import type { TouristDraft } from '$lib/entities/tourist/model/types';
import { createId } from '$lib/shared/lib/id';
import { nowIso } from '$lib/shared/lib/date';
import { compressImage } from '$lib/shared/lib/image';
import type { AttachmentRepository } from '$lib/shared/api/attachment-repository';
import {
	createEmptyData,
	type TourReportData,
	type TourReportRepository
} from '$lib/shared/api/tour-report-repository';

export class TourReportStore {
	data = $state<TourReportData>(createEmptyData());
	ready = $state(false);

	#saveQueue = Promise.resolve();

	constructor(
		private readonly repository: TourReportRepository,
		private readonly attachments: AttachmentRepository
	) {}

	async init(): Promise<void> {
		this.data = await this.repository.load();
		this.ready = true;
	}

	createTour(draft: TourDraft): void {
		const now = nowIso();
		this.data.tours.unshift({ ...draft, id: createId(), createdAt: now, updatedAt: now });
		this.#enrol(draft.touristIds, draft.excursionIds);
		this.persist();
	}

	updateTour(id: string, draft: TourDraft): void {
		const tour = this.data.tours.find((item) => item.id === id);
		if (!tour) return;

		const before = { touristIds: [...tour.touristIds], excursionIds: [...tour.excursionIds] };
		Object.assign(tour, draft, { updatedAt: nowIso() });

		// Only the pairs this edit actually created or broke change — anyone the
		// leader already unticked from an excursion stays unticked.
		const addedTourists = tour.touristIds.filter((item) => !before.touristIds.includes(item));
		const addedExcursions = tour.excursionIds.filter((item) => !before.excursionIds.includes(item));
		this.#enrol(addedTourists, tour.excursionIds);
		this.#enrol(tour.touristIds, addedExcursions);
		this.#withdraw(
			before.touristIds.filter((item) => !tour.touristIds.includes(item)),
			before.excursionIds
		);
		this.#withdraw(
			before.touristIds,
			before.excursionIds.filter((item) => !tour.excursionIds.includes(item))
		);
		this.persist();
	}

	deleteTour(id: string): void {
		const tour = this.data.tours.find((item) => item.id === id);
		this.data.tours = this.data.tours.filter((item) => item.id !== id);
		if (tour) this.#withdraw(tour.touristIds, tour.excursionIds);
		this.persist();
	}

	/**
	 * Excursion participation is a subset of tour membership: a tourist who joins
	 * a tour goes on all its excursions until the leader unticks them, and one
	 * who leaves is dropped from every excursion no other tour still gives access to.
	 */
	#enrol(touristIds: string[], excursionIds: string[]): void {
		if (!touristIds.length || !excursionIds.length) return;
		const now = nowIso();

		for (const excursion of this.data.excursions) {
			if (!excursionIds.includes(excursion.id)) continue;
			const missing = touristIds.filter((id) => !excursion.touristIds.includes(id));
			if (!missing.length) continue;

			excursion.touristIds = [...excursion.touristIds, ...missing];
			excursion.updatedAt = now;
		}
	}

	#withdraw(touristIds: string[], excursionIds: string[]): void {
		if (!touristIds.length || !excursionIds.length) return;
		const now = nowIso();

		for (const excursion of this.data.excursions) {
			if (!excursionIds.includes(excursion.id)) continue;
			const eligible = this.#eligibleTouristIds(excursion.id);
			const kept = excursion.touristIds.filter(
				(id) => !touristIds.includes(id) || eligible.includes(id)
			);
			if (kept.length === excursion.touristIds.length) continue;

			excursion.touristIds = kept;
			excursion.updatedAt = now;
		}
	}

	#eligibleTouristIds(excursionId: string): string[] {
		return this.data.tours
			.filter((tour) => tour.excursionIds.includes(excursionId))
			.flatMap((tour) => tour.touristIds);
	}

	createTourist(draft: TouristDraft, tourIds: string[] = []): void {
		const now = nowIso();
		const id = createId();

		this.data.tourists.unshift({ ...draft, id, createdAt: now, updatedAt: now });
		this.#assignTouristToTours(id, tourIds);
		this.persist();
	}

	updateTourist(id: string, draft: TouristDraft, tourIds?: string[]): void {
		const tourist = this.data.tourists.find((item) => item.id === id);
		if (!tourist) return;

		Object.assign(tourist, draft, { updatedAt: nowIso() });
		if (tourIds) this.#assignTouristToTours(id, tourIds);
		this.persist();
	}

	/**
	 * Tour membership lives on `Tour.touristIds` — the tourist form edits it from
	 * the other side rather than mirroring the relation onto the tourist, which
	 * would give the same fact two places to disagree.
	 */
	#assignTouristToTours(touristId: string, tourIds: string[]): void {
		const now = nowIso();
		const leftExcursionIds: string[] = [];

		for (const tour of this.data.tours) {
			const shouldBelong = tourIds.includes(tour.id);
			const belongs = tour.touristIds.includes(touristId);
			if (shouldBelong === belongs) continue;

			tour.touristIds = shouldBelong
				? [...tour.touristIds, touristId]
				: tour.touristIds.filter((id) => id !== touristId);
			tour.updatedAt = now;

			if (shouldBelong) this.#enrol([touristId], tour.excursionIds);
			else leftExcursionIds.push(...tour.excursionIds);
		}

		// Withdraw after every tour is updated, so a tour the tourist still
		// belongs to keeps them enrolled.
		this.#withdraw([touristId], leftExcursionIds);
	}

	deleteTourist(id: string): void {
		this.data.tourists = this.data.tourists.filter((item) => item.id !== id);
		for (const tour of this.data.tours) {
			tour.touristIds = tour.touristIds.filter((touristId) => touristId !== id);
		}
		for (const excursion of this.data.excursions) {
			excursion.touristIds = excursion.touristIds.filter((touristId) => touristId !== id);
			excursion.paidTouristIds = excursion.paidTouristIds.filter((touristId) => touristId !== id);
			delete excursion.touristNotes[id];
			delete excursion.touristTiers[id];
		}
		this.persist();
	}

	createExcursion(draft: ExcursionDraft): void {
		const now = nowIso();
		this.data.excursions.unshift({
			...draft,
			id: createId(),
			touristIds: [],
			paidTouristIds: [],
			touristNotes: {},
			touristTiers: {},
			receipts: [],
			createdAt: now,
			updatedAt: now
		});
		this.persist();
	}

	updateExcursion(id: string, draft: ExcursionDraft): void {
		const excursion = this.data.excursions.find((item) => item.id === id);
		if (!excursion) return;

		Object.assign(excursion, draft, { updatedAt: nowIso() });

		// Editing the tiers can delete one that participants were assigned to;
		// those fall back to the default rather than keeping a dangling id.
		excursion.defaultTierId = defaultTier(excursion).id;
		for (const [touristId, tierId] of Object.entries(excursion.touristTiers)) {
			if (!excursion.priceTiers.some((tier) => tier.id === tierId)) {
				delete excursion.touristTiers[touristId];
			}
		}

		this.persist();
	}

	deleteExcursion(id: string): void {
		const excursion = this.data.excursions.find((item) => item.id === id);

		this.data.excursions = this.data.excursions.filter((item) => item.id !== id);
		for (const tour of this.data.tours) {
			tour.excursionIds = tour.excursionIds.filter((excursionId) => excursionId !== id);
		}
		this.persist();

		// Fire-and-forget: an orphaned blob only wastes space, it never breaks the document.
		if (excursion?.receipts.length) {
			void this.attachments.remove(excursion.receipts.map((receipt) => receipt.id));
		}
	}

	/** Stores a downscaled copy of the photo and records its metadata on the excursion. */
	async addExcursionReceipt(excursionId: string, file: File): Promise<void> {
		const excursion = this.data.excursions.find((item) => item.id === excursionId);
		if (!excursion) return;

		const blob = await compressImage(file);
		const id = createId();

		// Write the blob first: metadata pointing at a missing blob is the worse failure.
		await this.attachments.save(id, blob);

		excursion.receipts.push({
			id,
			name: file.name,
			mimeType: blob.type || file.type,
			size: blob.size,
			createdAt: nowIso()
		});
		excursion.updatedAt = nowIso();
		this.persist();
	}

	setExcursionStatus(id: string, status: ExcursionStatus): void {
		const excursion = this.data.excursions.find((item) => item.id === id);
		if (!excursion || excursion.status === status) return;

		excursion.status = status;
		excursion.updatedAt = nowIso();
		this.persist();
	}

	/** Replaces the participant list; ids outside the excursion's tours are dropped. */
	setExcursionParticipants(id: string, touristIds: string[]): void {
		const excursion = this.data.excursions.find((item) => item.id === id);
		if (!excursion) return;

		const eligible = this.#eligibleTouristIds(id);
		const next = touristIds.filter((touristId) => eligible.includes(touristId));
		const same =
			next.length === excursion.touristIds.length &&
			next.every((touristId) => excursion.touristIds.includes(touristId));
		if (same) return;

		excursion.touristIds = next;
		excursion.updatedAt = nowIso();
		this.persist();
	}

	setExcursionPayment(excursionId: string, touristId: string, paid: boolean): void {
		const excursion = this.data.excursions.find((item) => item.id === excursionId);
		if (!excursion) return;

		const alreadyPaid = excursion.paidTouristIds.includes(touristId);
		if (alreadyPaid === paid) return;

		excursion.paidTouristIds = paid
			? [...excursion.paidTouristIds, touristId]
			: excursion.paidTouristIds.filter((id) => id !== touristId);
		excursion.updatedAt = nowIso();
		this.persist();
	}

	/**
	 * Which ticket price a participant pays on this excursion. The default tier
	 * is stored as an absence, so changing the excursion's default re-prices
	 * everyone who was never given a tier of their own.
	 */
	setExcursionTouristTier(excursionId: string, touristId: string, tierId: string): void {
		const excursion = this.data.excursions.find((item) => item.id === excursionId);
		if (!excursion) return;

		const known = excursion.priceTiers.some((tier) => tier.id === tierId);
		const next = known && tierId !== excursion.defaultTierId ? tierId : '';
		const current = excursion.touristTiers[touristId] ?? '';
		if (next === current) return;

		if (next) excursion.touristTiers[touristId] = next;
		else delete excursion.touristTiers[touristId];

		excursion.updatedAt = nowIso();
		this.persist();
	}

	/**
	 * A note scoped to one excursion — it is stored on the excursion, not on the
	 * tourist, so the same person can carry different remarks on two trips.
	 * An empty note removes the entry rather than storing a blank string.
	 */
	setExcursionTouristNote(excursionId: string, touristId: string, note: string): void {
		const excursion = this.data.excursions.find((item) => item.id === excursionId);
		if (!excursion) return;

		const next = note.trim();
		const current = excursion.touristNotes[touristId] ?? '';
		if (next === current) return;

		if (next) excursion.touristNotes[touristId] = next;
		else delete excursion.touristNotes[touristId];

		excursion.updatedAt = nowIso();
		this.persist();
	}

	/** UI reads binaries through the store, never through the repository directly. */
	readAttachment(id: string): Promise<Blob | null> {
		return this.attachments.load(id);
	}

	async deleteExcursionReceipt(excursionId: string, attachmentId: string): Promise<void> {
		const excursion = this.data.excursions.find((item) => item.id === excursionId);
		if (!excursion) return;

		excursion.receipts = excursion.receipts.filter((receipt) => receipt.id !== attachmentId);
		excursion.updatedAt = nowIso();
		this.persist();

		await this.attachments.remove([attachmentId]);
	}

	/** Adds ready-made records next to whatever is already there. */
	addRecords({ tours, tourists, excursions }: TourReportData): void {
		this.data.tours.push(...tours);
		this.data.tourists.push(...tourists);
		this.data.excursions.push(...excursions);
		this.persist();
	}

	/** Deletes every record the predicate picks, with its relations, as deleting by hand would. */
	deleteRecords(matches: (id: string) => boolean): void {
		const ids = (items: { id: string }[]) => items.map((item) => item.id).filter(matches);
		for (const id of ids(this.data.tours)) this.deleteTour(id);
		for (const id of ids(this.data.excursions)) this.deleteExcursion(id);
		for (const id of ids(this.data.tourists)) this.deleteTourist(id);
	}

	private persist(): void {
		const snapshot = $state.snapshot(this.data);
		this.#saveQueue = this.#saveQueue
			.catch(() => undefined)
			.then(() => this.repository.save(snapshot));
	}
}
