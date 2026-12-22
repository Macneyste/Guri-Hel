import type { Cadence, Localized } from '@gurihel/shared';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

const money = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function useFormat() {
  const { t, i18n } = useTranslation();
  const language = i18n.language === 'en' ? 'en' : 'so';
  return useMemo(
    () => ({
      words: (value: Localized) => value[language],
      amount: (priceMinor: number) => money.format(priceMinor / 100),
      /** "/bil" for a rental and nothing for a sale. */
      period: (cadence: Cadence) => (cadence === 'total' ? '' : `/${t(`cadence.${cadence}`)}`),
      date: (iso: string) =>
        new Intl.DateTimeFormat(language === 'so' ? 'so-SO' : 'en-GB', {
          dateStyle: 'medium',
          timeZone: 'Africa/Mogadishu',
        }).format(new Date(iso)),
    }),
    [t, language],
  );
}
