import type { Cadence, Category, Localized, Transaction } from '@gurihel/shared';

interface SeedCity {
  slug: string;
  name: Localized;
  aliases: string[];
  center: [longitude: number, latitude: number];
  districts: string[];
}

const city = (
  so: string,
  en: string,
  center: [number, number],
  districts: string[],
  aliases: string[] = [],
): SeedCity => ({
  slug: so.toLowerCase(),
  name: { so, en },
  aliases: so === en ? aliases : [en, ...aliases],
  center,
  districts,
});

export const CITIES: SeedCity[] = [
  city(
    'Muqdisho',
    'Mogadishu',
    [45.3182, 2.0469],
    ['Hodan', 'Waaberi', 'Wadajir', 'Xamar Weyne'],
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
