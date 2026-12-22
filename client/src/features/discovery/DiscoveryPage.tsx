import { CATEGORIES } from '@gurihel/shared';
import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { List, Map as MapIcon, SearchX, SlidersHorizontal } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router';
import { useFormat } from '../../lib/format';
import { errorCode } from '../../lib/http';
import { Button } from '../../ui/Button';
import { Chip } from '../../ui/Chip';
import { Combobox } from '../../ui/Combobox';
import { SegmentedControl } from '../../ui/SegmentedControl';
import { Select } from '../../ui/Select';
import { EmptyState, ErrorState, Skeleton } from '../../ui/States';
import { cx } from '../../ui/cx';
import { MapPanel } from '../map/MapPanel';
import { PropertyCard } from '../properties/PropertyCard';
import { FilterDialog } from './FilterDialog';
import { countHidden, readFilters, toParams, type Filters } from './filters';
import { citiesQuery, listingsQuery } from './queries';

const EVERYWHERE = 'all';
const MAP_TOKEN = import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN as string | undefined;

export function DiscoveryPage() {
  const { t } = useTranslation();
  const { words } = useFormat();
  const [params, setParams] = useSearchParams();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  const [showsMap, setShowsMap] = useState(false);

  const filters = readFilters(params);
  const cities = useQuery(citiesQuery);
  const listings = useInfiniteQuery(listingsQuery(filters));

  // Reads the address now, not the last render, so two quick presses keep both choices.
  const update = (change: Filters) => {
    const latest = readFilters(new URLSearchParams(window.location.search));
    setParams(toParams({ ...latest, ...change }), { preventScrollReset: true });
  };
  const clear = () => setParams({}, { preventScrollReset: true });

  const cards = listings.data?.pages.flatMap((page) => page.data) ?? [];
  const total = listings.data?.pages[0]?.meta.total;
  const hidden = countHidden(filters);
  const mapToken = mapFailed ? undefined : MAP_TOKEN;
  const center = cities.data?.find((city) => city.slug === filters.city)?.center.coordinates;
  const cityOptions = [
    { value: EVERYWHERE, label: t('search.allCities') },
    ...(cities.data ?? []).map((city) => ({
      value: city.slug,
      label: `${words(city.name)} (${city.listings})`,
      aliases: city.aliases,
    })),
  ];

  return (
    <div className="grid gap-4" data-wide={mapToken ? true : undefined}>
      <h1 className="text-page">{t('search.title')}</h1>

      <section
        aria-label={t('search.filters')}
        className="grid min-w-0 gap-4 rounded-card border border-line bg-surface p-4 *:min-w-0"
      >
        <div className="grid items-start gap-4 md:grid-cols-2">
          <Combobox
            label={t('search.city')}
            placeholder={t('search.chooseCity')}
            options={cityOptions}
            value={filters.city ?? EVERYWHERE}
            // Another city has other districts, so an old one must not stay behind.
            onChange={(city) =>
              update({ city: city === EVERYWHERE ? '' : city, district: '', bbox: '' })
            }
            emptyText={t('common.noMatches')}
          />
          <SegmentedControl
            label={t('search.transaction')}
            className="md:mt-6"
            value={filters.transaction ?? 'all'}
            options={[
              { value: 'all', label: t('search.all') },
              { value: 'rent', label: t('transaction.rent') },
              { value: 'sale', label: t('transaction.sale') },
            ]}
            // A rental price says nothing about a sale, so prices reset with the deal.
            onChange={(value) =>
              update({
                transaction: value === 'all' ? '' : value,
                minPrice: '',
                maxPrice: '',
                cadence: '',
              })
            }
          />
        </div>
        <div
          role="group"
          aria-label={t('search.category')}
          className="-mx-4 flex gap-2 overflow-x-auto p-1 px-4 md:mx-0 md:flex-wrap md:px-0"
        >
          <Chip selected={!filters.type} onClick={() => update({ type: '' })}>
            {t('search.all')}
          </Chip>
          {CATEGORIES.map((type) => (
            <Chip key={type} selected={filters.type === type} onClick={() => update({ type })}>
              {t(`category.${type}`)}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Button icon={<SlidersHorizontal size={20} />} onClick={() => setDialogOpen(true)}>
            {t('search.filters')}
            {hidden > 0 && ` (${hidden})`}
          </Button>
          {params.size > 0 && (
            <Button variant="ghost" onClick={clear}>
              {t('search.clear')}
            </Button>
          )}
          {filters.bbox && (
            <Chip selected onClick={() => update({ bbox: '' })}>
              {t('map.clearArea')}
            </Chip>
          )}
          {filters.transaction && (
            <Select
              className="md:ml-auto max-md:w-full"
              label={t('search.sort')}
              value={filters.sort ?? 'newest'}
              onChange={(event) => update({ sort: event.target.value })}
              options={[
                { value: 'newest', label: t('search.newest') },
                { value: 'price_asc', label: t('search.priceAsc') },
                { value: 'price_desc', label: t('search.priceDesc') },
              ]}
            />
          )}
        </div>
      </section>

      <div className={cx(mapToken && 'grid gap-4 min-[1100px]:grid-cols-[38fr_62fr]')}>
        <section
          aria-label={t('search.results')}
          className={cx(
            'grid min-w-0 content-start gap-4',
            mapToken && showsMap && 'max-[1099px]:hidden',
          )}
        >
          <p role="status" className="text-title font-semibold">
            {total === undefined
              ? listings.isPending && t('common.loading')
              : t('search.count', { count: total })}
          </p>
          {!mapToken && <p className="text-label text-muted">{t('search.mapUnavailable')}</p>}

          {listings.isPending && (
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: 4 }, (_item, index) => (
                <Skeleton key={index} className="h-36" />
              ))}
            </div>
          )}
          {listings.isError && (
            <ErrorState
              title={t(`errors.${errorCode(listings.error)}`)}
              action={
                <Button loading={listings.isFetching} onClick={() => void listings.refetch()}>
                  {t('common.retry')}
                </Button>
              }
            />
          )}
          {total === 0 && (
            <EmptyState
              title={t('search.none')}
              icon={<SearchX size={32} aria-hidden="true" />}
              action={<Button onClick={clear}>{t('search.clear')}</Button>}
            >
              {t('search.noneHint')}
            </EmptyState>
          )}
          <ul
            aria-busy={listings.isPlaceholderData}
            className={cx(
              'grid gap-4 aria-busy:opacity-60',
              mapToken ? 'md:max-[1099px]:grid-cols-2' : 'md:grid-cols-2',
            )}
          >
            {cards.map((listing) => (
              <li key={listing.code}>
                <PropertyCard listing={listing} />
              </li>
            ))}
          </ul>
          {listings.hasNextPage && (
            <Button
              className="justify-self-center"
              loading={listings.isFetchingNextPage}
              onClick={() => void listings.fetchNextPage()}
            >
              {t('search.more')}
            </Button>
          )}
        </section>
        {mapToken && (
          <div
            className={cx(
              'h-[calc(100dvh-10rem)] min-[1100px]:sticky min-[1100px]:top-20 min-[1100px]:h-[calc(100dvh-6rem)]',
              !showsMap && 'max-[1099px]:hidden',
            )}
          >
            <MapPanel
              token={mapToken}
              filters={filters}
              center={center}
              onSearchArea={(bbox) => update({ bbox })}
              onUnavailable={() => setMapFailed(true)}
            />
          </div>
        )}
      </div>
      {mapToken && (
        <Button
          variant="primary"
          className="fixed bottom-20 left-1/2 z-10 -translate-x-1/2 shadow-float md:bottom-6 min-[1100px]:hidden"
          icon={
            showsMap ? (
              <List size={20} aria-hidden="true" />
            ) : (
              <MapIcon size={20} aria-hidden="true" />
            )
          }
          onClick={() => setShowsMap(!showsMap)}
        >
          {t(showsMap ? 'map.showList' : 'map.showMap')}
        </Button>
      )}

      <FilterDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        filters={filters}
        onApply={(next) => {
          update(next);
          setDialogOpen(false);
        }}
      />
    </div>
  );
}
