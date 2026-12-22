import type { ListingCard } from '@gurihel/shared';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'react-router';
import { useFormat } from '../../lib/format';
import { Badge } from '../../ui/Badge';
import { CategoryIcon } from './CategoryIcon';

export const listingPath = (listing: Pick<ListingCard, 'code' | 'slug'>) =>
  `/property/${listing.code}-${listing.slug}`;

export function PropertyCard({ listing }: { listing: ListingCard }) {
  const { t } = useTranslation();
  const { words, amount, period } = useFormat();
  const location = useLocation();
  const facts = [
    t('listing.area', { value: listing.areaM2.toLocaleString('en-US') }),
    listing.bedrooms !== null && t('listing.bedrooms', { count: listing.bedrooms }),
    listing.bathrooms !== null && t('listing.bathrooms', { count: listing.bathrooms }),
  ].filter(Boolean);

  return (
    <article className="relative flex gap-4 rounded-card border border-line bg-surface p-4 focus-within:border-action hover:border-action">
      <div className="grid size-24 shrink-0 place-items-center rounded-control bg-canvas text-muted">
        <CategoryIcon category={listing.category} size={36} />
      </div>
      <div className="grid min-w-0 content-start gap-1">
        <p className="text-price font-bold tabular-nums">
          {amount(listing.priceMinor)}
          <span className="text-label font-semibold text-muted">{period(listing.cadence)}</span>
        </p>
        <h3 className="font-body font-semibold">
          {/* The link covers the whole card, but its name stays short. */}
          <Link
            to={listingPath(listing)}
            state={{ search: location.search }}
            className="after:absolute after:inset-0"
          >
            {words(listing.title)}
          </Link>
        </h3>
        <p className="text-label text-muted">{facts.join(' · ')}</p>
        <p className="mt-1 flex flex-wrap gap-2">
          <Badge>{t(`transaction.${listing.transaction}`)}</Badge>
          {listing.demo && <Badge tone="warning">{t('listing.demo')}</Badge>}
        </p>
      </div>
    </article>
  );
}
