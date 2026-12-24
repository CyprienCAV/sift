export const PREFERENCES_STORAGE_KEY = 'sift-preferences-v1';
export const LEGACY_THEME_STORAGE_KEY = 'sift-theme';

export const ACCENT_PRESETS = {
  blue: {
    id: 'blue',
    swatch: '#2563EB',
    dark: {
      accent: '#3B82F6',
      hover: '#2563EB',
      deep: '#1D4ED8',
      end: '#22D3EE',
      soft: 'rgba(59, 130, 246, 0.14)',
      ring: 'rgba(59, 130, 246, 0.36)',
    },
    light: {
      accent: '#2563EB',
      hover: '#1D4ED8',
      deep: '#1E40AF',
      end: '#06B6D4',
      soft: 'rgba(37, 99, 235, 0.10)',
      ring: 'rgba(37, 99, 235, 0.28)',
    },
  },
  cyan: {
    id: 'cyan',
    swatch: '#06B6D4',
    dark: {
      accent: '#06B6D4',
      hover: '#0891B2',
      deep: '#0E7490',
      end: '#38BDF8',
      soft: 'rgba(6, 182, 212, 0.15)',
      ring: 'rgba(6, 182, 212, 0.36)',
    },
    light: {
      accent: '#0891B2',
      hover: '#0E7490',
      deep: '#155E75',
      end: '#22D3EE',
      soft: 'rgba(8, 145, 178, 0.10)',
      ring: 'rgba(8, 145, 178, 0.28)',
    },
  },
  amber: {
    id: 'amber',
    swatch: '#F59E0B',
    dark: {
      accent: '#F59E0B',
      hover: '#D97706',
      deep: '#B45309',
      end: '#FCD34D',
      soft: 'rgba(245, 158, 11, 0.15)',
      ring: 'rgba(245, 158, 11, 0.36)',
    },
    light: {
      accent: '#D97706',
      hover: '#B45309',
      deep: '#92400E',
      end: '#F59E0B',
      soft: 'rgba(217, 119, 6, 0.11)',
      ring: 'rgba(217, 119, 6, 0.28)',
    },
  },
  emerald: {
    id: 'emerald',
    swatch: '#10B981',
    dark: {
      accent: '#10B981',
      hover: '#059669',
      deep: '#047857',
      end: '#34D399',
      soft: 'rgba(16, 185, 129, 0.15)',
      ring: 'rgba(16, 185, 129, 0.36)',
    },
    light: {
      accent: '#059669',
      hover: '#047857',
      deep: '#065F46',
      end: '#10B981',
      soft: 'rgba(5, 150, 105, 0.10)',
      ring: 'rgba(5, 150, 105, 0.28)',
    },
  },
  violet: {
    id: 'violet',
    swatch: '#8B5CF6',
    dark: {
      accent: '#8B5CF6',
      hover: '#7C3AED',
      deep: '#6D28D9',
      end: '#C084FC',
      soft: 'rgba(139, 92, 246, 0.16)',
      ring: 'rgba(139, 92, 246, 0.36)',
    },
    light: {
      accent: '#7C3AED',
      hover: '#6D28D9',
      deep: '#5B21B6',
      end: '#A855F7',
      soft: 'rgba(124, 58, 237, 0.10)',
      ring: 'rgba(124, 58, 237, 0.28)',
    },
  },
};

export const ACCENT_LIST = Object.values(ACCENT_PRESETS);

export const DEFAULT_PREFERENCES = {
  themeMode: 'system', // 'dark' | 'light' | 'system'
  accent: 'blue', // 'blue' | 'cyan' | 'amber' | 'emerald' | 'violet'
  density: 'comfortable', // 'comfortable' | 'compact'
  animations: 'enabled', // 'enabled' | 'reduced'
  closeBehavior: 'tray', // 'tray' | 'quit'
  defaultQuality: 80, // 10..100
  rememberWindowState: true,
  nativeNotifications: true,
  notifyAlways: false,
  defaultOutputDir: '',
  postConvertAction: 'none', // 'none' | 'open_folder'
  micaEnabled: false,
  autoCheckUpdates: true,
};

export function clampQuality(value) {
  const num = Number(value);
  if (!Number.isFinite(num)) return 80;
  return Math.min(100, Math.max(10, Math.round(num)));
}

export function sanitizePreferences(raw) {
  const input = raw && typeof raw === 'object' ? raw : {};
  return {
    themeMode: ['dark', 'light', 'system'].includes(input.themeMode)
      ? input.themeMode
      : DEFAULT_PREFERENCES.themeMode,
    accent: Object.prototype.hasOwnProperty.call(ACCENT_PRESETS, input.accent)
      ? input.accent
      : DEFAULT_PREFERENCES.accent,
    density: ['comfortable', 'compact'].includes(input.density)
      ? input.density
      : DEFAULT_PREFERENCES.density,
    animations: ['enabled', 'reduced'].includes(input.animations)
      ? input.animations
      : DEFAULT_PREFERENCES.animations,
    closeBehavior: ['tray', 'quit'].includes(input.closeBehavior)
      ? input.closeBehavior
      : DEFAULT_PREFERENCES.closeBehavior,
    defaultQuality: clampQuality(input.defaultQuality ?? DEFAULT_PREFERENCES.defaultQuality),
    rememberWindowState:
      typeof input.rememberWindowState === 'boolean'
        ? input.rememberWindowState
        : DEFAULT_PREFERENCES.rememberWindowState,
    nativeNotifications:
      typeof input.nativeNotifications === 'boolean'
        ? input.nativeNotifications
        : DEFAULT_PREFERENCES.nativeNotifications,
    notifyAlways:
      typeof input.notifyAlways === 'boolean'
        ? input.notifyAlways
        : DEFAULT_PREFERENCES.notifyAlways,
    defaultOutputDir:
      typeof input.defaultOutputDir === 'string'
        ? input.defaultOutputDir.trim()
        : DEFAULT_PREFERENCES.defaultOutputDir,
    postConvertAction: ['none', 'open_folder'].includes(input.postConvertAction)
      ? input.postConvertAction
      : DEFAULT_PREFERENCES.postConvertAction,
    micaEnabled:
      typeof input.micaEnabled === 'boolean'
        ? input.micaEnabled
        : DEFAULT_PREFERENCES.micaEnabled,
    autoCheckUpdates:
      typeof input.autoCheckUpdates === 'boolean'
        ? input.autoCheckUpdates
        : DEFAULT_PREFERENCES.autoCheckUpdates,
  };
}
