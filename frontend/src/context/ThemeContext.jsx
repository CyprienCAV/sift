import { useMemo } from 'react';
import { usePreferences } from './PreferencesContext.jsx';

export function ThemeProvider({ children }) {
  return children;
}

export function useTheme() {
  const { resolvedTheme, isDark, toggleTheme, setThemeMode, preferences } = usePreferences();

  return useMemo(
    () => ({
      theme: resolvedTheme,
      themeMode: preferences.themeMode,
      isDark,
      toggleTheme,
      setTheme: setThemeMode,
    }),
    [resolvedTheme, preferences.themeMode, isDark, toggleTheme, setThemeMode],
  );
}
