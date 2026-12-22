import { bboxSchema, CADENCES, CATEGORIES, SORTS, TRANSACTIONS } from '@gurihel/shared';

/** The address bar owns the search, so a link, a refresh and the back button all keep it. */
const RULES = {
  city: /^[a-z0-9-]{1,60}$/,
  district: /^[a-z0-9-]{1,60}$/,
  transaction: TRANSACTIONS,
  type: CATEGORIES,
  cadence: CADENCES,
  minPrice: /^\d{1,8}$/,
  maxPrice: /^\d{1,8}$/,
  bedrooms: /^\d$/,
  bathrooms: /^\d$/,
  livingRooms: /^\d$/,
  kitchens: /^\d$/,
  minArea: /^\d{1,8}$/,
  maxArea: /^\d{1,8}$/,
  q: /^\S.{0,78}\S$/,
  furnished: ['true'],
  parking: ['true'],
  sort: SORTS,
  /** The area of "search this area". A visitor's own position is never written here. */
  bbox: /^-?\d{1,3}\.\d{4}(,-?\d{1,3}\.\d{4}){3}$/,
} as const satisfies Record<string, RegExp | readonly string[]>;

/** The city a visitor sees first. Other cities stay one choice away. */
export const LAUNCH_CITY = 'muqdisho';
/** In the address only: the whole country. Inside the app that is simply no city. */
export const EVERYWHERE = 'all';

export type FilterName = keyof typeof RULES;
export type Filters = Partial<Record<FilterName, string>>;
const NAMES = Object.keys(RULES) as FilterName[];

function isValid(name: FilterName, value: string) {
  const rule: RegExp | readonly string[] = RULES[name];
  return rule instanceof RegExp ? rule.test(value) : rule.includes(value);
}

/** Drops unknown and broken values and combinations, so an old link still shows something useful. */
export function readFilters(params: URLSearchParams): Filters {
  const filters: Filters = {};
  for (const name of NAMES) {
    const value = params.get(name);
    if (value !== null && isValid(name, value)) filters[name] = value;
  }
  filters.city ??= LAUNCH_CITY;
  if (filters.city === EVERYWHERE) delete filters.city;
  return normalize(filters);
}

export function normalize(input: Filters): Filters {
  const filters: Filters = {};
  for (const name of NAMES) if (input[name]) filters[name] = input[name];

  if (!filters.city) delete filters.district;
  if (!bboxSchema.safeParse(filters.bbox).success) delete filters.bbox;
  // Prices are compared only inside one kind of deal and one period.
  if (!filters.transaction) {
    delete filters.minPrice;
    delete filters.maxPrice;
    if (filters.sort !== 'newest') delete filters.sort;
  }
  if (filters.transaction !== 'rent') delete filters.cadence;
  if (Number(filters.minPrice ?? 0) > Number(filters.maxPrice ?? Infinity)) delete filters.minPrice;
  if (Number(filters.minArea ?? 0) > Number(filters.maxArea ?? Infinity)) delete filters.minArea;
  if (filters.sort === 'newest') delete filters.sort;
  return filters;
}

export function toParams(filters: Filters) {
  const { city = EVERYWHERE, ...rest } = normalize(filters);
  return new URLSearchParams({ ...(city !== LAUNCH_CITY && { city }), ...rest });
}

/** Filters that live inside the dialog and are not visible on the page. */
export const countHidden = (filters: Filters) =>
  (
    [
      'district',
      'cadence',
      'minPrice',
      'maxPrice',
      'bedrooms',
      'bathrooms',
      'livingRooms',
      'kitchens',
      'minArea',
      'maxArea',
      'q',
      'furnished',
    ] as const
  ).filter((name) => filters[name]).length + (filters.parking ? 1 : 0);
