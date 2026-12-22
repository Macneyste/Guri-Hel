import { useQuery } from '@tanstack/react-query';
import { Layers, X } from 'lucide-react';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormat } from '../../lib/format';
import { useTheme } from '../../lib/use-theme';
import { Button } from '../../ui/Button';
import { IconButton } from '../../ui/IconButton';
import { Skeleton } from '../../ui/States';
import type { Filters } from '../discovery/filters';
import { mapQuery } from '../discovery/queries';
import { PropertyCard } from '../properties/PropertyCard';
import { listingQuery } from '../properties/queries';
import { toBbox, toFeatures, type Camera } from './map-data';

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
  token: string;
  filters: Filters;
  center: [number, number] | undefined;
  onSearchArea: (bbox: string) => void;
  onUnavailable: () => void;
}

export function MapPanel({ token, filters, center, onSearchArea, onUnavailable }: MapPanelProps) {
  const { t } = useTranslation();
  const { amount, period } = useFormat();
  const [theme] = useTheme();
  const [satellite, setSatellite] = useState(false);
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
  const area = moved && toBbox(moved);

  return (
    <div className="relative size-full overflow-hidden rounded-card border border-line bg-surface">
      <Suspense fallback={<Skeleton className="size-full" />}>
        <MapCanvas
          token={token}
          look={satellite ? 'satellite' : theme}
          features={features}
          selected={selected}
          center={center}
          label={t('map.label')}
          onMove={setMoved}
          onSelect={setSelected}
          onUnavailable={onUnavailable}
        />
      </Suspense>
      <div className="absolute top-3 left-3 flex flex-wrap gap-2 pr-16">
        <Button
          icon={<Layers size={20} aria-hidden="true" />}
          aria-pressed={satellite}
          onClick={() => setSatellite(!satellite)}
        >
          {t('map.satellite')}
        </Button>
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
