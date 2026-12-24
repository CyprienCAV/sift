import {
  ArrowLeftRight,
  HardDrive,
  History,
  Loader2,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Power,
  Search,
  Settings,
  Sun,
  Usb,
  Workflow,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import SiftLogo from './SiftLogo.jsx';
import TitleBar from './TitleBar.jsx';

const SIDEBAR_STORAGE_KEY = 'sift-sidebar-collapsed';

function readInitialCollapsed() {
  if (typeof window === 'undefined') return false;
  try {
    return window.localStorage.getItem(SIDEBAR_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function formatSavedBytes(bytes, lang) {
  const num = Math.max(0, Number(bytes || 0));
  const unitB = lang === 'en' ? 'B' : 'o';
  const unitKB = lang === 'en' ? 'KB' : 'Ko';
  const unitMB = lang === 'en' ? 'MB' : 'Mo';
  const unitGB = lang === 'en' ? 'GB' : 'Go';
  if (num < 1024) return `${num} ${unitB}`;
  if (num < 1024 * 1024) return `${(num / 1024).toFixed(1)} ${unitKB}`;
  if (num < 1024 * 1024 * 1024) return `${(num / (1024 * 1024)).toFixed(2)} ${unitMB}`;
  return `${(num / (1024 * 1024 * 1024)).toFixed(2)} ${unitGB}`;
}

function AnimatedSavedBytes({ bytes, lang, reducedMotion }) {
  const target = Math.max(0, Number(bytes || 0));
  const [displayed, setDisplayed] = useState(target);
  const prevTargetRef = useRef(target);

  useEffect(() => {
    const startVal = prevTargetRef.current;
    prevTargetRef.current = target;
    if (reducedMotion || startVal === target) return undefined;

    let frame = 0;
    const totalFrames = 18;
    let rafId = 0;
    const step = () => {
      frame += 1;
      const eased = 1 - Math.pow(1 - frame / totalFrames, 3);
      setDisplayed(Math.round(startVal + (target - startVal) * eased));
      if (frame < totalFrames) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplayed(target);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target, reducedMotion]);

  return <>{formatSavedBytes(reducedMotion ? target : displayed, lang)}</>;
}

/**
 * Coquille applicative native plein écran (Desktop ++ et USB Portable).
 * Profondeur en couches (grain subtil + halo ambiant --accent), zéro doublon Ctrl K,
 * mini-widget d'espace économisé et transitions floutées fluides entre les 4 vues.
 */
export default function DesktopShell({
  runtimeMode,
  activeView,
  onSelectView,
  apiOnline,
  activeWatchCount,
  totalSavedBytes = 0,
  converting = false,
  onOpenCommandPalette,
  onPortableShutdown,
  onNotify,
  children,
}) {
  const { lang, t } = useLanguage();
  const { isDark, toggleTheme, isCompact, reducedMotion } = usePreferences();
  const [collapsed, setCollapsed] = useState(readInitialCollapsed);
  const [shuttingDown, setShuttingDown] = useState(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }, [collapsed]);

  const navItems = [
    { id: 'converter', label: t('shell.nav.converter'), icon: ArrowLeftRight, shortcut: 'Ctrl+1' },
    {
      id: 'automation',
      label: t('shell.nav.automation'),
      icon: Workflow,
      shortcut: 'Ctrl+2',
      badge: activeWatchCount > 0 ? activeWatchCount : null,
    },
    { id: 'history', label: t('shell.nav.history'), icon: History, shortcut: 'Ctrl+3' },
    { id: 'settings', label: t('shell.nav.settings'), icon: Settings, shortcut: 'Ctrl+4' },
  ];

  const activeNav = navItems.find((item) => item.id === activeView) || navItems[0];

  const handlePortableEject = async () => {
    if (shuttingDown) return;
    if (!window.confirm(t('portable.shutdownConfirm'))) return;
    setShuttingDown(true);
    try {
      await api.shutdownPortableServer();
      onPortableShutdown?.();
    } catch (err) {
      setShuttingDown(false);
      onNotify?.({
        type: 'error',
        message: err.message || t('portable.shutdownError'),
      });
    }
  };

  const statusText = !apiOnline
    ? t('shell.statusOffline')
    : converting
      ? t('converter.convertingButton')
      : activeWatchCount > 0
        ? t('shell.statusWatching').replace('{count}', String(activeWatchCount))
        : t('shell.statusReady');

  const hasSavedBytes = Number(totalSavedBytes || 0) > 0;
  const savedTooltip = hasSavedBytes
    ? `${t('shell.savedSpaceLabel')} : ${formatSavedBytes(totalSavedBytes, lang)}`
    : `${t('shell.savedSpaceLabel')} — ${t('shell.noConversionsYet')}`;

  return (
    <div
      id="sift-desktop-shell"
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]"
    >
      {/* Barre supérieure : TitleBar frameless en Desktop ++, barre compacte USB en Portable */}
      {runtimeMode === 'desktop' ? (
        <TitleBar
          activeViewLabel={activeNav.label}
          converting={converting}
          onOpenCommandPalette={onOpenCommandPalette}
          onNotify={onNotify}
        />
      ) : (
        <header className="sift-inset-highlight relative z-20 flex h-[42px] shrink-0 select-none items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5">
          <div className="flex items-center gap-2 text-xs">
            <SiftLogo size={20} interactive converting={converting} />
            <span className="text-[13px] font-semibold tracking-tight">Sift</span>
            <span
              className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Usb className="h-3 w-3" />
              <span>{t('portable.badge')}</span>
            </span>
          </div>

          <button
            id="titlebar-command-trigger"
            type="button"
            onClick={onOpenCommandPalette}
            className="sift-inset-highlight hidden h-[26px] w-full max-w-[270px] items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-[11px] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)] sm:flex"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Search className="h-3 w-3 shrink-0 opacity-75" />
              <span className="truncate">{t('titlebar.searchPlaceholder')}</span>
            </span>
            <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1.5 font-mono text-[10px]">
              Ctrl K
            </kbd>
          </button>

          <button
            type="button"
            onClick={handlePortableEject}
            disabled={shuttingDown}
            className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-red-500/25 bg-red-500/10 px-2.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500/15 disabled:opacity-60 dark:text-red-400"
          >
            {shuttingDown ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Power className="h-3.5 w-3.5" />
            )}
            <span>{t('portable.quitButton')}</span>
          </button>
        </header>
      )}

      {/* Corps plein écran : Sidebar gauche fixe + Vue unique active */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <motion.aside
          id="sift-sidebar"
          initial={false}
          animate={{ width: collapsed ? 64 : 220 }}
          transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          className="relative z-10 flex shrink-0 flex-col justify-between overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-panel)]"
        >
          {/* En-tête de sidebar + navigation */}
          <div className="flex flex-col gap-1 p-2">
            <div
              className={`mb-1 flex items-center ${
                collapsed ? 'justify-center' : 'justify-between px-2'
              }`}
            >
              {!collapsed ? (
                <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                  {t('shell.workspace')}
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => setCollapsed((prev) => !prev)}
                title={collapsed ? t('shell.expandSidebar') : t('shell.collapseSidebar')}
                aria-label={collapsed ? t('shell.expandSidebar') : t('shell.collapseSidebar')}
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/[0.07]"
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-3.5 w-3.5" />
                ) : (
                  <PanelLeftClose className="h-3.5 w-3.5" />
                )}
              </button>
            </div>

            <nav aria-label="Main navigation" className="flex flex-col gap-1">
              {navItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeView === item.id;
                return (
                  <button
                    key={item.id}
                    id={`sidebar-nav-${item.id}`}
                    type="button"
                    onClick={() => onSelectView(item.id)}
                    title={`${item.label} (${item.shortcut})`}
                    className={`group relative flex w-full items-center gap-2.5 rounded-lg text-left text-[13px] font-medium transition-colors ${
                      collapsed ? 'justify-center px-0' : 'px-2.5'
                    } ${isCompact ? 'py-1.5' : 'py-2'} ${
                      isActive
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-black/[0.045] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="sidebar-active-pill"
                        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                        className="sift-inset-highlight pointer-events-none absolute inset-0 rounded-lg border border-[var(--border-hover)]"
                        style={{ backgroundColor: 'var(--accent-soft)' }}
                      />
                    ) : null}
                    {isActive ? (
                      <motion.span
                        layoutId="sidebar-active-bar"
                        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                        className="pointer-events-none absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                        style={{
                          backgroundColor: 'var(--accent)',
                          boxShadow: '0 0 8px var(--accent-ring)',
                        }}
                      />
                    ) : null}

                    <Icon
                      className="relative z-10 h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105"
                      style={isActive ? { color: 'var(--accent)' } : undefined}
                    />
                    {!collapsed ? (
                      <span className="relative z-10 flex-1 truncate">{item.label}</span>
                    ) : null}
                    {!collapsed && item.badge ? (
                      <span
                        className="relative z-10 rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        {item.badge}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Pied de sidebar : statut vivant + mini-widget Espace économisé + switch thème */}
          <div className="flex flex-col gap-1.5 border-t border-[var(--border-subtle)] p-2">
            {/* Statut moteur local */}
            <div
              title={statusText}
              className={`flex items-center gap-2 rounded-lg px-2 py-1 text-[11px] text-[var(--text-secondary)] ${
                collapsed ? 'justify-center px-0' : ''
              }`}
            >
              <span className="relative flex h-2 w-2 shrink-0">
                <span
                  className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-55 ${
                    !apiOnline ? 'bg-amber-400' : converting ? 'bg-sky-400' : 'bg-emerald-400'
                  }`}
                />
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    !apiOnline ? 'bg-amber-500' : converting ? 'bg-sky-500' : 'bg-emerald-500'
                  }`}
                />
              </span>
              {!collapsed ? <span className="truncate font-medium">{statusText}</span> : null}
            </div>

            {/* Mini-widget Espace économisé (sans doublon Ctrl K) + Thème */}
            <div
              className={`flex items-center gap-1.5 ${collapsed ? 'flex-col' : 'justify-between'}`}
            >
              <button
                id="sidebar-saved-widget"
                type="button"
                onClick={() => onSelectView('history')}
                title={savedTooltip}
                className={`sift-inset-highlight group flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-left transition-colors hover:border-[var(--border-hover)] ${
                  collapsed ? 'h-8 w-8 justify-center' : 'min-w-0 flex-1 px-2.5 py-1.5'
                }`}
              >
                <HardDrive
                  className={`h-3.5 w-3.5 shrink-0 transition-transform group-hover:scale-105 ${
                    hasSavedBytes ? '' : 'text-[var(--text-muted)]'
                  }`}
                  style={hasSavedBytes ? { color: '#10b981' } : undefined}
                />
                {!collapsed ? (
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[10px] font-medium leading-tight text-[var(--text-muted)]">
                      {t('shell.savedSpaceLabel')}
                    </p>
                    {hasSavedBytes ? (
                      <p className="truncate font-mono text-[11px] font-bold leading-tight text-[var(--text-primary)] tabular-nums">
                        <AnimatedSavedBytes
                          bytes={totalSavedBytes}
                          lang={lang}
                          reducedMotion={reducedMotion}
                        />
                      </p>
                    ) : (
                      <p className="truncate text-[11px] font-medium leading-tight text-[var(--text-secondary)]">
                        {t('shell.noConversionsYet')}
                      </p>
                    )}
                  </div>
                ) : null}
              </button>

              <button
                id="sidebar-theme-toggle"
                type="button"
                onClick={toggleTheme}
                title={isDark ? t('nav.themeLight') : t('nav.themeDark')}
                aria-label={isDark ? t('nav.themeLight') : t('nav.themeDark')}
                className="sift-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </motion.aside>

        {/* Conteneur principal : grain tactile + halo ambiant --accent + transition floutée */}
        <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--bg-app)]">
          <div aria-hidden="true" className="sift-ambient-glow absolute inset-0 z-0" />
          <div aria-hidden="true" className="sift-noise-overlay absolute inset-0 z-0" />

          <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeView}
                initial={
                  reducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: 8, filter: 'blur(2px)' }
                }
                animate={
                  reducedMotion
                    ? { opacity: 1 }
                    : { opacity: 1, y: 0, filter: 'blur(0px)' }
                }
                exit={
                  reducedMotion
                    ? { opacity: 0 }
                    : { opacity: 0, y: -5, filter: 'blur(2px)' }
                }
                transition={{ duration: reducedMotion ? 0.1 : 0.2, ease: [0.16, 1, 0.3, 1] }}
                className="flex h-full min-h-0 w-full flex-col overflow-hidden"
              >
                {children}
              </motion.div>
            </AnimatePresence>
          </div>
        </main>
      </div>
    </div>
  );
}
