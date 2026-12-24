import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  getDesktopOsConfig,
  hasTauriRuntime,
  isMicaActive,
  updateDesktopOsConfig,
} from '../utils/desktopBridge.js';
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

function hasPersistedPreferences() {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(PREFERENCES_STORAGE_KEY));
  } catch {
    return false;
  }
}

export function PreferencesProvider({ children }) {
  const [preferences, setPreferencesState] = useState(loadInitialPreferences);
  const [systemDark, setSystemDark] = useState(readSystemDark);
  const hasExplicitPrefsRef = useRef(hasPersistedPreferences());

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return undefined;
    }
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event) => setSystemDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  // Synchronise les préférences natives Tauri au montage (mémorisation fenêtre + Mica)
  useEffect(() => {
    if (!hasTauriRuntime()) return undefined;
    let cancelled = false;
    getDesktopOsConfig()
      .then((nativeCfg) => {
        if (cancelled || !nativeCfg) return;
        setPreferencesState((prev) =>
          sanitizePreferences({
            ...prev,
            rememberWindowState: nativeCfg.rememberWindowState,
            micaEnabled: nativeCfg.micaEnabled,
          }),
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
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

    if (isMicaActive()) {
      root.dataset.vibrancy = 'mica';
    } else {
      delete root.dataset.vibrancy;
    }

    const palette = ACCENT_PRESETS[preferences.accent] || ACCENT_PRESETS.blue;
    const tone = isDark ? palette.dark : palette.light;
    root.style.setProperty('--accent', tone.accent);
    root.style.setProperty('--accent-hover', tone.hover);
    root.style.setProperty('--accent-deep', tone.deep);
    root.style.setProperty('--accent-end', tone.end);
    root.style.setProperty('--accent-soft', tone.soft);
    root.style.setProperty('--accent-ring', tone.ring);

    try {
      if (hasExplicitPrefsRef.current) {
        window.localStorage.setItem(PREFERENCES_STORAGE_KEY, JSON.stringify(preferences));
      }
      window.localStorage.setItem(LEGACY_THEME_STORAGE_KEY, resolvedTheme);
    } catch {
      // Ignore storage quota errors
    }

    if (hasTauriRuntime()) {
      updateDesktopOsConfig({ themeDark: isDark }).catch(() => {});
    }
  }, [isDark, preferences, resolvedTheme]);

  const updatePreferences = useCallback((patch) => {
    hasExplicitPrefsRef.current = true;
    setPreferencesState((prev) => {
      const nextRaw = typeof patch === 'function' ? patch(prev) : { ...prev, ...patch };
      return sanitizePreferences(nextRaw);
    });
  }, []);

  const applyModeDefaults = useCallback((mode) => {
    if (mode !== 'portable' || hasExplicitPrefsRef.current) return;
    hasExplicitPrefsRef.current = true;
    setPreferencesState((prev) => sanitizePreferences({ ...prev, accent: 'amber' }));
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
  const setRememberWindowState = useCallback(
    (rememberWindowState) => {
      const next = Boolean(rememberWindowState);
      updatePreferences({ rememberWindowState: next });
      if (hasTauriRuntime()) {
        updateDesktopOsConfig({ rememberWindowState: next }).catch(() => {});
      }
    },
    [updatePreferences],
  );
  const setNativeNotifications = useCallback(
    (nativeNotifications) => updatePreferences({ nativeNotifications: Boolean(nativeNotifications) }),
    [updatePreferences],
  );
  const setNotifyAlways = useCallback(
    (notifyAlways) => updatePreferences({ notifyAlways: Boolean(notifyAlways) }),
    [updatePreferences],
  );
  const setDefaultOutputDir = useCallback(
    (defaultOutputDir) =>
      updatePreferences({
        defaultOutputDir: typeof defaultOutputDir === 'string' ? defaultOutputDir.trim() : '',
      }),
    [updatePreferences],
  );
  const setPostConvertAction = useCallback(
    (postConvertAction) => updatePreferences({ postConvertAction }),
    [updatePreferences],
  );
  const setMicaEnabled = useCallback(
    (micaEnabled) => {
      const next = Boolean(micaEnabled);
      updatePreferences({ micaEnabled: next });
      if (hasTauriRuntime()) {
        updateDesktopOsConfig({ micaEnabled: next, themeDark: isDark }).catch(() => {});
      }
    },
    [isDark, updatePreferences],
  );
  const setAutoCheckUpdates = useCallback(
    (autoCheckUpdates) => updatePreferences({ autoCheckUpdates: Boolean(autoCheckUpdates) }),
    [updatePreferences],
  );
  const resetPreferences = useCallback((mode) => {
    hasExplicitPrefsRef.current = true;
    const nextDefaults =
      mode === 'portable' ? { ...DEFAULT_PREFERENCES, accent: 'amber' } : DEFAULT_PREFERENCES;
    setPreferencesState(nextDefaults);
    if (hasTauriRuntime()) {
      updateDesktopOsConfig({
        rememberWindowState: DEFAULT_PREFERENCES.rememberWindowState,
        micaEnabled: DEFAULT_PREFERENCES.micaEnabled,
      }).catch(() => {});
    }
  }, []);

  const value = useMemo(
    () => ({
      preferences,
      resolvedTheme,
      isDark,
      reducedMotion: preferences.animations === 'reduced',
      isCompact: preferences.density === 'compact',
      updatePreferences,
      applyModeDefaults,
      setThemeMode,
      toggleTheme,
      setAccent,
      setDensity,
      setAnimations,
      setCloseBehavior,
      setDefaultQuality,
      setRememberWindowState,
      setNativeNotifications,
      setNotifyAlways,
      setDefaultOutputDir,
      setPostConvertAction,
      setMicaEnabled,
      setAutoCheckUpdates,
      resetPreferences,
    }),
    [
      preferences,
      resolvedTheme,
      isDark,
      updatePreferences,
      applyModeDefaults,
      setThemeMode,
      toggleTheme,
      setAccent,
      setDensity,
      setAnimations,
      setCloseBehavior,
      setDefaultQuality,
      setRememberWindowState,
      setNativeNotifications,
      setNotifyAlways,
      setDefaultOutputDir,
      setPostConvertAction,
      setMicaEnabled,
      setAutoCheckUpdates,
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
