import type { ExcursionStatus } from '$lib/entities/excursion/model/status';
import type { Excursion } from '$lib/entities/excursion/model/types';
import type { TourStatus } from '$lib/entities/tour/model/types';
import type { Locale } from '$lib/paraglide/runtime';
import { DATA_VERSION, type TourReportData } from '$lib/shared/api/tour-report-repository';
import { addDays, getCurrentCalendarPoint } from '$lib/shared/lib/calendar';
import { nowIso } from '$lib/shared/lib/date';

/** Sample records carry this prefix, so they can be told from the leader's own and removed. */
const SAMPLE_PREFIX = 'sample-';

export const isSampleId = (id: string): boolean => id.startsWith(SAMPLE_PREFIX);

/** `from` and `to` are days from today, so the calendar is never out of date. */
type SampleTour = { from: number; to: number; status: TourStatus; people: number[] };
type SampleExcursion = {
	tour: number;
	day: number;
	time: string;
	price: number;
	status: ExcursionStatus;
	/** How many of the participants have paid. */
	paid: number;
};

const TOURS: SampleTour[] = [
	{ from: -2, to: 2, status: 'active', people: [0, 1, 2, 3, 4, 5, 6, 7, 8] },
	{ from: 6, to: 12, status: 'planned', people: [1, 3, 5, 7, 9, 10, 11] },
	{ from: 25, to: 27, status: 'planned', people: [0, 2, 4, 6, 8, 10] },
	{ from: -17, to: -15, status: 'completed', people: [2, 3, 6, 9, 11] }
];

const EXCURSIONS: SampleExcursion[] = [
	{ tour: 0, day: -1, time: '15:00', price: 250, status: 'completed', paid: 7 },
	{ tour: 0, day: 1, time: '18:30', price: 300, status: 'pending', paid: 5 },
	{ tour: 0, day: 2, time: '11:00', price: 350, status: 'pending', paid: 3 },
	{ tour: 1, day: 7, time: '10:00', price: 180, status: 'pending', paid: 2 },
	{ tour: 2, day: 25, time: '12:00', price: 200, status: 'pending', paid: 0 },
	{ tour: 3, day: -16, time: '10:30', price: 220, status: 'completed', paid: 5 }
];

type SampleTexts = {
	people: string[];
	tours: { name: string; destination: string }[];
	excursions: { title: string; location: string; guide: string }[];
	adult: string;
	child: string;
	note: string;
};

