import { listQuerySchema } from '@gurihel/shared';
import { describe, expect, it } from 'vitest';
import { countHidden, readFilters, toParams } from './filters';

const read = (query: string) => readFilters(new URLSearchParams(query));

describe('search filters in the address', () => {
  it('keeps a valid search', () => {
    expect(read('city=garoowe&transaction=rent&type=house')).toEqual({
      city: 'garoowe',
      transaction: 'rent',
      type: 'house',
    });
  });

  it.each([
    'type=castle',
    'city=<script>',
    'minPrice=100',
    'sort=price_asc',
    'city=all&district=hodan',
    'transaction=sale&cadence=night',
    'transaction=rent&minPrice=900&maxPrice=100',
    'bedrooms=-1',
    'unknown=1',
    'minArea=900&maxArea=100',
    'q=a',
    'q=%20%20%20',
    'bbox=1,2,3',
    'bbox=48.6000,8.3000,48.4000,8.5000',
    'bbox=-90.0000,-60.0000,90.0000,60.0000',
  ])('turns the broken search "%s" into one the server accepts', (query) => {
    const filters = read(query);
    expect(read(toParams(filters).toString())).toEqual(filters);
    expect(listQuerySchema.safeParse(filters).success).toBe(true);
  });

  it('starts in Mogadishu and keeps the address short', () => {
    expect(read('')).toEqual({ city: 'muqdisho' });
    expect(toParams(read('')).toString()).toBe('');
    expect(read('city=all')).toEqual({});
    expect(toParams({}).toString()).toBe('city=all');
  });

  it('counts the filters a visitor cannot see on the page', () => {
    expect(countHidden(read('city=garoowe&type=house'))).toBe(0);
    expect(countHidden(read('transaction=rent&maxPrice=500&parking=true'))).toBe(2);
  });
});
