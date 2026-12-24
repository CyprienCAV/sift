import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { translations } from '../i18n/translations.js';

const LanguageContext = createContext(null);
const STORAGE_KEY = 'sift-lang';

function getInitialLanguage() {
  if (typeof window === 'undefined') return 'fr';
  try {
    const paramLang = new URLSearchParams(window.location.search).get('lang');
    const normalized = typeof paramLang === 'string' ? paramLang.trim().toLowerCase() : '';
    if (normalized === 'fr' || normalized === 'en') {
      return normalized;
    }
  } catch {
    // Ignore URL parsing errors
  }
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
  const [lang, setLangState] = useState(getInitialLanguage);

  const setLang = useCallback((nextLang) => {
    if (nextLang !== 'fr' && nextLang !== 'en') return;
    setLangState(nextLang);
    if (typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      if (url.searchParams.has('lang')) {
        url.searchParams.delete('lang');
        window.history.replaceState(window.history.state, '', url.toString());
      }
    } catch {
      // Ignore history API errors
    }
  }, []);

  const toggleLang = useCallback(() => {
    setLang(lang === 'fr' ? 'en' : 'fr');
  }, [lang, setLang]);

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
      toggleLang,
      t,
      dict: translations[lang],
    }),
    [lang, setLang, toggleLang, t],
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
