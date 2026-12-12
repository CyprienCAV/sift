import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { translations } from '../i18n/translations.js';

const LanguageContext = createContext(null);
const STORAGE_KEY = 'sift-lang';

function getInitialLanguage() {
  if (typeof window === 'undefined') return 'fr';
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'fr' || stored === 'en') return stored;
  } catch {
    // Ignore storage errors
  }
  return 'fr';
}

function getNestedValue(obj, path) {
  return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
}

export function LanguageProvider({ children }) {
  const [lang, setLang] = useState(getInitialLanguage);

  useEffect(() => {
    document.documentElement.lang = lang;
    const title = translations[lang]?.meta?.title;
    if (title) {
      document.title = title;
    }
    try {
      window.localStorage.setItem(STORAGE_KEY, lang);
    } catch {
      // Ignore storage errors
    }
  }, [lang]);

  const t = useCallback(
    (key, vars) => {
      const value = getNestedValue(translations[lang], key) ?? getNestedValue(translations.fr, key) ?? key;
      if (typeof value !== 'string' || !vars) {
        return value;
      }
      return value.replace(/\{(\w+)\}/g, (_match, name) =>
        vars[name] !== undefined ? String(vars[name]) : `{${name}}`,
      );
    },
    [lang],
  );

  const value = useMemo(
    () => ({
      lang,
      setLang,
      toggleLang: () => setLang((prev) => (prev === 'fr' ? 'en' : 'fr')),
      t,
      dict: translations[lang],
    }),
    [lang, t],
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return ctx;
}
