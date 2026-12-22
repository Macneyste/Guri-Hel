import { useTranslation } from 'react-i18next';
import { Link } from 'react-router';

export function NotFoundPage() {
  const { t } = useTranslation();
  return (
    <div className="grid justify-items-start gap-4">
      <h1 className="text-page">{t('notFound.title')}</h1>
      <p className="text-muted">{t('notFound.body')}</p>
      <Link
        to="/"
        className="inline-flex min-h-12 items-center rounded-control bg-action px-4 text-label font-semibold text-on-action"
      >
        {t('notFound.home')}
      </Link>
    </div>
  );
}
