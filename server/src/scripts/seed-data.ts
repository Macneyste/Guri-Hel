import type { Cadence, Category, Localized, Transaction } from '@gurihel/shared';

interface SeedDistrict {
  name: Localized;
  /** Where demo listings go. Without it, no listing is placed there. */
  center?: [longitude: number, latitude: number];
}

interface SeedCity {
  slug: string;
  name: Localized;
  aliases: string[];
  center: [longitude: number, latitude: number];
  districts: SeedDistrict[];
}

const city = (
  so: string,
  en: string,
  center: [number, number],
  districts: (string | SeedDistrict)[],
  aliases: string[] = [],
): SeedCity => ({
  slug: so.toLowerCase(),
  name: { so, en },
  aliases: so === en ? aliases : [en, ...aliases],
  center,
  districts: districts.map((entry) =>
    typeof entry === 'string' ? { name: { so: entry, en: entry } } : entry,
  ),
});

const district = (so: string, en: string, center?: [number, number]): SeedDistrict => ({
  name: { so, en },
  ...(center && { center }),
});

/**
 * Mogadishu is the launch city, so it comes first and has every district. District centers are
 * from OpenStreetMap. Add another city by adding one entry here.
 */
export const CITIES: SeedCity[] = [
  city(
    'Muqdisho',
    'Mogadishu',
    [45.3182, 2.0469],
    [
      district('Hodan', 'Hodan', [45.3061, 2.039]),
      district('Waaberi', 'Waberi', [45.3217, 2.0311]),
      district('Wadajir', 'Wadajir', [45.2852, 2.0262]),
      district('Dharkenley', 'Dharkenley', [45.2642, 2.0315]),
      district('Dayniile', 'Daynile', [45.2853, 2.0576]),
      district('Warta Nabadda', 'Warta Nabada', [45.3319, 2.0525]),
      district('Hawl Wadaag', 'Hawl Wadag', [45.3234, 2.0503]),
      district('Xamar Jajab', 'Hamar Jajab', [45.3291, 2.0291]),
      district('Xamar Weyne', 'Hamar Weyne', [45.3387, 2.0331]),
      district('Boondheere', 'Bondhere', [45.3412, 2.0462]),
      district('Kaaraan', 'Karan', [45.368, 2.051]),
      district('Yaaqshiid', 'Yaqshid', [45.3449, 2.0569]),
      district('Heliwaa', 'Heliwa', [45.3867, 2.0838]),
      district('Kaxda', 'Kahda', [45.2347, 2.0274]),
      district('Shibis', 'Shibis', [45.3499, 2.0474]),
      district('Cabdicasiis', 'Abdiaziz', [45.36, 2.0404]),
      district('Shangaani', 'Shangani', [45.3476, 2.036]),
      // Districts since 2024. OpenStreetMap does not show them yet, so they have no center.
      district('Gubadley', 'Gubadley'),
      district('Daarusalaam', 'Darussalam'),
      district('Garasbaaley', 'Garasbaley'),
    ],
    ['Xamar'],
  ),
  city('Garoowe', 'Garowe', [48.4845, 8.4054], ['Hodan', 'Waaberi', 'Israac', 'Waaciye']),
  city('Hargeysa', 'Hargeisa', [44.065, 9.56], ['Koodbuur', 'Gacan Libaax', 'Maxamuud Haybe']),
  city('Boosaaso', 'Bosaso', [49.1816, 11.2842], ['Laanta Hawada', 'Biyo Kulule'], ['Bossaso']),
  city('Kismaayo', 'Kismayo', [42.5454, -0.3582], ['Farjano', 'Calanley'], ['Kismayu']),
  city('Baydhabo', 'Baidoa', [43.6498, 3.1138], ['Isha', 'Berdaale']),
  city('Beledweyne', 'Beledweyne', [45.2036, 4.7358], ['Hawo Taako', 'Koshin'], ['Belet Weyne']),
  city('Gaalkacyo', 'Galkayo', [47.4308, 6.7697], ['Garsoor', 'Israac'], ['Galkacyo']),
  city('Burco', 'Burao', [45.5336, 9.5221], ['Maxamed Cali', 'Lixle']),
  city('Marka', 'Merca', [44.7719, 1.7159], ['Cayn', 'Buulo Jaan'], ['Marca']),
  city('Jowhar', 'Jowhar', [45.5005, 2.7809], ['Hantiwadaag', 'Horseed'], ['Giohar']),
  city('Dhuusamareeb', 'Dhusamareb', [46.3862, 5.5361], ['Waaberi', 'Horseed']),
  city('Laascaanood', 'Las Anod', [47.3597, 8.4774], ['Samaale', 'Xoriyo'], ['Laas Caanood']),
  city('Berbera', 'Berbera', [45.0143, 10.4396], ['Shacabka', 'Burco Duuray']),
];

interface SeedDeal {
  transaction: Transaction;
  cadence: Cadence;
  range: readonly [min: number, max: number];
}

interface SeedKind {
  category: Category;
  name: Localized;
  rooms: boolean;
  area: [min: number, max: number];
  /** Whole US dollars for each deal the category supports. */
  prices: SeedDeal[];
}

const rent = (min: number, max: number) =>
  ({ transaction: 'rent', cadence: 'month', range: [min, max] }) as const;
const sale = (min: number, max: number) =>
  ({ transaction: 'sale', cadence: 'total', range: [min, max] }) as const;

export const KINDS: SeedKind[] = [
  {
    category: 'house',
    name: { so: 'Guri', en: 'House' },
    rooms: true,
    area: [150, 500],
    prices: [rent(200, 900), sale(30_000, 120_000)],
  },
  {
    category: 'apartment',
    name: { so: 'Dabaq', en: 'Apartment' },
    rooms: true,
    area: [60, 180],
    prices: [rent(150, 700), sale(25_000, 90_000)],
  },
  {
    category: 'room',
    name: { so: 'Hal qol', en: 'Single room' },
    rooms: true,
    area: [12, 30],
    prices: [rent(40, 120)],
  },
  {
    category: 'villa',
    name: { so: 'Villa', en: 'Villa' },
    rooms: true,
    area: [350, 900],
    prices: [rent(800, 2_500), sale(90_000, 350_000)],
  },
  {
    category: 'shop',
    name: { so: 'Dukaan', en: 'Shop' },
    rooms: false,
    area: [15, 90],
    prices: [rent(80, 600)],
  },
  {
    category: 'office',
    name: { so: 'Xafiis', en: 'Office' },
    rooms: false,
    area: [25, 250],
    prices: [rent(150, 1_500)],
  },
  {
    category: 'hotel',
    name: { so: 'Hoteel', en: 'Hotel' },
    rooms: true,
    area: [18, 45],
    prices: [{ transaction: 'rent', cadence: 'night', range: [20, 90] }],
  },
  {
    category: 'warehouse',
    name: { so: 'Bakhaar', en: 'Warehouse' },
    rooms: false,
    area: [200, 1_500],
    prices: [rent(300, 2_500)],
  },
  {
    category: 'land',
    name: { so: 'Dhul', en: 'Land' },
    rooms: false,
    area: [200, 2_000],
    prices: [sale(5_000, 80_000)],
  },
  {
    category: 'farm',
    name: { so: 'Beer', en: 'Farm' },
    rooms: false,
    area: [5_000, 60_000],
    prices: [sale(10_000, 150_000)],
  },
];
