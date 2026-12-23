import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  ACCENT_PRESETS,
  DEFAULT_PREFERENCES,
  LEGACY_THEME_STORAGE_KEY,
  PREFERENCES_STORAGE_KEY,
  sanitizePreferences,
} from './preferencesConfig.js';

const PreferencesContext = createContext(null);

function loadInitialPreferences() {
  if (typeof window === 'undefined') {
    return DEFAULT_PREFERENCES;
  }

  try {
    const stored = window.localStorage.getItem(PREFERENCES_STORAGE_KEY);
    if (stored) {
      return sanitizePreferences(JSON.parse(stored));
    }
    const legacyTheme = window.localStorage.getItem(LEGACY_THEME_STORAGE_KEY);
    if (legacyTheme === 'dark' || legacyTheme === 'light') {
      return sanitizePreferences({ themeMode: legacyTheme });
    }
  } catch {
    // Ignore storage access errors
  }

  return DEFAULT_PREFERENCES;
}

function readSystemDark() {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

export function PreferencesProvider({ children }) {
  const [preferences, setPreferencesState] = useState(loadInitialPreferences);
  const [systemDark, setSystemDark] = useState(readSystemDark);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event) => setSystemDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const resolvedTheme =
    preferences.themeMode === 'system'
      ? systemDark
        ? 'dark'
        : 'light'
      : preferences.themeMode;

  const isDark = resolvedTheme === 'dark';

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.dataset.accent = preferences.accent;
    root.dataset.density = preferences.density;
    root.dataset.animations = preferences.animations;

    const palette = ACCENT_PRESETS[preferences.accent] || ACCENT_PRESETS.blue;
    const tone = isDark ? palette.dark : palette.light;
    root.style.setProperty('--accent', tone.accent);
    root.style.setProperty('--accent-hover', tone.hover);
    root.style.setProperty('--accent-deep', tone.deep);
    root.style.setProperty('--accent-end', tone.end);
    root.style.setProperty('--accent-soft', tone.soft);
    root.style.setProperty('--accent-ring', tone.ring);

    try {
      window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
      window.localStorage.setItem(LEGACY_THEME_STORAGE_KEY, resolvedTheme);
    } catch {
      // Ignore storage quota errors
    }
  }, [isDark, preferences, resolvedTheme]);

  const updatePreferences = useCallback((patch) => {
    setPreferencesState((prev) => {
      const nextRaw = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
      return sanitizePreferences(nextRaw);
    });
  }, []);

  const setThemeMode = useCallback(
    (themeMode) => updatePreferences({ themeMode }),
    [updatePreferences],
  );

  const toggleTheme = useCallback(() => {
    updatePreferences({ themeMode: isDark ? 'light' : 'dark' });
  }, [isDark, updatePreferences]);

  const setAccent = useCallback((accent) => updatePreferences({ accent }), [updatePreferences]);
  const setDensity = useCallback((density) => updatePreferences({ density }), [updatePreferences]);
  const setAnimations = useCallback(
    (animations) => updatePreferences({ animations }),
    [updatePreferences],
  );
  const setCloseBehavior = useCallback(
    (closeBehavior) => updatePreferences({ closeBehavior }),
    [updatePreferences],
  );
  const setDefaultQuality = useCallback(
    (defaultQuality) => updatePreferences({ defaultQuality }),
    [updatePreferences],
  );
  const resetPreferences = useCallback(() => {
    setPreferencesState(DEFAULT_PREFERENCES);
  }, []);

  const value = useMemo(
    () => ({
      preferences,
      resolvedTheme,
      isDark,
      reducedMotion: preferences.animations === 'reduced',
      isCompact: preferences.density === 'compact',
      updatePreferences,
      setThemeMode,
      toggleTheme,
      setAccent,
      setDensity,
      setAnimations,
      setCloseBehavior,
      setDefaultQuality,
      resetPreferences,
    }),
    [
      preferences,
      resolvedTheme,
      isDark,
      updatePreferences,
      setThemeMode,
      toggleTheme,
      setAccent,
      setDensity,
      setAnimations,
      setCloseBehavior,
      setDefaultQuality,
      resetPreferences,
    ],
  );

  return <PreferencesContext.Provider value={value}>{children}</PreferencesContext.Provider>;
}

export function usePreferences() {
  const ctx = useContext(PreferencesContext);
  if (!ctx) {
    throw new Error('usePreferences must be used within a PreferencesProvider');
  }
  return ctx;
}
