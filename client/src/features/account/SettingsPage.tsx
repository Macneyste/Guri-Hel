import { useTranslation } from 'react-i18next';
import { changeLanguage, LANGUAGES, type Language } from '../../lib/i18n';
import { useTheme } from '../../lib/use-theme';
import { Switch } from '../../ui/Checkbox';
import { SegmentedControl } from '../../ui/SegmentedControl';

export function SettingsPage() {
  const { t, i18n } = useTranslation();
  const [theme, setTheme] = useTheme();
  const language: Language = i18n.language === 'en' ? 'en' : 'so';

  return (
    <div className="grid gap-6">
      <h1 className="text-page">{t('more.title')}</h1>
      <section className="grid justify-items-start gap-3 rounded-card border border-line bg-surface p-4">
        <h2 className="text-title">{t('language.label')}</h2>
        <SegmentedControl
          label={t('language.label')}
          value={language}
          options={LANGUAGES.map((value) => ({ value, label: t(`language.${value}`) }))}
          onChange={(value) => void changeLanguage(value)}
        />
      </section>
      <section className="grid justify-items-start gap-3 rounded-card border border-line bg-surface p-4">
        <h2 className="text-title">{t('more.appearance')}</h2>
        <Switch
          checked={theme === 'dark'}
          onChange={(event) => setTheme(event.target.checked ? 'dark' : 'light')}
        >
          {t('more.darkMode')}
        </Switch>
      </section>
    </div>
  );
}
