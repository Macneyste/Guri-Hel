import { useTranslation } from 'react-i18next';
import { ServerStatus } from './ServerStatus';

export function HomePage() {
  const { t } = useTranslation();
  return (
    <div className="grid gap-4">
      <h1 className="text-page">{t('home.title')}</h1>
      <p className="text-muted">{t('home.building')}</p>
      <ServerStatus />
    </div>
  );
}
