import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useFormat } from '../../lib/format';
import { Button } from '../../ui/Button';
import { Checkbox } from '../../ui/Checkbox';
import { Dialog } from '../../ui/Dialog';
import { PriceRange } from '../../ui/PriceRange';
import { Select } from '../../ui/Select';
import type { FilterName, Filters } from './filters';
import { districtsQuery } from './queries';

interface FilterFormProps {
  filters: Filters;
  onApply: (filters: Filters) => void;
}

function FilterForm({ filters, onApply }: FilterFormProps) {
  const { t } = useTranslation();
  const { words } = useFormat();
  const [draft, setDraft] = useState(filters);
  const districts = useQuery(districtsQuery(filters.city));

  const set = (name: FilterName, value: string) => setDraft({ ...draft, [name]: value });
  const wrongOrder =
    Boolean(draft.minPrice && draft.maxPrice) && Number(draft.minPrice) > Number(draft.maxPrice);
  const amounts = [
    { value: '', label: t('search.any') },
    ...[1, 2, 3, 4, 5].map((count) => ({
      value: String(count),
      label: t('search.atLeast', { count }),
    })),
  ];

  return (
    <form
      className="grid gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!wrongOrder) onApply(draft);
      }}
    >
      {filters.city && (
        <Select
          label={t('search.district')}
          value={draft.district ?? ''}
          onChange={(event) => set('district', event.target.value)}
          options={[
            { value: '', label: t('search.allDistricts') },
            ...(districts.data ?? []).map(({ slug, name }) => ({
              value: slug,
              label: words(name),
            })),
          ]}
        />
      )}
      {filters.transaction ? (
        <PriceRange
          legend={t('search.price')}
          minLabel={t('common.minimum')}
          maxLabel={t('common.maximum')}
          value={{ min: draft.minPrice ?? '', max: draft.maxPrice ?? '' }}
          onChange={({ min, max }) =>
            setDraft({ ...draft, minPrice: min.slice(0, 8), maxPrice: max.slice(0, 8) })
          }
          error={wrongOrder ? t('search.priceOrder') : undefined}
        />
      ) : (
        <p className="text-label text-muted">{t('search.priceNeedsDeal')}</p>
      )}
      {filters.transaction === 'rent' && (
        <Select
          label={t('search.period')}
          value={draft.cadence ?? ''}
          onChange={(event) => set('cadence', event.target.value)}
          options={[
            { value: '', label: t('search.any') },
            { value: 'month', label: t('cadence.month') },
            { value: 'night', label: t('cadence.night') },
          ]}
        />
      )}
      <div className="grid grid-cols-2 gap-3">
        <Select
          label={t('search.bedrooms')}
          value={draft.bedrooms ?? ''}
          onChange={(event) => set('bedrooms', event.target.value)}
          options={amounts}
        />
        <Select
          label={t('search.bathrooms')}
          value={draft.bathrooms ?? ''}
          onChange={(event) => set('bathrooms', event.target.value)}
          options={amounts}
        />
      </div>
      <div className="grid">
        <Checkbox
          checked={draft.furnished === 'true'}
          onChange={(event) => set('furnished', event.target.checked ? 'true' : '')}
        >
          {t('search.furnished')}
        </Checkbox>
        <Checkbox
          checked={draft.parking === 'true'}
          onChange={(event) => set('parking', event.target.checked ? 'true' : '')}
        >
          {t('search.parking')}
        </Checkbox>
      </div>
      <Button type="submit" variant="primary">
        {t('search.show')}
      </Button>
    </form>
  );
}

export function FilterDialog({
  open,
  onClose,
  ...form
}: FilterFormProps & { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <Dialog
      open={open}
      sheet
      title={t('search.filters')}
      closeLabel={t('common.close')}
      onClose={onClose}
    >
      {/* Mounted only while open, so each opening starts from the current search. */}
      {open && <FilterForm {...form} />}
    </Dialog>
  );
}