const TEXTS: Record<Locale, SampleTexts> = {
	uk: {
		people: [
			'Олена Коваль',
			'Андрій Мельник',
			'Марія Шевчук',
			'Ігор Бондар',
			'Наталія Ткачук',
			'Петро Савчук',
			'Софія Кравець',
			'Юрій Поліщук',
			'Ірина Мороз',
			'Денис Гнатюк',
			'Анна Лисенко',
			'Роман Панчук'
		],
		tours: [
			{ name: 'Львів за пʼять днів', destination: 'Львів' },
			{ name: 'Карпатський тиждень', destination: 'Яремче' },
			{ name: 'Замки Тернопілля', destination: 'Збараж' },
			{ name: 'Камʼянець за вихідні', destination: 'Камʼянець-Подільський' }
		],
		excursions: [
			{ title: 'Підземелля старого міста', location: 'Площа Ринок', guide: 'Ольга Дяків' },
			{ title: 'Вечірня прогулянка дахами', location: 'Ратуша', guide: 'Ольга Дяків' },
			{ title: 'Кавова майстерня', location: 'Вулиця Вірменська', guide: 'Назар Гук' },
			{ title: 'Водоспад Пробій', location: 'Яремче', guide: 'Василь Ґудзь' },
			{ title: 'Збаразький замок', location: 'Збараж', guide: 'Леся Чорна' },
			{ title: 'Фортеця й каньйон', location: 'Старе місто', guide: 'Іван Рудий' }
		],
		adult: 'Дорослий',
		child: 'Дитячий',
		note: 'Приєднається біля ратуші'
	},
	en: {
		people: [
			'Olena Koval',
			'Andrii Melnyk',
			'Mariia Shevchuk',
			'Ihor Bondar',
			'Nataliia Tkachuk',
			'Petro Savchuk',
			'Sofiia Kravets',
			'Yurii Polishchuk',
			'Iryna Moroz',
			'Denys Hnatiuk',
			'Anna Lysenko',
			'Roman Panchuk'
		],
		tours: [
			{ name: 'Lviv in five days', destination: 'Lviv' },
			{ name: 'A week in the Carpathians', destination: 'Yaremche' },
			{ name: 'Castles of Ternopil', destination: 'Zbarazh' },
			{ name: 'Kamianets weekend', destination: 'Kamianets-Podilskyi' }
		],
		excursions: [
			{ title: 'Old town undergrounds', location: 'Rynok Square', guide: 'Olha Diakiv' },
			{ title: 'Rooftops at dusk', location: 'City Hall', guide: 'Olha Diakiv' },
			{ title: 'Coffee workshop', location: 'Virmenska Street', guide: 'Nazar Huk' },
			{ title: 'Probii waterfall', location: 'Yaremche', guide: 'Vasyl Gudz' },
			{ title: 'Zbarazh Castle', location: 'Zbarazh', guide: 'Lesia Chorna' },
			{ title: 'Fortress and canyon', location: 'Old Town', guide: 'Ivan Rudyi' }
		],
		adult: 'Adult',
		child: 'Child',
		note: 'Joins the group at City Hall'
	}
};

/** The tourist who pays the child price and carries a note, to show both. */
const CHILD = 6;
const NOTED = 4;

/** Invented tours, tourists and excursions around today, for a first look at the app. */
export function createSampleData(locale: Locale): TourReportData {
	const texts = TEXTS[locale];
	const now = nowIso();
	const { dateKey: today } = getCurrentCalendarPoint();
	const stamps = { createdAt: now, updatedAt: now };
	const day = (offset: number) => addDays(today, offset);
	const personId = (index: number) => `${SAMPLE_PREFIX}tourist-${index}`;
	const excursionId = (index: number) => `${SAMPLE_PREFIX}excursion-${index}`;

	return {
		version: DATA_VERSION,
		tourists: texts.people.map((fullName, index) => ({
			id: personId(index),
			fullName,
			phone: '',
			email: `tourist${index + 1}@example.com`,
			documentNumber: '',
			notes: '',
			...stamps
		})),
		tours: TOURS.map((tour, index) => ({
			id: `${SAMPLE_PREFIX}tour-${index}`,
			...texts.tours[index],
			startDate: day(tour.from),
			endDate: day(tour.to),
			status: tour.status,
			touristIds: tour.people.map(personId),
			excursionIds: EXCURSIONS.flatMap((item, at) =>
				item.tour === index ? [excursionId(at)] : []
			),
			notes: '',
			...stamps
		})),
		excursions: EXCURSIONS.map((item, index): Excursion => {
			const people = TOURS[item.tour].people;
			return {
				id: excursionId(index),
				...texts.excursions[index],
				date: day(item.day),
				time: item.time,
				notes: '',
				status: item.status,
				priceTiers: [
					{ id: 'adult', label: texts.adult, price: item.price },
					{ id: 'child', label: texts.child, price: item.price * 0.6 }
				],
				defaultTierId: 'adult',
				touristTiers: people.includes(CHILD) ? { [personId(CHILD)]: 'child' } : {},
				touristIds: people.map(personId),
				paidTouristIds: people.slice(0, item.paid).map(personId),
				touristNotes: people.includes(NOTED) ? { [personId(NOTED)]: texts.note } : {},
				receipts: [],
				...stamps
			};
		})
	};
}
