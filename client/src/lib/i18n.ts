import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';
import en from '../locales/en.json' with { type: 'json' };
import so from '../locales/so.json' with { type: 'json' };

export const LANGUAGES = ['so', 'en'] as const;
export type Language = (typeof LANGUAGES)[number];
const KEY = 'gurihel.language';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'translation';
    resources: { translation: typeof so };
  }
}

function readLanguage(): Language {
  try {
    if (localStorage.getItem(KEY) === 'en') return 'en';
  } catch {
    // Storage can be blocked. Somali is the default.
  }
  return 'so';
}

export async function startI18n(): Promise<void> {
  i18next.on('languageChanged', (language) => {
    document.documentElement.lang = language;
  });
  await i18next.use(initReactI18next).init({
    resources: { so: { translation: so }, en: { translation: en } },
    lng: readLanguage(),
    fallbackLng: 'so',
    // React already escapes text.
    interpolation: { escapeValue: false },
  });
}

export async function changeLanguage(language: Language): Promise<void> {
  await i18next.changeLanguage(language);
  try {
    localStorage.setItem(KEY, language);
  } catch {
    // The language still applies until the page closes.
  }
}
