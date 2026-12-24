import {
  ArrowLeftRight,
  Cpu,
  FolderOpen,
  FolderOutput,
  Gauge,
  HardDrive,
  History,
  Layers,
  Leaf,
  Moon,
  MousePointerClick,
  Palette,
  Play,
  Power,
  RefreshCw,
  Search,
  Settings,
  Sun,
  Usb,
  Workflow,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { IS_STANDALONE, api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { ACCENT_LIST } from '../context/preferencesConfig.js';
import {
  getAutostartStatus,
  getContextMenuStatus,
  hasTauriRuntime,
  isTauriDesktop,
  openFolder,
  setAutostartEnabled,
  setContextMenuEnabled,
} from '../utils/desktopBridge.js';

/**
 * Palette de commandes globale (Ctrl+K / Cmd+K) avec raccourcis clavier affichés.
 */
export default function CommandPalette({
  isOpen,
  onClose,
  isDesktopShell,
  runtimeMode = 'standard',
  onSelectView,
  onOpenSettingsTab,
  onCheckUpdates,
  onOpenEngines,
  onPortableEject,
  workflows = [],
  onRunWorkflow,
  onPerfChanged,
  onNotify,
}) {
  const { t } = useLanguage();
  const { preferences, isDark, toggleTheme, setAccent, setDensity } = usePreferences();
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);
  const listRef = useRef(null);

  const handleOpenReset = () => {
    setQuery('');
    setSelectedIndex(0);
  };

  useEffect(() => {
    if (!isOpen) return undefined;
    const timer = setTimeout(() => inputRef.current?.focus(), 25);
    return () => clearTimeout(timer);
  }, [isOpen]);

  const allCommands = useMemo(() => {
    const items = [];

    // 1. Navigation (avec badges Ctrl+1..4 en mode Desktop)
    if (isDesktopShell) {
      items.push(
        {
          id: 'nav-converter',
          group: t('palette.groups.navigation'),
          label: t('shell.nav.converter'),
          keywords: 'convertir convert studio image pdf zip ctrl+1',
          icon: ArrowLeftRight,
          shortcut: 'Ctrl+1',
          run: () => onSelectView?.('converter'),
        },
        {
          id: 'nav-automation',
          group: t('palette.groups.navigation'),
          label: t('shell.nav.automation'),
          keywords: 'automatisation pipelines workflows watch folders dossiers ctrl+2',
          icon: Workflow,
          shortcut: 'Ctrl+2',
          run: () => onSelectView?.('automation'),
        },
        {
          id: 'nav-history',
          group: t('palette.groups.navigation'),
          label: t('shell.nav.history'),
          keywords: 'historique history stats csv json ctrl+3',
          icon: History,
          shortcut: 'Ctrl+3',
          run: () => onSelectView?.('history'),
        },
        {
          id: 'nav-settings',
          group: t('palette.groups.navigation'),
          label: t('shell.nav.settings'),
          keywords: 'reglages settings parametres theme langue accent ctrl+4',
          icon: Settings,
          shortcut: runtimeMode === 'portable' ? undefined : 'Ctrl+4',
          run: () => onSelectView?.('settings'),
        },
        ...(runtimeMode === 'portable'
          ? [
              {
                id: 'nav-usb-storage',
                group: t('palette.groups.navigation'),
                label: t('palette.openUsbStorage'),
                keywords: 'usb cle stockage backup export import ffmpeg espace libre ctrl+4',
                icon: HardDrive,
                shortcut: 'Ctrl+4',
                run: () => onOpenSettingsTab?.('usb'),
              },
            ]
          : []),
        {
          id: 'action-open-files',
          group: t('palette.groups.tools'),
          label: t('palette.openFilePicker'),
          keywords: 'ouvrir fichier parcourir browse open files ctrl+o',
          icon: FolderOpen,
          shortcut: 'Ctrl+O',
          run: () => {
            onSelectView?.('converter');
            setTimeout(() => {
              document.getElementById('converter-file-input')?.click();
            }, 80);
          },
        },
      );
    } else {
      const webTargets = [
        { id: 'converter', label: t('nav.converter'), icon: ArrowLeftRight },
        { id: 'automation', label: t('nav.automation'), icon: Workflow },
        { id: 'history', label: t('nav.history'), icon: History },
        { id: 'downloads', label: t('nav.downloads'), icon: Layers },
      ];
      for (const target of webTargets) {
        items.push({
          id: `web-nav-${target.id}`,
          group: t('palette.groups.navigation'),
          label: target.label,
          keywords: target.id,
          icon: target.icon,
          run: () => {
            document.getElementById(target.id)?.scrollIntoView({ behavior: 'smooth' });
          },
        });
      }
    }

    // 2. Apparence
    items.push({
      id: 'action-toggle-theme',
      group: t('palette.groups.appearance'),
      label: isDark ? t('palette.switchToLight') : t('palette.switchToDark'),
      keywords: 'theme dark light sombre clair mode',
      icon: isDark ? Sun : Moon,
      run: () => {
        toggleTheme();
        onNotify?.({
          type: 'info',
          message: isDark ? t('palette.switchedLightToast') : t('palette.switchedDarkToast'),
        });
      },
    });

    items.push({
      id: 'action-toggle-density',
      group: t('palette.groups.appearance'),
      label:
        preferences.density === 'compact'
          ? t('palette.densityComfortable')
          : t('palette.densityCompact'),
      keywords: 'densite density compact comfortable',
      icon: Layers,
      run: () => {
        const next = preferences.density === 'compact' ? 'comfortable' : 'compact';
        setDensity(next);
        onNotify?.({
          type: 'info',
          message:
            next === 'compact'
              ? t('palette.densityCompactToast')
              : t('palette.densityComfortableToast'),
        });
      },
    });

    for (const preset of ACCENT_LIST) {
      items.push({
        id: `accent-${preset.id}`,
        group: t('palette.groups.appearance'),
        label: t('palette.accentChoice', { name: t(`settings.accents.${preset.id}`) }),
        keywords: `accent color couleur ${preset.id} ${t(`settings.accents.${preset.id}`)}`,
        icon: Palette,
        swatch: preset.swatch,
        active: preferences.accent === preset.id,
        run: () => {
          setAccent(preset.id);
          onNotify?.({
            type: 'info',
            message: t('palette.accentChangedToast', {
              name: t(`settings.accents.${preset.id}`),
            }),
          });
        },
      });
    }

    // 3. Performance
    const perfModes = [
      { id: 'eco', icon: Leaf },
      { id: 'normal', icon: Gauge },
      { id: 'turbo', icon: Zap },
    ];
    for (const mode of perfModes) {
      items.push({
        id: `perf-${mode.id}`,
        group: t('palette.groups.performance'),
        label: t('palette.setPerfProfile', {
          profile: t(`automation.profiles.${mode.id}.name`),
        }),
        keywords: `performance eco normal turbo cpu speed vitesse ${mode.id}`,
        icon: mode.icon,
        run: async () => {
          try {
            await api.updateSystemSettings({ performanceProfile: mode.id });
            onPerfChanged?.();
            onNotify?.({
              type: 'success',
              message: t('automation.profileSavedToast', {
                profile: t(`automation.profiles.${mode.id}.name`),
              }),
            });
          } catch (err) {
            onNotify?.({ type: 'error', message: err?.message || String(err) });
          }
        },
      });
    }

    // 4. Outils, Dossier de sortie & Intégration Windows
    if (!IS_STANDALONE) {
      items.push({
        id: 'tool-open-engines',
        group: t('palette.groups.tools'),
        label: t('palette.openFfmpegManager'),
        keywords: 'ffmpeg audio video mp4 mp3 moteurs engines',
        icon: Cpu,
        run: () => onOpenEngines?.(),
      });
    }

    if (isDesktopShell && runtimeMode === 'desktop') {
      items.push(
        {
          id: 'tool-open-output-folder',
          group: t('palette.groups.tools'),
          label: t('palette.openOutputFolder'),
          keywords: 'dossier sortie output folder explorer destination ouvrir',
          icon: FolderOutput,
          run: async () => {
            if (!preferences.defaultOutputDir) {
              onOpenSettingsTab?.('general');
              onNotify?.({ type: 'info', message: t('palette.outputFolderUnsetToast') });
              return;
            }
            if (!hasTauriRuntime()) {
              onNotify?.({ type: 'info', message: t('settings.outputFolderBrowseUnsupported') });
              return;
            }
            try {
              await openFolder(preferences.defaultOutputDir);
            } catch (err) {
              onNotify?.({ type: 'error', message: err?.message || String(err) });
            }
          },
        },
        {
          id: 'tool-toggle-autostart',
          group: t('palette.groups.tools'),
          label: t('palette.toggleAutostart'),
          keywords: 'autostart demarrage windows startup boot login',
          icon: Power,
          run: async () => {
            try {
              const current = await getAutostartStatus();
              if (!current.supported) {
                onNotify?.({ type: 'info', message: t('settings.autostartUnsupported') });
                return;
              }
              const next = await setAutostartEnabled(!current.enabled, current.startMinimized);
              onNotify?.({
                type: 'success',
                message: next.enabled
                  ? t('settings.autostartEnabledToast')
                  : t('settings.autostartDisabledToast'),
              });
            } catch (err) {
              onNotify?.({ type: 'error', message: err?.message || String(err) });
            }
          },
        },
        {
          id: 'tool-check-updates',
          group: t('palette.groups.tools'),
          label: t('palette.checkUpdates'),
          keywords: 'mise a jour update version github release',
          icon: RefreshCw,
          run: () => {
            onOpenSettingsTab?.('about');
            onCheckUpdates?.();
          },
        },
      );
    }

    if (runtimeMode === 'portable') {
      items.push({
        id: 'tool-portable-eject',
        group: t('palette.groups.tools'),
        label: t('palette.ejectUsb'),
        keywords: 'quitter ejecter arreter cle usb eject shutdown stop power',
        icon: Usb,
        run: () => onPortableEject?.(),
      });
    }

    if (runtimeMode === 'desktop' && isTauriDesktop()) {
      items.push({
        id: 'tool-toggle-context-menu',
        group: t('palette.groups.tools'),
        label: t('palette.toggleWindowsContextMenu'),
        keywords: 'windows clic droit explorateur right click context menu',
        icon: MousePointerClick,
        run: async () => {
          try {
            const current = await getContextMenuStatus();
            if (!current.supported) {
              onNotify?.({ type: 'info', message: t('automation.contextMenuUnsupported') });
              return;
            }
            const next = await setContextMenuEnabled(!current.enabled);
            onNotify?.({
              type: 'success',
              message: next.enabled
                ? t('automation.contextMenuEnabledToast')
                : t('automation.contextMenuDisabledToast'),
            });
          } catch (err) {
            onNotify?.({ type: 'error', message: err?.message || String(err) });
          }
        },
      });
    }

    // 5. Pipelines existants
    for (const wf of workflows) {
      items.push({
        id: `run-workflow-${wf.id}`,
        group: t('palette.groups.pipelines'),
        label: t('palette.runPipeline', { name: wf.name }),
        keywords: `pipeline workflow ${wf.name} ${wf.target_format}`,
        icon: Play,
        badge: wf.target_format === 'same' ? 'SAME' : `.${wf.target_format.toUpperCase()}`,
        run: () => onRunWorkflow?.(wf.id),
      });
    }

    return items;
  }, [
    isDesktopShell,
    runtimeMode,
    isDark,
    preferences,
    workflows,
    t,
    toggleTheme,
    setAccent,
    setDensity,
    onSelectView,
    onOpenSettingsTab,
    onCheckUpdates,
    onOpenEngines,
    onPortableEject,
    onRunWorkflow,
    onPerfChanged,
    onNotify,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allCommands;
    return allCommands.filter((cmd) => {
      const hay = `${cmd.label} ${cmd.group} ${cmd.keywords || ''}`.toLowerCase();
      return q.split(/\s+/).every((part) => hay.includes(part));
    });
  }, [allCommands, query]);

  const safeIndex = filtered.length > 0 ? Math.min(selectedIndex, filtered.length - 1) : 0;

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose?.();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setSelectedIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setSelectedIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (event.key === 'Enter' && filtered[safeIndex]) {
        event.preventDefault();
        const cmd = filtered[safeIndex];
        onClose?.();
        cmd.run?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, filtered, safeIndex, onClose]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector(`[data-cmd-index="${safeIndex}"]`);
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ block: 'nearest' });
    }
  }, [safeIndex]);

  const groupedSections = useMemo(() => {
    const map = new Map();
    filtered.forEach((cmd, flatIndex) => {
      if (!map.has(cmd.group)) map.set(cmd.group, []);
      map.get(cmd.group).push({ ...cmd, flatIndex });
    });
    return Array.from(map.entries());
  }, [filtered]);

  return (
    <AnimatePresence onExitComplete={handleOpenReset}>
      {isOpen ? (
        <motion.div
          id="sift-command-palette"
          role="dialog"
          aria-modal="true"
          aria-label={t('palette.ariaLabel')}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.14 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose?.();
          }}
          className="fixed inset-0 z-[60] flex items-start justify-center bg-black/55 px-4 pt-[12vh] backdrop-blur-sm"
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ type: 'spring', stiffness: 480, damping: 34 }}
            className="sift-palette-panel w-full max-w-lg overflow-hidden rounded-2xl border border-[var(--border-hover)] bg-[var(--bg-card)]"
          >
            {/* Barre de recherche */}
            <div className="flex items-center gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
              <input
                ref={inputRef}
                id="command-palette-input"
                type="text"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSelectedIndex(0);
                }}
                placeholder={t('palette.searchPlaceholder')}
                className="w-full bg-transparent text-sm text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)]"
              />
              <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                Esc
              </kbd>
            </div>

            {/* Liste des commandes (scrollbar ultra-fine 4px au survol) */}
            <div ref={listRef} className="sift-scroll-thin max-h-[340px] overflow-y-auto p-2">
              {groupedSections.length === 0 ? (
                <p className="py-10 text-center text-xs text-[var(--text-muted)]">
                  {t('palette.noResults')}
                </p>
              ) : (
                groupedSections.map(([groupLabel, groupItems]) => (
                  <div key={groupLabel} className="mb-2 last:mb-0">
                    <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                      {groupLabel}
                    </p>
                    <div className="space-y-0.5">
                      {groupItems.map((cmd) => {
                        const Icon = cmd.icon;
                        const isSelected = cmd.flatIndex === safeIndex;
                        return (
                          <button
                            key={cmd.id}
                            data-cmd-index={cmd.flatIndex}
                            data-selected={isSelected ? 'true' : 'false'}
                            type="button"
                            onMouseEnter={() => setSelectedIndex(cmd.flatIndex)}
                            onClick={() => {
                              onClose?.();
                              cmd.run?.();
                            }}
                            className={`relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-xl py-2 pl-3 pr-2.5 text-left text-xs font-medium transition-colors ${
                              isSelected
                                ? 'sift-inset-highlight text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                            }`}
                            style={
                              isSelected
                                ? {
                                    backgroundColor: 'var(--accent-soft)',
                                    boxShadow: 'inset 0 0 0 1px var(--accent-ring)',
                                  }
                                : undefined
                            }
                          >
                            {isSelected && (
                              <span
                                aria-hidden="true"
                                className="pointer-events-none absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                                style={{
                                  backgroundColor: 'var(--accent)',
                                  boxShadow: '0 0 8px var(--accent-ring)',
                                }}
                              />
                            )}
                            <span className="flex min-w-0 items-center gap-2.5">
                              {cmd.swatch ? (
                                <span
                                  className="h-3.5 w-3.5 shrink-0 rounded-full ring-2 ring-white/25"
                                  style={{ backgroundColor: cmd.swatch }}
                                />
                              ) : (
                                <Icon
                                  className="h-3.5 w-3.5 shrink-0"
                                  style={isSelected ? { color: 'var(--accent)' } : undefined}
                                />
                              )}
                              <span className="truncate">{cmd.label}</span>
                            </span>

                            <span className="flex shrink-0 items-center gap-1.5">
                              {cmd.active && (
                                <span
                                  className="h-1.5 w-1.5 rounded-full"
                                  style={{ backgroundColor: 'var(--accent)' }}
                                />
                              )}
                              {cmd.shortcut && (
                                <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                                  {cmd.shortcut}
                                </kbd>
                              )}
                              {cmd.badge && (
                                <span className="rounded bg-[var(--bg-app)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-muted)]">
                                  {cmd.badge}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Pied de palette avec mémo raccourcis */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-2 text-[10px] text-[var(--text-muted)]">
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="font-mono text-[var(--text-secondary)]">↑↓</kbd>{' '}
                  {t('palette.hintNavigate')}
                </span>
                <span>
                  <kbd className="font-mono text-[var(--text-secondary)]">↵</kbd>{' '}
                  {t('palette.hintRun')}
                </span>
              </div>
              {isDesktopShell ? (
                <div className="flex items-center gap-2.5 font-mono">
                  <span>Ctrl+V {t('palette.hintPaste')}</span>
                  <span>·</span>
                  <span>Ctrl+↵ {t('palette.hintConvert')}</span>
                </div>
              ) : (
                <span className="font-mono">Ctrl K</span>
              )}
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
