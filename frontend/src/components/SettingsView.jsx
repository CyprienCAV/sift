import {
  AlertTriangle,
  AppWindow,
  Bell,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  ExternalLink,
  Film,
  FolderOpen,
  FolderOutput,
  Gauge,
  Globe,
  HardDrive,
  Info,
  Layers,
  Leaf,
  Loader2,
  Monitor,
  Moon,
  MousePointerClick,
  Palette,
  Power,
  RefreshCw,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
  Trash2,
  Upload,
  Usb,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { ACCENT_LIST } from '../context/preferencesConfig.js';
import {
  getAutostartStatus,
  getContextMenuStatus,
  getPlatformInfo,
  hasTauriRuntime,
  isTauriDesktop,
  openFolder,
  pickFolder,
  setAutostartEnabled,
  setContextMenuEnabled,
} from '../utils/desktopBridge.js';
import { LOW_DISK_THRESHOLD_BYTES, formatDiskBytes } from './PortableShell.jsx';
import SiftLogo from './SiftLogo.jsx';
import ToggleSwitch from './ToggleSwitch.jsx';

const DESKTOP_TABS = [
  { id: 'appearance', icon: Palette },
  { id: 'general', icon: Sliders },
  { id: 'performance', icon: Cpu },
  { id: 'windows', icon: Monitor },
  { id: 'about', icon: Info },
];

const PORTABLE_TABS = [
  { id: 'usb', icon: Usb },
  { id: 'appearance', icon: Palette },
  { id: 'general', icon: Sliders },
  { id: 'performance', icon: Cpu },
  { id: 'about', icon: Info },
];

const PERF_KEYS = [
  { id: 'eco', icon: Leaf },
  { id: 'normal', icon: Gauge },
  { id: 'turbo', icon: Zap },
];

function MiniWindowSurface({ dark }) {
  const bgApp = dark ? '#090B10' : '#F4F6FA';
  const bgPanel = dark ? '#0F131B' : '#FFFFFF';
  const bgCard = dark ? '#161D2B' : '#FFFFFF';
  const border = dark ? 'rgba(255,255,255,0.09)' : 'rgba(15,23,42,0.11)';
  const line = dark ? 'rgba(255,255,255,0.18)' : 'rgba(15,23,42,0.18)';
  const lineSoft = dark ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.09)';

  return (
    <div
      className="flex h-full w-full flex-col overflow-hidden"
      style={{ backgroundColor: bgApp }}
    >
      {/* Mini TitleBar */}
      <div
        className="flex h-3.5 shrink-0 items-center justify-between px-2"
        style={{ backgroundColor: bgPanel, borderBottom: `1px solid ${border}` }}
      >
        <div className="flex items-center gap-1">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{ backgroundColor: 'var(--accent)' }}
          />
          <span className="h-1 w-4 rounded-full" style={{ backgroundColor: line }} />
        </div>
        <span className="h-1.5 w-9 rounded-full" style={{ backgroundColor: lineSoft }} />
        <div className="flex items-center gap-0.5">
          <span className="h-1 w-1 rounded-full" style={{ backgroundColor: line }} />
          <span className="h-1 w-1 rounded-full" style={{ backgroundColor: line }} />
        </div>
      </div>

      {/* Mini Body */}
      <div className="flex min-h-0 flex-1">
        {/* Mini Sidebar */}
        <div
          className="flex w-7 shrink-0 flex-col gap-1.5 p-1.5"
          style={{ backgroundColor: bgPanel, borderRight: `1px solid ${border}` }}
        >
          <span className="h-1.5 w-full rounded-sm" style={{ backgroundColor: 'var(--accent)' }} />
          <span className="h-1 w-3/4 rounded-sm" style={{ backgroundColor: lineSoft }} />
          <span className="h-1 w-4/5 rounded-sm" style={{ backgroundColor: lineSoft }} />
        </div>

        {/* Mini Studio 2-pane */}
        <div className="grid min-h-0 flex-1 grid-cols-12 gap-1.5 p-1.5">
          <div className="col-span-7 flex flex-col gap-1">
            <div
              className="flex flex-1 items-center justify-center rounded-md border border-dashed"
              style={{ backgroundColor: bgPanel, borderColor: border }}
            >
              <span
                className="h-2.5 w-2.5 rounded-md opacity-75"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  border: '1px solid var(--accent)',
                }}
              />
            </div>
            <div className="grid grid-cols-4 gap-0.5">
              <span className="h-1.5 rounded-xs" style={{ backgroundColor: 'var(--accent)' }} />
              <span
                className="h-1.5 rounded-xs"
                style={{ backgroundColor: bgCard, border: `1px solid ${border}` }}
              />
              <span
                className="h-1.5 rounded-xs"
                style={{ backgroundColor: bgCard, border: `1px solid ${border}` }}
              />
              <span
                className="h-1.5 rounded-xs"
                style={{ backgroundColor: bgCard, border: `1px solid ${border}` }}
              />
            </div>
          </div>
          <div
            className="col-span-5 flex flex-col justify-between rounded-md p-1"
            style={{ backgroundColor: bgPanel, border: `1px solid ${border}` }}
          >
            <div className="space-y-1">
              <span className="block h-1 w-2/3 rounded-full" style={{ backgroundColor: line }} />
              <div
                className="h-1 w-full overflow-hidden rounded-full"
                style={{ backgroundColor: lineSoft }}
              >
                <span
                  className="block h-full w-3/4 rounded-full"
                  style={{ backgroundColor: 'var(--accent)' }}
                />
              </div>
              <span
                className="block h-1 w-1/2 rounded-full"
                style={{ backgroundColor: lineSoft }}
              />
            </div>
            <span
              className="block h-2 w-full rounded-sm"
              style={{ backgroundColor: 'var(--accent)' }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

function ThemeWireframePreview({ mode }) {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none relative h-[78px] w-full select-none overflow-hidden rounded-lg border border-[var(--border-hover)] shadow-xs"
    >
      {mode === 'dark' ? (
        <MiniWindowSurface dark />
      ) : mode === 'light' ? (
        <MiniWindowSurface dark={false} />
      ) : (
        <div className="relative h-full w-full">
          <div className="absolute inset-0" style={{ clipPath: 'inset(0 50% 0 0)' }}>
            <MiniWindowSurface dark />
          </div>
          <div className="absolute inset-0" style={{ clipPath: 'inset(0 0 0 50%)' }}>
            <MiniWindowSurface dark={false} />
          </div>
          <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-white/30 shadow-[0_0_4px_rgba(0,0,0,0.4)]" />
        </div>
      )}
    </div>
  );
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Vue Réglages dédiée de Sift Desktop ++ / Portable (5 onglets alignés et centrés).
 */
export default function SettingsView({
  runtimeMode,
  systemInfo,
  ffmpegInstalled,
  activeTab: controlledTab,
  onTabChange,
  updateState,
  onCheckUpdates,
  onOpenEngines,
  onHistoryCleared,
  onPerfChanged,
  onRefreshSystemInfo,
  onRequestPortableEject,
  shuttingDownPortable = false,
  onNotify,
}) {
  const { lang, setLang, t } = useLanguage();
  const {
    preferences,
    isCompact,
    updatePreferences,
    setThemeMode,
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
  } = usePreferences();

  const isPortable = runtimeMode === 'portable';
  const visibleTabs = isPortable ? PORTABLE_TABS : DESKTOP_TABS;
  const fallbackTab = isPortable ? 'usb' : 'appearance';

  const [internalTab, setInternalTab] = useState(fallbackTab);
  const rawTab = controlledTab || internalTab;
  const activeTab = visibleTabs.some((tab) => tab.id === rawTab) ? rawTab : fallbackTab;
  const setActiveTab = (nextTab) => {
    setInternalTab(nextTab);
    onTabChange?.(nextTab);
  };

  const [perfConfig, setPerfConfig] = useState({
    performanceProfile: 'normal',
    concurrency: 2,
    ffmpegThreads: 2,
    cpuCount: systemInfo?.cpuCount || 4,
  });
  const [savingPerf, setSavingPerf] = useState(false);

  const [confirmClearHistory, setConfirmClearHistory] = useState(false);
  const [exportingHistory, setExportingHistory] = useState(false);
  const [refreshingDisk, setRefreshingDisk] = useState(false);
  const [backupBusy, setBackupBusy] = useState(false);
  const importInputRef = useRef(null);

  const desktopNative = runtimeMode === 'desktop' && isTauriDesktop();
  const tauriRuntime = runtimeMode === 'desktop' && hasTauriRuntime();
  const [contextMenu, setContextMenu] = useState({
    loading: desktopNative,
    supported: false,
    enabled: false,
    saving: false,
  });
  const [autostart, setAutostart] = useState({
    loading: desktopNative,
    supported: false,
    enabled: false,
    startMinimized: false,
    saving: false,
  });
  const [platformInfo, setPlatformInfo] = useState({
    os: 'web',
    isWindows11: false,
    micaActive: false,
  });

  useEffect(() => {
    let cancelled = false;
    api
      .getSystemSettings()
      .then((settings) => {
        if (!cancelled && settings?.performanceProfile) {
          setPerfConfig(settings);
        }
      })
      .catch(() => {});

    if (desktopNative) {
      getContextMenuStatus()
        .then((status) => {
          if (!cancelled) {
            setContextMenu({
              loading: false,
              supported: Boolean(status?.supported),
              enabled: Boolean(status?.enabled),
              saving: false,
            });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setContextMenu({ loading: false, supported: false, enabled: false, saving: false });
          }
        });

      getAutostartStatus()
        .then((status) => {
          if (!cancelled) {
            setAutostart({
              loading: false,
              supported: Boolean(status?.supported),
              enabled: Boolean(status?.enabled),
              startMinimized: Boolean(status?.startMinimized),
              saving: false,
            });
          }
        })
        .catch(() => {
          if (!cancelled) {
            setAutostart({
              loading: false,
              supported: false,
              enabled: false,
              startMinimized: false,
              saving: false,
            });
          }
        });

      getPlatformInfo()
        .then((info) => {
          if (!cancelled && info) {
            setPlatformInfo(info);
          }
        })
        .catch(() => {});
    }

    return () => {
      cancelled = true;
    };
  }, [desktopNative]);

  const handleSelectProfile = async (profileId) => {
    if (savingPerf || perfConfig.performanceProfile === profileId) return;
    setSavingPerf(true);
    try {
      const updated = await api.updateSystemSettings({ performanceProfile: profileId });
      setPerfConfig(updated);
      onPerfChanged?.();
      onNotify?.({
        type: 'success',
        message: t('automation.profileSavedToast', {
          profile: t(`automation.profiles.${profileId}.name`),
        }),
      });
    } catch (err) {
      onNotify?.({ type: 'error', message: err?.message || String(err) });
    } finally {
      setSavingPerf(false);
    }
  };

  const handleToggleContextMenu = async () => {
    if (contextMenu.saving || !contextMenu.supported) return;
    setContextMenu((prev) => ({ ...prev, saving: true }));
    try {
      const updated = await setContextMenuEnabled(!contextMenu.enabled);
      setContextMenu({
        loading: false,
        supported: Boolean(updated?.supported),
        enabled: Boolean(updated?.enabled),
        saving: false,
      });
      onNotify?.({
        type: 'success',
        message: updated?.enabled
          ? t('automation.contextMenuEnabledToast')
          : t('automation.contextMenuDisabledToast'),
      });
    } catch (err) {
      setContextMenu((prev) => ({ ...prev, saving: false }));
      onNotify?.({ type: 'error', message: err?.message || String(err) });
    }
  };

  const handleToggleAutostart = async () => {
    if (autostart.saving || !autostart.supported) return;
    setAutostart((prev) => ({ ...prev, saving: true }));
    try {
      const updated = await setAutostartEnabled(!autostart.enabled, autostart.startMinimized);
      setAutostart({
        loading: false,
        supported: Boolean(updated?.supported),
        enabled: Boolean(updated?.enabled),
        startMinimized: Boolean(updated?.startMinimized),
        saving: false,
      });
      onNotify?.({
        type: 'success',
        message: updated?.enabled
          ? t('settings.autostartEnabledToast')
          : t('settings.autostartDisabledToast'),
      });
    } catch (err) {
      setAutostart((prev) => ({ ...prev, saving: false }));
      onNotify?.({ type: 'error', message: err?.message || String(err) });
    }
  };

  const handleToggleAutostartMinimized = async () => {
    if (autostart.saving || !autostart.supported || !autostart.enabled) return;
    setAutostart((prev) => ({ ...prev, saving: true }));
    try {
      const updated = await setAutostartEnabled(true, !autostart.startMinimized);
      setAutostart({
        loading: false,
        supported: Boolean(updated?.supported),
        enabled: Boolean(updated?.enabled),
        startMinimized: Boolean(updated?.startMinimized),
        saving: false,
      });
      onNotify?.({ type: 'success', message: t('settings.autostartMinimizedToast') });
    } catch (err) {
      setAutostart((prev) => ({ ...prev, saving: false }));
      onNotify?.({ type: 'error', message: err?.message || String(err) });
    }
  };

  const handleBrowseOutputFolder = async () => {
    if (!tauriRuntime) {
      onNotify?.({ type: 'info', message: t('settings.outputFolderBrowseUnsupported') });
      return;
    }
    try {
      const folder = await pickFolder();
      if (folder) {
        setDefaultOutputDir(folder);
        onNotify?.({ type: 'success', message: t('settings.outputFolderSavedToast') });
      }
    } catch (err) {
      onNotify?.({ type: 'error', message: err?.message || String(err) });
    }
  };

  const handleOpenOutputFolder = async () => {
    if (!preferences.defaultOutputDir) return;
    if (!tauriRuntime) {
      onNotify?.({ type: 'info', message: t('settings.outputFolderBrowseUnsupported') });
      return;
    }
    try {
      await openFolder(preferences.defaultOutputDir);
    } catch (err) {
      onNotify?.({ type: 'error', message: err?.message || String(err) });
    }
  };

  const handleToggleMica = (next) => {
    setMicaEnabled(next);
    onNotify?.({
      type: 'info',
      message: next ? t('settings.micaEnabledToast') : t('settings.micaDisabledToast'),
    });
  };

  const handleExportHistory = async (format) => {
    setExportingHistory(true);
    try {
      const rows = await api.getHistory(200);
      if (!Array.isArray(rows) || rows.length === 0) {
        onNotify?.({ type: 'info', message: t('history.empty') });
        return;
      }
      if (format === 'json') {
        downloadBlob(
          new Blob([JSON.stringify(rows, null, 2)], { type: 'application/json;charset=utf-8' }),
          `sift-history-${new Date().toISOString().slice(0, 10)}.json`,
        );
        onNotify?.({ type: 'success', message: t('history.exportedJsonToast') });
      } else {
        const cols = [
          'id',
          'created_at',
          'file_count',
          'source_formats',
          'target_format',
          'original_size',
          'output_size',
          'saved_bytes',
          'as_zip',
        ];
        const lines = [
          cols.join(','),
          ...rows.map((r) => cols.map((c) => JSON.stringify(r[c] ?? '')).join(',')),
        ];
        downloadBlob(
          new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }),
          `sift-history-${new Date().toISOString().slice(0, 10)}.csv`,
        );
        onNotify?.({ type: 'success', message: t('history.exportedCsvToast') });
      }
    } catch (err) {
      onNotify?.({ type: 'error', message: err?.message || String(err) });
    } finally {
      setExportingHistory(false);
    }
  };

  const handleClearHistory = async () => {
    try {
      await api.clearHistory();
      setConfirmClearHistory(false);
      onHistoryCleared?.();
      onNotify?.({ type: 'success', message: t('history.clearedAllToast') });
    } catch (err) {
      onNotify?.({ type: 'error', message: err?.message || String(err) });
    }
  };

  const handleRefreshDisk = async () => {
    if (refreshingDisk || !onRefreshSystemInfo) return;
    setRefreshingDisk(true);
    try {
      await onRefreshSystemInfo();
    } finally {
      setRefreshingDisk(false);
    }
  };

  const handleExportBackup = async () => {
    if (backupBusy) return;
    setBackupBusy(true);
    try {
      const presets = await api.getPresets();
      const safePresets = Array.isArray(presets)
        ? presets.map((p) => ({
            name: p.name,
            target_format: p.target_format,
            quality: p.quality,
            as_zip: Boolean(p.as_zip),
            description: p.description || '',
          }))
        : [];

      const payload = {
        app: 'Sift',
        edition: 'portable',
        exportedAt: new Date().toISOString(),
        preferences: {
          themeMode: preferences.themeMode,
          accent: preferences.accent,
          density: preferences.density,
          animations: preferences.animations,
          defaultQuality: preferences.defaultQuality,
          lang,
        },
        presets: safePresets,
      };

      downloadBlob(
        new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' }),
        `sift-portable-backup-${new Date().toISOString().slice(0, 10)}.json`,
      );
      onNotify?.({
        type: 'success',
        message: t('portable.exportSuccessToast', { count: safePresets.length }),
      });
    } catch (err) {
      onNotify?.({ type: 'error', message: err?.message || String(err) });
    } finally {
      setBackupBusy(false);
    }
  };

  const handleImportBackup = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || backupBusy) return;

    setBackupBusy(true);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error(t('portable.importErrorToast'));
      }

      if (parsed.preferences && typeof parsed.preferences === 'object') {
        const nextPrefs = {};
        for (const key of ['themeMode', 'accent', 'density', 'animations', 'defaultQuality']) {
          if (parsed.preferences[key] !== undefined) {
            nextPrefs[key] = parsed.preferences[key];
          }
        }
        if (Object.keys(nextPrefs).length > 0) {
          updatePreferences(nextPrefs);
        }
        if (parsed.preferences.lang === 'fr' || parsed.preferences.lang === 'en') {
          setLang(parsed.preferences.lang);
        }
      }

      let added = 0;
      let skipped = 0;
      if (Array.isArray(parsed.presets) && parsed.presets.length > 0) {
        const existing = await api.getPresets();
        const existingNames = new Set(
          (Array.isArray(existing) ? existing : []).map((p) => String(p.name || '').trim().toLowerCase()),
        );

        for (const item of parsed.presets) {
          const cleanName = typeof item?.name === 'string' ? item.name.trim() : '';
          if (!cleanName || !item?.target_format) {
            skipped += 1;
            continue;
          }
          if (existingNames.has(cleanName.toLowerCase())) {
            skipped += 1;
            continue;
          }
          try {
            await api.createPreset({
              name: cleanName,
              target_format: item.target_format,
              quality: item.quality ?? 80,
              as_zip: Boolean(item.as_zip),
              description: typeof item.description === 'string' ? item.description : '',
            });
            existingNames.add(cleanName.toLowerCase());
            added += 1;
          } catch {
            skipped += 1;
          }
        }
      }

      onNotify?.({
        type: 'success',
        message:
          skipped > 0
            ? t('portable.importSuccessSkippedToast', { added, skipped })
            : t('portable.importSuccessToast', { added }),
      });
    } catch {
      onNotify?.({ type: 'error', message: t('portable.importErrorToast') });
    } finally {
      setBackupBusy(false);
    }
  };

  const updateResult = updateState?.result || null;
  const checkingUpdates = Boolean(updateState?.checking);
  const currentVersion = systemInfo?.version || '3.1.0';

  const freeDiskBytes =
    typeof systemInfo?.freeDiskBytes === 'number' && Number.isFinite(systemInfo.freeDiskBytes)
      ? systemInfo.freeDiskBytes
      : null;
  const totalDiskBytes =
    typeof systemInfo?.totalDiskBytes === 'number' && Number.isFinite(systemInfo.totalDiskBytes)
      ? systemInfo.totalDiskBytes
      : null;
  const usedPercent =
    freeDiskBytes !== null && totalDiskBytes !== null && totalDiskBytes > 0
      ? Math.min(100, Math.max(0, Math.round(((totalDiskBytes - freeDiskBytes) / totalDiskBytes) * 100)))
      : null;
  const isLowDisk = freeDiskBytes !== null && freeDiskBytes < LOW_DISK_THRESHOLD_BYTES;

  return (
    <section
      id="settings-view"
      className={`flex h-full min-h-0 w-full flex-col overflow-hidden ${
        isCompact ? 'p-3' : 'p-5'
      }`}
    >
      {/* En-tête + barre d'onglets alignés sur max-w-4xl centré */}
      <div className="mx-auto w-full max-w-4xl shrink-0 space-y-3.5 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
            {isPortable ? t('portable.storageTabTitle') : t('settings.title')}
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            {isPortable ? t('portable.storageTabSubtitle') : t('settings.subtitle')}
          </p>
        </div>

        <div
          id="settings-tablist"
          role="tablist"
          className="sift-inset-highlight grid w-full grid-cols-2 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-1 sm:flex sm:items-center"
        >
          {visibleTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                id={`settings-tab-${tab.id}`}
                role="tab"
                aria-selected={active}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`relative flex items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-2 text-xs font-semibold transition-colors sm:flex-auto ${
                  active
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="settings-tab-pill"
                    transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                    className="sift-inset-highlight absolute inset-0 rounded-lg border shadow-sm"
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: 'var(--accent-ring)',
                      boxShadow:
                        'inset 0 1px 0 rgba(255,255,255,0.08), 0 0 0 1px var(--accent-soft), 0 2px 8px -2px rgba(0,0,0,0.22)',
                    }}
                  />
                )}
                <Icon
                  className="relative z-10 h-3.5 w-3.5 shrink-0"
                  style={active ? { color: 'var(--accent)' } : undefined}
                />
                <span className="relative z-10">{t(`settings.tabs.${tab.id}`)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Corps scrollable en interne aligné sur max-w-4xl centré */}
      <div className="sift-scroll-thin mt-4 min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl pb-4">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab}
              initial={{ opacity: 0, y: 7, filter: 'blur(2px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -4, filter: 'blur(2px)' }}
              transition={{ duration: 0.16 }}
              className="space-y-4"
            >
              {/* ONGLET USB : CLÉ USB & STOCKAGE (Portable uniquement) */}
              {isPortable && activeTab === 'usb' && (
                <>
                  {/* Espace disque libre sur la clé USB */}
                  <div
                    id="settings-usb-disk-card"
                    className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <HardDrive className="h-5 w-5" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[var(--text-primary)]">
                            {t('portable.diskTitle')}
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {freeDiskBytes !== null && totalDiskBytes !== null
                              ? t('portable.diskUsedOfTotal', {
                                  free: formatDiskBytes(freeDiskBytes, lang),
                                  total: formatDiskBytes(totalDiskBytes, lang),
                                })
                              : t('portable.diskUnavailable')}
                          </p>
                        </div>
                      </div>

                      <button
                        id="settings-usb-refresh-disk-btn"
                        type="button"
                        disabled={refreshingDisk}
                        onClick={handleRefreshDisk}
                        className="sift-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${refreshingDisk ? 'animate-spin' : ''}`}
                        />
                        <span>{t('portable.diskRefresh')}</span>
                      </button>
                    </div>

                    {usedPercent !== null && (
                      <div className="mt-4 space-y-2">
                        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                          <div
                            className="h-full rounded-full transition-all duration-300"
                            style={{
                              width: `${usedPercent}%`,
                              background: isLowDisk
                                ? 'linear-gradient(90deg, #f59e0b, #ef4444)'
                                : 'linear-gradient(90deg, var(--accent-deep), var(--accent))',
                            }}
                          />
                        </div>
                        {isLowDisk && (
                          <p className="flex items-center gap-1.5 text-xs font-medium text-amber-600 dark:text-amber-300">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            <span>{t('portable.diskLowWarning')}</span>
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Emplacements ./data & %TEMP% */}
                  <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      {t('portable.pathsTitle')}
                    </h3>
                    <div className="mt-3.5 grid gap-3 sm:grid-cols-2">
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--text-primary)]">
                            {t('portable.dataDirTitle')}
                          </span>
                          <span
                            className="rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            {systemInfo?.dataDirLabel || './data'}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                          {t('portable.dataDirHostDesc', {
                            label: systemInfo?.dataDirLabel || './data',
                          })}
                        </p>
                        {systemInfo?.dataDir && (
                          <p
                            className="mt-2 truncate font-mono text-[10px] text-[var(--text-secondary)]"
                            title={systemInfo.dataDir}
                          >
                            {systemInfo.dataDir}
                          </p>
                        )}
                      </div>

                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-[var(--text-primary)]">
                            {t('portable.tempDirTitle')}
                          </span>
                          <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                            {systemInfo?.tempDirMode === 'host_temp'
                              ? t('portable.tempBadgeHost')
                              : t('portable.tempBadgeLocal')}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-muted)]">
                          {systemInfo?.tempDirMode === 'host_temp'
                            ? t('portable.tempDirHostDesc')
                            : t('portable.tempDirLocalDesc')}
                        </p>
                        {systemInfo?.tempDir && (
                          <p
                            className="mt-2 truncate font-mono text-[10px] text-[var(--text-secondary)]"
                            title={systemInfo.tempDir}
                          >
                            {systemInfo.tempDir}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Module FFmpeg (/engines) */}
                  <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Film className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-[var(--text-primary)]">
                              {t('portable.ffmpegTitle')}
                            </h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                ffmpegInstalled
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                              }`}
                            >
                              {ffmpegInstalled
                                ? t('engines.statusActive')
                                : t('engines.statusNotInstalled')}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {t('portable.ffmpegPortableDesc')}
                          </p>
                        </div>
                      </div>
                      <button
                        id="settings-usb-manage-ffmpeg-btn"
                        type="button"
                        onClick={onOpenEngines}
                        className="sift-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                      >
                        <Cpu className="h-3.5 w-3.5" />
                        <span>{t('settings.manageEnginesBtn')}</span>
                      </button>
                    </div>
                  </div>

                  {/* Export / Import JSON des presets & réglages */}
                  <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-[220px] flex-1">
                        <h3 className="text-sm font-bold text-[var(--text-primary)]">
                          {t('portable.backupTitle')}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {t('portable.backupDesc')}
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          ref={importInputRef}
                          type="file"
                          accept="application/json,.json"
                          className="hidden"
                          onChange={handleImportBackup}
                        />
                        <button
                          id="settings-usb-export-json-btn"
                          type="button"
                          disabled={backupBusy}
                          onClick={handleExportBackup}
                          className="sift-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>{t('portable.exportJsonBtn')}</span>
                        </button>
                        <button
                          id="settings-usb-import-json-btn"
                          type="button"
                          disabled={backupBusy}
                          onClick={() => importInputRef.current?.click()}
                          className="sift-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
                        >
                          <Upload className="h-3.5 w-3.5" />
                          <span>{t('portable.importJsonBtn')}</span>
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* Arrêt sécurisé pour éjection de la clé USB */}
                  <div className="sift-elevated rounded-2xl border border-red-500/20 bg-[var(--bg-panel)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="min-w-[220px] flex-1">
                        <h3 className="text-sm font-bold text-[var(--text-primary)]">
                          {t('portable.ejectCardTitle')}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {t('portable.ejectCardDesc')}
                        </p>
                      </div>
                      <button
                        id="settings-usb-eject-btn"
                        type="button"
                        disabled={shuttingDownPortable}
                        onClick={() => onRequestPortableEject?.()}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
                      >
                        {shuttingDownPortable ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Power className="h-3.5 w-3.5" />
                        )}
                        <span>{t('portable.ejectCardBtn')}</span>
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* ONGLET 1 : APPARENCE */}
              {activeTab === 'appearance' && (
                <>
                  {/* Thème : Sombre / Clair / Système avec mini-aperçu graphique */}
                  <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      {t('settings.themeTitle')}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {t('settings.themeDesc')}
                    </p>
                    <div className="mt-4 grid gap-3 sm:grid-cols-3">
                      {[
                        { id: 'dark', icon: Moon, label: t('settings.themeDark') },
                        { id: 'light', icon: Sun, label: t('settings.themeLight') },
                        { id: 'system', icon: Monitor, label: t('settings.themeSystem') },
                      ].map((opt) => {
                        const Icon = opt.icon;
                        const active = preferences.themeMode === opt.id;
                        return (
                          <button
                            key={opt.id}
                            id={`settings-theme-${opt.id}`}
                            type="button"
                            onClick={() => setThemeMode(opt.id)}
                            className={`sift-inset-highlight group flex flex-col gap-2.5 rounded-xl border p-2.5 text-left text-xs font-semibold transition-all ${
                              active
                                ? 'border-[var(--accent)] text-[var(--text-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]'
                            }`}
                            style={
                              active
                                ? {
                                    backgroundColor: 'var(--accent-soft)',
                                    boxShadow: '0 0 0 1px var(--accent-ring)',
                                  }
                                : undefined
                            }
                          >
                            <ThemeWireframePreview mode={opt.id} />

                            <div className="flex w-full items-center justify-between px-1">
                              <span className="inline-flex items-center gap-1.5">
                                <Icon
                                  className="h-3.5 w-3.5"
                                  style={active ? { color: 'var(--accent)' } : undefined}
                                />
                                <span>{opt.label}</span>
                              </span>
                              {active ? (
                                <span
                                  className="flex h-4 w-4 items-center justify-center rounded-full text-white"
                                  style={{ backgroundColor: 'var(--accent)' }}
                                >
                                  <Check className="h-2.5 w-2.5" />
                                </span>
                              ) : (
                                <span className="h-4 w-4 rounded-full border border-[var(--border-hover)] opacity-45 transition-opacity group-hover:opacity-80" />
                              )}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Couleur d'accentuation (5 choix) */}
                  <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      {t('settings.accentTitle')}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {t('settings.accentDesc')}
                    </p>
                    <div className="mt-3.5 flex flex-wrap gap-2.5">
                      {ACCENT_LIST.map((preset) => {
                        const active = preferences.accent === preset.id;
                        return (
                          <button
                            key={preset.id}
                            id={`settings-accent-${preset.id}`}
                            type="button"
                            onClick={() => setAccent(preset.id)}
                            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--bg-card)] text-[var(--text-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
                            }`}
                            style={active ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                          >
                            <span
                              className="flex h-4 w-4 items-center justify-center rounded-full text-white shadow-xs"
                              style={{ backgroundColor: preset.swatch }}
                            >
                              {active && <Check className="h-2.5 w-2.5" />}
                            </span>
                            <span>{t(`settings.accents.${preset.id}`)}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Densité & Animations */}
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        {t('settings.densityTitle')}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {t('settings.densityDesc')}
                      </p>
                      <div className="mt-3.5 grid grid-cols-2 gap-2">
                        {['comfortable', 'compact'].map((d) => {
                          const active = preferences.density === d;
                          return (
                            <button
                              key={d}
                              id={`settings-density-${d}`}
                              type="button"
                              onClick={() => setDensity(d)}
                              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                                active
                                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
                              }`}
                              style={
                                active ? { backgroundColor: 'var(--accent-soft)' } : undefined
                              }
                            >
                              {t(`settings.density.${d}`)}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        {t('settings.animationsTitle')}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {t('settings.animationsDesc')}
                      </p>
                      <div className="mt-3.5 grid grid-cols-2 gap-2">
                        {['enabled', 'reduced'].map((mode) => {
                          const active = preferences.animations === mode;
                          return (
                            <button
                              key={mode}
                              id={`settings-animations-${mode}`}
                              type="button"
                              onClick={() => setAnimations(mode)}
                              className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                                active
                                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
                              }`}
                              style={
                                active ? { backgroundColor: 'var(--accent-soft)' } : undefined
                              }
                            >
                              {t(`settings.animations.${mode}`)}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Effet translucide Windows 11 Mica (optionnel, désactivé par défaut) */}
                  {runtimeMode === 'desktop' && (
                    <div
                      id="settings-mica-card"
                      className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4">
                        <div className="flex items-start gap-3">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent)',
                            }}
                          >
                            <Layers className="h-4 w-4" />
                          </div>
                          <div>
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                                {t('settings.micaTitle')}
                              </h3>
                              <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                                {t('settings.micaRestartHint')}
                              </span>
                              {platformInfo.micaActive && (
                                <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                                  {t('settings.micaActiveBadge')}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {platformInfo.isWindows11
                                ? t('settings.micaDesc')
                                : t('settings.micaUnsupportedHint')}
                            </p>
                          </div>
                        </div>

                        <ToggleSwitch
                          id="settings-mica-toggle"
                          checked={Boolean(preferences.micaEnabled)}
                          disabled={!platformInfo.isWindows11}
                          ariaLabel={t('settings.micaTitle')}
                          onChange={handleToggleMica}
                        />
                      </div>
                    </div>
                  )}
                </>
              )}

              {/* ONGLET 2 : GÉNÉRAL */}
              {activeTab === 'general' && (
                <>
                  {/* Langue FR / EN */}
                  <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-start gap-3">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Globe className="h-4 w-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-[var(--text-primary)]">
                            {t('settings.languageTitle')}
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {t('settings.languageDesc')}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1">
                        {[
                          { id: 'fr', label: 'Français' },
                          { id: 'en', label: 'English' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            id={`settings-lang-${opt.id}`}
                            type="button"
                            onClick={() => setLang(opt.id)}
                            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                              lang === opt.id
                                ? 'text-white'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                            style={
                              lang === opt.id ? { backgroundColor: 'var(--accent)' } : undefined
                            }
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Dossier de sortie par défaut & action post-conversion (Desktop) */}
                  {runtimeMode === 'desktop' && (
                    <div
                      id="settings-output-folder-card"
                      className="sift-elevated space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5"
                    >
                      <div className="flex items-start gap-3">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <FolderOutput className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <h3 className="text-sm font-bold text-[var(--text-primary)]">
                            {t('settings.outputFolderTitle')}
                          </h3>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {t('settings.outputFolderDesc')}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <div
                          id="settings-output-folder-value"
                          className="min-w-[200px] flex-1 truncate rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 font-mono text-xs text-[var(--text-secondary)]"
                          title={preferences.defaultOutputDir || t('settings.outputFolderNone')}
                        >
                          {preferences.defaultOutputDir || t('settings.outputFolderNone')}
                        </div>
                        <button
                          id="settings-output-browse-btn"
                          type="button"
                          onClick={handleBrowseOutputFolder}
                          className="sift-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                          <span>{t('settings.outputFolderBrowse')}</span>
                        </button>
                        {preferences.defaultOutputDir && (
                          <>
                            <button
                              id="settings-output-open-btn"
                              type="button"
                              onClick={handleOpenOutputFolder}
                              className="sift-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                              <span>{t('settings.outputFolderOpen')}</span>
                            </button>
                            <button
                              id="settings-output-reset-btn"
                              type="button"
                              onClick={() => {
                                setDefaultOutputDir('');
                                onNotify?.({
                                  type: 'info',
                                  message: t('settings.outputFolderResetToast'),
                                });
                              }}
                              className="inline-flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] px-2.5 py-2 text-xs font-medium text-[var(--text-muted)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                              <span>{t('settings.outputFolderReset')}</span>
                            </button>
                          </>
                        )}
                      </div>

                      <div className="border-t border-[var(--border-subtle)] pt-3.5">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {t('settings.postConvertTitle')}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {t('settings.postConvertDesc')}
                        </p>
                        <div className="mt-2.5 grid gap-2.5 sm:grid-cols-2">
                          {['none', 'open_folder'].map((actionId) => {
                            const active = preferences.postConvertAction === actionId;
                            return (
                              <button
                                key={actionId}
                                id={`settings-post-convert-${actionId}`}
                                type="button"
                                onClick={() => setPostConvertAction(actionId)}
                                className={`flex flex-col items-start rounded-xl border p-3 text-left transition-all ${
                                  active
                                    ? 'border-[var(--accent)] text-[var(--text-primary)]'
                                    : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
                                }`}
                                style={
                                  active ? { backgroundColor: 'var(--accent-soft)' } : undefined
                                }
                              >
                                <span className="text-xs font-semibold text-[var(--text-primary)]">
                                  {t(`settings.postConvertOptions.${actionId}.title`)}
                                </span>
                                <span className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                                  {t(`settings.postConvertOptions.${actionId}.desc`)}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Mémorisation fenêtre & Notifications Windows (Desktop) */}
                  {runtimeMode === 'desktop' && (
                    <div
                      id="settings-window-notify-card"
                      className="sift-elevated divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-4 p-5">
                        <div className="flex items-start gap-3">
                          <div
                            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent)',
                            }}
                          >
                            <AppWindow className="h-4 w-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-[var(--text-primary)]">
                              {t('settings.windowStateTitle')}
                            </h3>
                            <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                              {t('settings.windowStateDesc')}
                            </p>
                          </div>
                        </div>
                        <ToggleSwitch
                          id="settings-remember-window-toggle"
                          checked={Boolean(preferences.rememberWindowState)}
                          ariaLabel={t('settings.windowStateTitle')}
                          onChange={setRememberWindowState}
                        />
                      </div>

                      <div className="space-y-3 p-5">
                        <div className="flex flex-wrap items-center justify-between gap-4">
                          <div className="flex items-start gap-3">
                            <div
                              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                              style={{
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent)',
                              }}
                            >
                              <Bell className="h-4 w-4" />
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-[var(--text-primary)]">
                                {t('settings.notificationsTitle')}
                              </h3>
                              <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                                {t('settings.notificationsDesc')}
                              </p>
                            </div>
                          </div>
                          <ToggleSwitch
                            id="settings-notifications-toggle"
                            checked={Boolean(preferences.nativeNotifications)}
                            ariaLabel={t('settings.notificationsTitle')}
                            onChange={setNativeNotifications}
                          />
                        </div>

                        {preferences.nativeNotifications && (
                          <div className="ml-12 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2.5">
                            <div>
                              <p className="text-xs font-semibold text-[var(--text-primary)]">
                                {t('settings.notificationsAlwaysLabel')}
                              </p>
                              <p className="text-[11px] text-[var(--text-muted)]">
                                {t('settings.notificationsAlwaysDesc')}
                              </p>
                            </div>
                            <ToggleSwitch
                              id="settings-notifications-always-toggle"
                              size="sm"
                              checked={Boolean(preferences.notifyAlways)}
                              ariaLabel={t('settings.notificationsAlwaysLabel')}
                              onChange={setNotifyAlways}
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Comportement à la fermeture (Desktop) */}
                  {runtimeMode === 'desktop' && (
                    <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        {t('settings.closeBehaviorTitle')}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {t('settings.closeBehaviorDesc')}
                      </p>
                      <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
                        {['tray', 'quit'].map((mode) => {
                          const active = preferences.closeBehavior === mode;
                          return (
                            <button
                              key={mode}
                              id={`settings-close-${mode}`}
                              type="button"
                              onClick={() => setCloseBehavior(mode)}
                              className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
                                active
                                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                                  : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
                              }`}
                              style={
                                active ? { backgroundColor: 'var(--accent-soft)' } : undefined
                              }
                            >
                              <span className="text-xs font-semibold text-[var(--text-primary)]">
                                {t(`settings.closeOptions.${mode}.title`)}
                              </span>
                              <span className="mt-1 text-[11px] text-[var(--text-muted)]">
                                {t(`settings.closeOptions.${mode}.desc`)}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Qualité par défaut */}
                  <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-bold text-[var(--text-primary)]">
                          {t('settings.defaultQualityTitle')}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {t('settings.defaultQualityDesc')}
                        </p>
                      </div>
                      <span
                        className="rounded-lg px-2.5 py-1 font-mono text-xs font-bold tabular-nums"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        {preferences.defaultQuality}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={100}
                      step={5}
                      value={preferences.defaultQuality}
                      onChange={(e) => setDefaultQuality(Number(e.target.value))}
                      className="sift-range mt-3.5 w-full bg-[var(--bg-subtle)]"
                    />
                  </div>

                  {/* Réinitialisation des préférences d'interface */}
                  <div className="flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-5 py-3.5">
                    <span className="text-xs text-[var(--text-secondary)]">
                      {t('settings.resetPrefsHint')}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        resetPreferences(runtimeMode);
                        onNotify?.({ type: 'info', message: t('settings.resetPrefsToast') });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>{t('settings.resetPrefsButton')}</span>
                    </button>
                  </div>
                </>
              )}

              {/* ONGLET 3 : PERFORMANCE & MOTEURS */}
              {activeTab === 'performance' && (
                <>
                  <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                    <h3 className="text-sm font-bold text-[var(--text-primary)]">
                      {t('automation.perfTitle')}
                    </h3>
                    <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                      {t('automation.perfSubtitle')}
                    </p>
                    <div className="mt-3.5 grid gap-2.5 sm:grid-cols-3">
                      {PERF_KEYS.map(({ id, icon: Icon }) => {
                        const active = perfConfig.performanceProfile === id;
                        return (
                          <button
                            key={id}
                            type="button"
                            disabled={savingPerf}
                            onClick={() => handleSelectProfile(id)}
                            className={`flex flex-col items-start rounded-xl border p-3.5 text-left transition-all ${
                              active
                                ? 'border-[var(--accent)] bg-[var(--bg-card)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-[var(--border-hover)]'
                            }`}
                            style={
                              active ? { backgroundColor: 'var(--accent-soft)' } : undefined
                            }
                          >
                            <div className="flex w-full items-center justify-between">
                              <span
                                className="inline-flex items-center gap-1.5 text-xs font-bold"
                                style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                              >
                                <Icon className="h-3.5 w-3.5" />
                                <span>{t(`automation.profiles.${id}.name`)}</span>
                              </span>
                              {active && (
                                <CheckCircle2
                                  className="h-3.5 w-3.5"
                                  style={{ color: 'var(--accent)' }}
                                />
                              )}
                            </div>
                            <p className="mt-1.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                              {t(`automation.profiles.${id}.desc`)}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Module FFmpeg Audio / Vidéo */}
                  <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-start gap-3">
                        <div
                          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Film className="h-5 w-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2">
                            <h3 className="text-sm font-bold text-[var(--text-primary)]">
                              {t('engines.ffmpegTitle')}
                            </h3>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                ffmpegInstalled
                                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                                  : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                              }`}
                            >
                              {ffmpegInstalled
                                ? t('engines.statusActive')
                                : t('engines.statusNotInstalled')}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {t('engines.ffmpegSubtitle')}
                          </p>
                        </div>
                      </div>
                      <button
                        id="settings-manage-ffmpeg-btn"
                        type="button"
                        onClick={onOpenEngines}
                        className="sift-btn-accent inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                      >
                        <Cpu className="h-3.5 w-3.5" />
                        <span>{t('settings.manageEnginesBtn')}</span>
                      </button>
                    </div>
                  </div>

                  {/* Gestion de l'historique local */}
                  <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-bold text-[var(--text-primary)]">
                          {t('settings.historyToolsTitle')}
                        </h3>
                        <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                          {t('settings.historyToolsDesc')}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={exportingHistory}
                          onClick={() => handleExportHistory('csv')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 font-mono text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>CSV</span>
                        </button>
                        <button
                          type="button"
                          disabled={exportingHistory}
                          onClick={() => handleExportHistory('json')}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 font-mono text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>JSON</span>
                        </button>

                        {confirmClearHistory ? (
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={handleClearHistory}
                              className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              {t('history.confirmClear')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmClearHistory(false)}
                              className="rounded-xl border border-[var(--border-subtle)] px-2.5 py-1.5 text-xs text-[var(--text-secondary)]"
                            >
                              {t('history.cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmClearHistory(true)}
                            className="inline-flex items-center gap-1.5 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-1.5 text-xs font-semibold text-red-600 hover:bg-red-500/15 dark:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{t('history.clearAll')}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </>
              )}

              {/* ONGLET 4 : INTÉGRATION WINDOWS */}
              {runtimeMode === 'desktop' && activeTab === 'windows' && (
                <>
                  {/* Démarrage automatique avec Windows + option démarrer réduit */}
                  <div
                    id="settings-autostart-card"
                    className="sift-elevated space-y-3.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5"
                  >
                    <div>
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        {t('settings.autostartTitle')}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {t('settings.autostartSubtitle')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                      <div className="flex items-start gap-3">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Power className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                            {t('settings.autostartLabel')}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {autostart.loading || autostart.supported
                              ? t('settings.autostartHint')
                              : t('settings.autostartUnsupported')}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {(autostart.loading || autostart.saving) && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--text-muted)]" />
                        )}
                        <ToggleSwitch
                          id="settings-autostart-toggle"
                          checked={autostart.enabled}
                          disabled={autostart.loading || autostart.saving || !autostart.supported}
                          ariaLabel={t('settings.autostartLabel')}
                          onChange={handleToggleAutostart}
                        />
                      </div>
                    </div>

                    <div
                      className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-4 py-3 transition-opacity ${
                        autostart.supported && autostart.enabled ? 'opacity-100' : 'opacity-60'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {t('settings.autostartMinimizedLabel')}
                        </p>
                        <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                          {t('settings.autostartMinimizedHint')}
                        </p>
                      </div>
                      <ToggleSwitch
                        id="settings-autostart-minimized-toggle"
                        size="sm"
                        checked={autostart.startMinimized}
                        disabled={
                          autostart.loading ||
                          autostart.saving ||
                          !autostart.supported ||
                          !autostart.enabled
                        }
                        ariaLabel={t('settings.autostartMinimizedLabel')}
                        onChange={handleToggleAutostartMinimized}
                      />
                    </div>
                  </div>

                  {/* Clic-droit Explorateur Windows */}
                  <div className="sift-elevated space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                    <div>
                      <h3 className="text-sm font-bold text-[var(--text-primary)]">
                        {t('automation.windowsIntegrationTitle')}
                      </h3>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {t('automation.windowsIntegrationSubtitle')}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-4">
                      <div className="flex items-start gap-3">
                        <div
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <MousePointerClick className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                            {t('automation.contextMenuLabel')}
                          </p>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {contextMenu.loading || contextMenu.supported
                              ? t('automation.contextMenuHint')
                              : t('automation.contextMenuUnsupported')}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-2">
                        {(contextMenu.loading || contextMenu.saving) && (
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--text-muted)]" />
                        )}
                        <ToggleSwitch
                          id="settings-windows-context-menu-toggle"
                          checked={contextMenu.enabled}
                          disabled={
                            contextMenu.loading || contextMenu.saving || !contextMenu.supported
                          }
                          ariaLabel={t('automation.contextMenuLabel')}
                          onChange={handleToggleContextMenu}
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 text-xs leading-relaxed text-[var(--text-secondary)]">
                      <p className="font-semibold text-[var(--text-primary)]">
                        {t('settings.windowsHelpTitle')}
                      </p>
                      <p className="mt-1">{t('settings.windowsHelpBody')}</p>
                    </div>
                  </div>
                </>
              )}

              {/* ONGLET 5 : À PROPOS & MISES À JOUR */}
              {activeTab === 'about' && (
                <>
                  <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-6">
                    <div className="flex flex-wrap items-center gap-4">
                      <SiftLogo size={52} />
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
                            Sift
                          </h3>
                          <span
                            className="rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            v{currentVersion}
                          </span>
                        </div>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {t('footer.tagline')}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5">
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {t('settings.aboutModeLabel')}
                        </p>
                        <p className="mt-0.5 font-mono text-xs font-semibold text-[var(--text-primary)]">
                          {runtimeMode === 'desktop' ? t('desktop.badge') : t('portable.badge')}
                        </p>
                      </div>
                      <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5">
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {t('settings.aboutPrivacyLabel')}
                        </p>
                        <p className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                          <Sparkles className="h-3.5 w-3.5" />
                          <span>{t('settings.aboutPrivacyValue')}</span>
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-[var(--border-subtle)] pt-4">
                      <a
                        id="settings-report-issue-link"
                        href="https://github.com/CyprienCAV/sift/issues"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:border-[var(--border-hover)]"
                      >
                        <span>{t('settings.reportBugOrFormat')}</span>
                        <ExternalLink className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                      </a>

                      <a
                        href="https://github.com/CyprienCAV/sift/releases"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        <span>{t('footer.releases')}</span>
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>

                  {/* Bloc Mises à jour sobre (GitHub Releases — Desktop uniquement) */}
                  {runtimeMode === 'desktop' ? (
                    <div
                      id="settings-updates-card"
                      className="sift-elevated space-y-4 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-[var(--text-primary)]">
                              {t('settings.updatesTitle')}
                            </h3>
                            <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-secondary)]">
                              {t('settings.updatesCurrentVersion')} v{currentVersion}
                            </span>
                            {updateResult?.status === 'up_to_date' && (
                              <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-600 dark:text-emerald-300">
                                {t('settings.updatesUpToDateBadge')}
                              </span>
                            )}
                            {updateResult?.status === 'update_available' && (
                              <span
                                className="rounded-full px-2 py-0.5 font-mono text-[10px] font-semibold"
                                style={{
                                  backgroundColor: 'var(--accent-soft)',
                                  color: 'var(--accent)',
                                }}
                              >
                                {t('settings.updatesAvailableBadge', {
                                  version: updateResult.latestVersion,
                                })}
                              </span>
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                            {t('settings.updatesDesc')}
                          </p>
                        </div>

                        <button
                          id="settings-check-updates-btn"
                          type="button"
                          disabled={checkingUpdates}
                          onClick={() => onCheckUpdates?.()}
                          className="sift-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
                        >
                          <RefreshCw
                            className={`h-3.5 w-3.5 ${checkingUpdates ? 'animate-spin' : ''}`}
                          />
                          <span>
                            {checkingUpdates
                              ? t('settings.updatesChecking')
                              : t('settings.updatesCheckButton')}
                          </span>
                        </button>
                      </div>

                      {updateResult?.status === 'update_available' && (
                        <div
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-ring)] p-3.5"
                          style={{ backgroundColor: 'var(--accent-soft)' }}
                        >
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {t('settings.updatesAvailableTitle', {
                              version: updateResult.latestVersion,
                            })}
                          </p>
                          <div className="flex flex-wrap items-center gap-2">
                            <a
                              href={updateResult.downloadUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="sift-btn-accent inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                            >
                              <Download className="h-3.5 w-3.5" />
                              <span>{t('settings.updatesDownloadSetup')}</span>
                            </a>
                            <a
                              href={updateResult.releaseUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="sift-btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                            >
                              <span>{t('settings.updatesViewRelease')}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          </div>
                        </div>
                      )}

                      {updateResult?.status === 'up_to_date' && (
                        <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          <span>{t('settings.updatesUpToDate')}</span>
                        </p>
                      )}

                      {updateResult?.status === 'error' && (
                        <p className="text-xs text-[var(--text-muted)]">
                          {t('settings.updatesOffline')}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border-subtle)] pt-3.5">
                        <div>
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {t('settings.updatesAutoLabel')}
                          </p>
                          <p className="text-[11px] text-[var(--text-muted)]">
                            {t('settings.updatesAutoDesc')}
                          </p>
                        </div>
                        <ToggleSwitch
                          id="settings-auto-updates-toggle"
                          size="sm"
                          checked={Boolean(preferences.autoCheckUpdates)}
                          ariaLabel={t('settings.updatesAutoLabel')}
                          onChange={setAutoCheckUpdates}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5">
                      <p className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                        <Usb className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                        <span>{t('portable.aboutNote')}</span>
                      </p>
                    </div>
                  )}
                </>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
