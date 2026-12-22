import { detailResponseSchema } from '@gurihel/shared';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation, useParams } from 'react-router';
import { useFormat } from '../../lib/format';
import { errorCode, getJson } from '../../lib/http';
import { Badge } from '../../ui/Badge';
import { Button } from '../../ui/Button';
import { EmptyState, ErrorState, Skeleton } from '../../ui/States';
import { CategoryIcon } from './CategoryIcon';

export function PropertyPage() {
  const { t } = useTranslation();
  const { words, amount, period, date } = useFormat();
  const code = useParams().codeSlug?.slice(0, 9) ?? '';
  const from = (useLocation().state as { search?: string } | null)?.search ?? '';
  const query = useQuery({
    queryKey: ['listing', code],
    queryFn: ({ signal }) => getJson(detailResponseSchema, `/properties/${code}`, { signal }),
  });

  const back = (
    <Link
      to={`/${from}`}
      className="inline-flex min-h-11 items-center gap-2 justify-self-start text-label font-semibold"
    >
      <ArrowLeft size={20} aria-hidden="true" />
      {t('listing.back')}
    </Link>
  );

  if (query.isPending) {
    return (
      <div role="status" className="grid gap-4">
        <span className="sr-only">{t('common.loading')}</span>
        <Skeleton className="h-56" />
        <Skeleton className="h-8 w-1/2" />
        <Skeleton className="h-24" />
      </div>
    );
  }
  if (query.isError) {
    return (
      <div className="grid gap-4">
        {back}
        {errorCode(query.error) === 'NOT_FOUND' ? (
          <EmptyState title={t('listing.unavailable')}>{t('listing.unavailableHint')}</EmptyState>
        ) : (
          <ErrorState
            title={t(`errors.${errorCode(query.error)}`)}
            action={
              <Button onClick={() => void query.refetch()} loading={query.isFetching}>
                {t('common.retry')}
              </Button>
            }
          />
        )}
      </div>
    );
  }

  const listing = query.data.data;
  const facts = [
    t('listing.area', { value: listing.areaM2.toLocaleString('en-US') }),
    listing.bedrooms !== null && t('listing.bedrooms', { count: listing.bedrooms }),
    listing.livingRooms !== null && t('listing.livingRooms', { count: listing.livingRooms }),
    listing.bathrooms !== null && t('listing.bathrooms', { count: listing.bathrooms }),
    listing.kitchens !== null && t('listing.kitchens', { count: listing.kitchens }),
    listing.floors !== null && t('listing.floors', { count: listing.floors }),
  ].filter((fact) => fact !== false);
  const rows: [string, string][] = [
    [t('listing.code'), listing.code],
    [t('search.furnished'), listing.furnished ? t('listing.yes') : t('listing.no')],
    [t('search.parking'), listing.parking ? t('listing.yes') : t('listing.no')],
    [t('listing.published'), date(listing.publishedAt)],
  ];

  return (
    <article className="grid gap-4">
      {back}
      <div className="grid min-h-48 place-items-center content-center gap-2 rounded-card border border-line bg-surface p-6 text-muted">
        <CategoryIcon category={listing.category} size={56} />
        <p className="text-label">{t('listing.noPhotos')}</p>
      </div>
      <header className="grid gap-2">
        <p className="flex flex-wrap gap-2">
          <Badge>{t(`transaction.${listing.transaction}`)}</Badge>
          <Badge>{t(`category.${listing.category}`)}</Badge>
          {listing.demo && <Badge tone="warning">{t('listing.demo')}</Badge>}
        </p>
        <h1 className="text-page">{words(listing.title)}</h1>
        <p className="text-price font-bold tabular-nums">
          {amount(listing.priceMinor)}
          <span className="text-label text-muted">{period(listing.cadence)}</span>
        </p>
      </header>
      <section className="grid gap-3 rounded-card border border-line bg-surface p-4">
        <h2 className="text-title">{t('listing.features')}</h2>
        <ul className="flex flex-wrap gap-2">
          {facts.map((fact) => (
            <li key={fact} className="rounded-full border border-line px-3 py-1 text-label">
              {fact}
            </li>
          ))}
        </ul>
        <dl className="grid gap-2">
          {rows.map(([name, value]) => (
            <div key={name} className="flex justify-between gap-4 border-t border-line pt-2">
              <dt className="text-muted">{name}</dt>
              <dd className="font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
        {listing.approximate && <p className="text-label text-muted">{t('listing.approximate')}</p>}
      </section>
      <section className="grid gap-2 rounded-card border border-line bg-surface p-4">
        <h2 className="text-title">{t('listing.about')}</h2>
        <p className="break-words whitespace-pre-line">{words(listing.description)}</p>
      </section>
      <p className="rounded-control border border-warning p-3 text-label text-warning">
        {t('listing.safety')}
      </p>
    </article>
  );
}
