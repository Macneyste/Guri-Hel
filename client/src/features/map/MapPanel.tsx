import { useQuery } from '@tanstack/react-query';
import { X } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormat } from '../../lib/format';
import { Button } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { Skeleton } from '../../ui/States';
import type { Filters } from '../discovery/filters';
import { districtsQuery, mapQuery } from '../discovery/queries';
import { PropertyCard } from '../properties/PropertyCard';
import { listingQuery } from '../properties/queries';
import { toAreas, toBbox, toFeatures, type Camera } from './map-data';

// The map library is larger than the rest of the app, so it loads only when a map is shown.
const MapCanvas = lazy(() => import('./MapCanvas'));

const MOVE_DELAY_MS = 300;
const MAX_PREVIEWS = 10;

function Preview({ code }: { code: string }) {
  const listing = useQuery(listingQuery(code));
  if (listing.isPending) return <Skeleton className="h-32" />;
  return listing.data ? <PropertyCard listing={listing.data.data} /> : null;
}

interface MapPanelProps {
  filters: Filters;
  center: [number, number] | undefined;
  /** Show the whole country instead of one city. */
  national: boolean;
  onSearchArea: (bbox: string) => void;
  onUnavailable: () => void;
}

export function MapPanel({
  filters,
  center,
  national,
  onSearchArea,
  onUnavailable,
}: MapPanelProps) {
  const { t } = useTranslation();
  const { amount, period, words } = useFormat();
  const [selected, setSelected] = useState<string[]>([]);
  const [moved, setMoved] = useState<Camera>();
  const [camera, setCamera] = useState<Camera>();

  useEffect(() => {
    const timer = setTimeout(() => setCamera(moved), MOVE_DELAY_MS);
    return () => clearTimeout(timer);
  }, [moved]);

  const pins = useQuery(mapQuery(filters, camera));
  const data = pins.data?.data;
  const features = useMemo(
    () => toFeatures(data, (pin) => amount(pin.priceMinor) + period(pin.cadence)),
    [data, amount, period],
  );
  const districts = useQuery(districtsQuery(filters.city)).data;
  const areas = useMemo(
    () => toAreas(districts, (district) => words(district.name)),
    [districts, words],
  );
  const area = moved && toBbox(moved);

  return (
    <div className="relative size-full overflow-hidden rounded-card border border-line bg-surface">
      <Suspense fallback={<Skeleton className="size-full" />}>
        <MapCanvas
          features={features}
          areas={areas}
          selected={selected}
          center={center}
          national={national}
          label={t('map.label')}
          buttons={{
            zoomIn: t('map.zoomIn'),
            zoomOut: t('map.zoomOut'),
            north: t('map.north'),
            locate: t('map.locate'),
            fullscreen: t('map.fullscreen'),
            closeFullscreen: t('map.closeFullscreen'),
          }}
          onMove={setMoved}
          onSelect={setSelected}
          onUnavailable={onUnavailable}
        />
      </Suspense>
      <div className="absolute top-3 left-3 flex flex-wrap gap-2 pr-16">
        {area && area !== filters.bbox && (
          <Button onClick={() => onSearchArea(area)}>{t('map.searchArea')}</Button>
        )}
      </div>
      {selected.length > 0 && (
        <section
          aria-label={t('map.selected')}
          className="absolute inset-x-3 bottom-8 max-h-1/2 overflow-y-auto rounded-card bg-surface p-2 shadow-float"
        >
          <IconButton
            label={t('common.close')}
            icon={<X size={20} />}
            className="ml-auto flex"
            onClick={() => setSelected([])}
          />
          <ul className="grid gap-2">
            {selected.slice(0, MAX_PREVIEWS).map((code) => (
              <li key={code}>
                <Preview code={code} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
