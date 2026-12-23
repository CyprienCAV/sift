import {
  ArrowLeftRight,
  Command,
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
import { useEffect, useState } from 'react';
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

/**
 * Coquille applicative native plein écran (Desktop ++ et USB Portable).
 * Zéro scroll global sur le body, sidebar fixe rétractable et transitions fluides entre les 4 vues.
 */
export default function DesktopShell({
  runtimeMode,
  activeView,
  onSelectView,
  apiOnline,
  activeWatchCount,
  onOpenCommandPalette,
  onPortableShutdown,
  onNotify,
  children,
}) {
  const { t } = useLanguage();
  const { isDark, toggleTheme, isCompact } = usePreferences();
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
    { id: 'converter', label: t('shell.nav.converter'), icon: ArrowLeftRight },
    {
      id: 'automation',
      label: t('shell.nav.automation'),
      icon: Workflow,
      badge: activeWatchCount > 0 ? activeWatchCount : null,
    },
    { id: 'history', label: t('shell.nav.history'), icon: History },
    { id: 'settings', label: t('shell.nav.settings'), icon: Settings },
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
    : activeWatchCount > 0
      ? t('shell.statusWatching').replace('{count}', String(activeWatchCount))
      : t('shell.statusReady');

  return (
    <div
      id="sift-desktop-shell"
      className="flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]"
    >
      {/* Barre supérieure : TitleBar frameless en Desktop ++, barre compacte USB en Portable */}
      {runtimeMode === 'desktop' ? (
        <TitleBar
          activeViewLabel={activeNav.label}
          onOpenCommandPalette={onOpenCommandPalette}
          onNotify={onNotify}
        />
      ) : (
        <header className="flex h-[42px] shrink-0 select-none items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5">
          <div className="flex items-center gap-2 text-xs">
            <SiftLogo size={20} />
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
            className="hidden h-[26px] w-full max-w-[260px] items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-[11px] text-[var(--text-muted)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)] sm:flex"
          >
            <span className="flex items-center gap-1.5 truncate">
              <Search className="h-3 w-3 shrink-0 opacity-70" />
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
      <div className="flex min-h-0 flex-1 overflow-hidden">
        <motion.aside
          id="sift-sidebar"
          initial={false}
          animate={{ width: collapsed ? 64 : 220 }}
          transition={{ type: 'spring', stiffness: 420, damping: 36 }}
          className="flex shrink-0 flex-col justify-between overflow-hidden border-r border-[var(--border-subtle)] bg-[var(--bg-panel)]"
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
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-[var(--text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/[0.06]"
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
                    title={collapsed ? item.label : undefined}
                    className={`relative flex w-full items-center gap-2.5 rounded-lg text-left text-[13px] font-medium transition-colors ${
                      collapsed ? 'justify-center px-0' : 'px-2.5'
                    } ${isCompact ? 'py-1.5' : 'py-2'} ${
                      isActive
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-black/[0.04] hover:text-[var(--text-primary)] dark:hover:bg-white/[0.04]'
                    }`}
                  >
                    {isActive ? (
                      <motion.span
                        layoutId="sidebar-active-pill"
                        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                        className="pointer-events-none absolute inset-0 rounded-lg border border-[var(--border-hover)]"
                        style={{ backgroundColor: 'var(--accent-soft)' }}
                      />
                    ) : null}
                    {isActive ? (
                      <motion.span
                        layoutId="sidebar-active-bar"
                        transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                        className="pointer-events-none absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full"
                        style={{ backgroundColor: 'var(--accent)' }}
                      />
                    ) : null}

                    <Icon
                      className="relative z-10 h-4 w-4 shrink-0"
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

          {/* Pied de sidebar : statut vivant + raccourci Ctrl K + switch thème rapide */}
          <div className="flex flex-col gap-1.5 border-t border-[var(--border-subtle)] p-2">
            {/* Statut moteur local */}
            <div
              title={statusText}
              className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] text-[var(--text-secondary)] ${
                collapsed ? 'justify-center px-0' : ''
              }`}
            >
              <span className="relative flex h-2 w-2 shrink-0">
                <span
                  className={`absolute inline-flex h-full w-full animate-ping rounded-full opacity-55 ${
                    apiOnline ? 'bg-emerald-400' : 'bg-amber-400'
                  }`}
                />
                <span
                  className={`relative inline-flex h-2 w-2 rounded-full ${
                    apiOnline ? 'bg-emerald-500' : 'bg-amber-500'
                  }`}
                />
              </span>
              {!collapsed ? <span className="truncate font-medium">{statusText}</span> : null}
            </div>

            {/* Raccourci Ctrl K + Thème */}
            <div
              className={`flex items-center gap-1 ${collapsed ? 'flex-col' : 'justify-between'}`}
            >
              <button
                type="button"
                onClick={onOpenCommandPalette}
                title={t('shell.openCommandPalette')}
                className={`inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)] ${
                  collapsed ? 'h-8 w-8 justify-center' : 'h-8 flex-1 justify-between px-2.5'
                }`}
              >
                <span className="inline-flex items-center gap-1.5">
                  <Command className="h-3.5 w-3.5" />
                  {!collapsed ? <span>{t('shell.commands')}</span> : null}
                </span>
                {!collapsed ? (
                  <kbd className="font-mono text-[10px] text-[var(--text-muted)]">Ctrl K</kbd>
                ) : null}
              </button>

              <button
                type="button"
                onClick={toggleTheme}
                title={isDark ? t('nav.themeLight') : t('nav.themeDark')}
                aria-label={isDark ? t('nav.themeLight') : t('nav.themeDark')}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
              >
                {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </motion.aside>

        {/* Conteneur principal : une seule vue affichée à la fois avec transition fluide */}
        <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--bg-app)]">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={{ opacity: 0, y: 7 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
              className="flex h-full min-h-0 w-full flex-col overflow-hidden"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
