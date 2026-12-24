import type { Schemas } from '@escale/sdk';
import { StrictMode, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { chooseLanguage, I18nProvider, type Messages } from './i18n.tsx';
import { applyTheme, saveMode, savedMode, type Mode } from './theme.ts';
import './styles.css';

/** Languages this template is translated into. Add yours in `locales/` and here. */
export const LANGUAGES = ['en', 'fr'] as const;

/** Chooses the language of the page among the ones of the instance and of the template. */
export function pageLanguage(
  config: Pick<Schemas['PublicConfig'], 'languages' | 'defaultLanguage'> | null,
  wanted: string | null,
): string {
  const translated = LANGUAGES.filter((language) => config?.languages.includes(language) ?? true);
  const offered = translated.length > 0 ? translated : ['en'];
  const fallback = chooseLanguage([config?.defaultLanguage], offered, offered[0]!);
  return chooseLanguage([wanted, ...navigator.languages], offered, fallback);
}

/** Puts an app on the page. */
export function start(app: ReactNode): void {
  createRoot(document.getElementById('app')!).render(<StrictMode>{app}</StrictMode>);
}

/** Keeps the colours of the page as the theme and the person want them. */
export function useMode(theme: Schemas['Theme'] | null): [Mode, (mode: Mode) => void] {
  const [mode, setMode] = useState<Mode>(() => savedMode() ?? theme?.defaultMode ?? 'system');
  useEffect(() => {
    if (!theme) return;
    const apply = (): void => applyTheme(theme, mode);
    apply();
    const queries = ['(prefers-color-scheme: dark)', '(prefers-contrast: more)'].map((query) =>
      matchMedia(query),
    );
    for (const query of queries) query.addEventListener('change', apply);
    return () => {
      for (const query of queries) query.removeEventListener('change', apply);
    };
  }, [theme, mode]);
  return [
    mode,
    (next) => {
      saveMode(next);
      setMode(next);
    },
  ];
}

/** Gives the page its language. */
export function Localized(props: {
  language: string;
  messages: Messages;
  children: ReactNode;
}): ReactNode {
  const { language } = props;
  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);
  return <I18nProvider {...props} />;
}
