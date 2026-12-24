import {
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  HardDrive,
  History,
  Loader2,
  Moon,
  Power,
  Search,
  ShieldCheck,
  Sun,
  Usb,
  Workflow,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import SiftLogo from './SiftLogo.jsx';

export const LOW_DISK_THRESHOLD_BYTES = 500 * 1024 * 1024; // 500 Mo

export function formatDiskBytes(bytes, lang = 'fr') {
  const num = Number(bytes);
  if (!Number.isFinite(num) || num < 0) return null;
  const unitB = lang === 'en' ? 'B' : 'o';
  const unitKB = lang === 'en' ? 'KB' : 'Ko';
  const unitMB = lang === 'en' ? 'MB' : 'Mo';
  const unitGB = lang === 'en' ? 'GB' : 'Go';
  const unitTB = lang === 'en' ? 'TB' : 'To';
  if (num < 1024) return `${Math.round(num)} ${unitB}`;
  if (num < 1024 ** 2) return `${(num / 1024).toFixed(0)} ${unitKB}`;
  if (num < 1024 ** 3) return `${(num / 1024 ** 2).toFixed(0)} ${unitMB}`;
  if (num < 1024 ** 4) {
    const gb = num / 1024 ** 3;
    return `${gb >= 10 ? gb.toFixed(0) : gb.toFixed(1)} ${unitGB}`;
  }
  return `${(num / 1024 ** 4).toFixed(1)} ${unitTB}`;
}

/**
 * Écran de fin de session sécurisé affiché après arrêt réussi via /api/system/shutdown.
 * Évite tout onglet bloqué en erreur réseau et confirme que la clé peut être éjectée.
 */
export function PortableShutdownScreen() {
  const { t } = useLanguage();
  const { reducedMotion } = usePreferences();

  const checklist = [
    t('portable.stoppedDbSaved'),
    t('portable.stoppedTempPurged'),
    t('portable.stoppedSafeEject'),
  ];

  return (
    <div
      id="portable-safe-eject-screen"
      className="relative flex min-h-screen w-full flex-col items-center justify-center overflow-hidden bg-[var(--bg-app)] px-4 py-12 text-[var(--text-primary)]"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(50% 42% at 50% 24%, rgba(16, 185, 129, 0.14), transparent 72%), radial-gradient(40% 34% at 50% 78%, var(--accent-soft), transparent 75%)',
        }}
      />
      <div aria-hidden="true" className="sift-noise-overlay pointer-events-none absolute inset-0" />

      <motion.div
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.94, y: 14 }}
        animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 360, damping: 28 }}
        className="sift-elevated relative z-10 w-full max-w-lg rounded-3xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-8 text-center sm:p-9"
      >
        <motion.div
          initial={reducedMotion ? false : { scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.08, type: 'spring', stiffness: 420, damping: 22 }}
          className="relative mx-auto mb-5 flex h-16 w-16 items-center justify-center"
        >
          {!reducedMotion && (
            <motion.span
              aria-hidden="true"
              initial={{ scale: 0.85, opacity: 0.6 }}
              animate={{ scale: 1.45, opacity: 0 }}
              transition={{ duration: 1.8, repeat: Infinity, ease: 'easeOut' }}
              className="absolute inset-0 rounded-full border border-emerald-500/40"
            />
          )}
          <SiftLogo size={54} />
        </motion.div>

        <div className="mx-auto mb-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-semibold text-emerald-600 dark:text-emerald-300">
          <ShieldCheck className="h-3.5 w-3.5" />
          <Usb className="h-3.5 w-3.5" />
          <span>{t('portable.badge')}</span>
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
          {t('portable.stoppedTitle')}
        </h1>
        <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
          {t('portable.stoppedSubtitle')}
        </p>

        <ul className="mt-6 space-y-2.5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4 text-left text-xs font-medium text-[var(--text-secondary)]">
          {checklist.map((item, idx) => (
            <motion.li
              key={item}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -8 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, x: 0 }}
              transition={{ delay: 0.16 + idx * 0.08, duration: 0.28 }}
              className="flex items-center gap-2.5"
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
              <span>{item}</span>
            </motion.li>
          ))}
        </ul>

        <p className="mt-6 text-xs text-[var(--text-muted)]">{t('portable.stoppedCloseTab')}</p>
      </motion.div>
    </div>
  );
}

/**
 * Coquille dédiée « outil de poche » pour Sift Portable (Clé USB).
 * Zéro sidebar, zéro TitleBar Windows : navigation centrale en pilules animées (layoutId),
 * indicateur d'espace libre sur la clé et arrêt sécurisé pour éjection USB.
 */
export default function PortableShell({
  activeView,
  onSelectView,
  onOpenUsbSettings,
  systemInfo,
  apiOnline,
  activeWatchCount = 0,
  converting = false,
  shuttingDown = false,
  ejectConfirmOpen = false,
  onOpenCommandPalette,
  onRequestEject,
  onConfirmEject,
  onCancelEject,
  children,
}) {
  const { lang, t } = useLanguage();
  const { isDark, toggleTheme, reducedMotion } = usePreferences();

  const freeDiskBytes =
    typeof systemInfo?.freeDiskBytes === 'number' && Number.isFinite(systemInfo.freeDiskBytes)
      ? systemInfo.freeDiskBytes
      : null;
  const freeLabel = freeDiskBytes !== null ? formatDiskBytes(freeDiskBytes, lang) : null;
  const isLowDisk = freeDiskBytes !== null && freeDiskBytes < LOW_DISK_THRESHOLD_BYTES;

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
    { id: 'settings', label: t('portable.navUsb'), icon: Usb, shortcut: 'Ctrl+4' },
  ];

  const handleNavClick = (id) => {
    if (id === 'settings') {
      onOpenUsbSettings?.();
    } else {
      onSelectView?.(id);
    }
  };

  return (
    <div
      id="sift-portable-shell"
      className="relative flex h-screen w-screen flex-col overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]"
    >
      {/* Barre supérieure compacte pleine largeur (sans sidebar, sans faux boutons fenêtre) */}
      <header className="sift-inset-highlight relative z-20 flex h-[54px] shrink-0 select-none items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--bg-panel)]/95 px-3.5 backdrop-blur-md sm:px-4">
        {/* Gauche : Logo transparent + Sift + Badge Portable USB */}
        <div className="flex shrink-0 items-center gap-2">
          <SiftLogo size={24} interactive converting={converting} />
          <span className="text-[14px] font-bold tracking-tight text-[var(--text-primary)]">
            Sift
          </span>
          <span
            id="portable-header-badge"
            className="inline-flex items-center gap-1 rounded-full border border-[var(--accent-ring)] px-2 py-0.5 text-[10px] font-semibold tracking-wide"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Usb className="h-3 w-3 shrink-0" />
            <span>{t('portable.badge')}</span>
          </span>
          {!apiOnline && (
            <span
              className="h-2 w-2 rounded-full bg-amber-500"
              title={t('shell.statusOffline')}
              aria-label={t('shell.statusOffline')}
            />
          )}
        </div>

        {/* Centre : Navigation en pilules animées (layoutId) */}
        <nav
          id="portable-pill-nav"
          aria-label="Portable navigation"
          className="sift-inset-highlight flex min-w-0 items-center gap-0.5 overflow-x-auto rounded-full border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeView === item.id;
            return (
              <button
                key={item.id}
                id={`portable-nav-${item.id}`}
                type="button"
                onClick={() => handleNavClick(item.id)}
                title={`${item.label} (${item.shortcut})`}
                className={`relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="portable-nav-pill"
                    transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                    className="sift-inset-highlight pointer-events-none absolute inset-0 rounded-full border border-[var(--accent-ring)] shadow-xs"
                    style={{ backgroundColor: 'var(--accent-soft)' }}
                  />
                )}
                <Icon
                  className="relative z-10 h-3.5 w-3.5 shrink-0"
                  style={isActive ? { color: 'var(--accent)' } : undefined}
                />
                <span className="relative z-10">{item.label}</span>
                {item.badge ? (
                  <span
                    className="relative z-10 rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold leading-4"
                    style={{ backgroundColor: 'var(--accent)', color: '#FFFFFF' }}
                  >
                    {item.badge}
                  </span>
                ) : null}
              </button>
            );
          })}
        </nav>

        {/* Droite : Espace libre clé + Ctrl+K + Toggle thème + Éjecter USB */}
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            id="portable-disk-pill"
            type="button"
            onClick={onOpenUsbSettings}
            title={t('portable.freeSpaceTitle')}
            className={`hidden h-8 items-center gap-1.5 rounded-full border px-2.5 font-mono text-[11px] font-semibold tabular-nums transition-colors lg:inline-flex ${
              isLowDisk
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-300'
                : 'border-[var(--border-subtle)] bg-[var(--bg-app)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <HardDrive
              className="h-3.5 w-3.5 shrink-0"
              style={isLowDisk ? undefined : { color: 'var(--accent)' }}
            />
            <span>
              {freeLabel
                ? t('portable.freeSpaceShort', { free: freeLabel })
                : t('portable.freeSpaceUnknown')}
            </span>
          </button>

          <button
            id="portable-command-trigger"
            type="button"
            onClick={onOpenCommandPalette}
            title={t('shell.openCommandPalette')}
            aria-label={t('shell.openCommandPalette')}
            className="sift-inset-highlight inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
          >
            <Search className="h-3.5 w-3.5 shrink-0 opacity-80" />
            <kbd className="hidden font-mono text-[10px] sm:inline">Ctrl K</kbd>
          </button>

          <button
            id="portable-theme-toggle"
            type="button"
            onClick={toggleTheme}
            title={isDark ? t('nav.themeLight') : t('nav.themeDark')}
            aria-label={isDark ? t('nav.themeLight') : t('nav.themeDark')}
            className="sift-btn-secondary inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {isDark ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          </button>

          <button
            id="portable-eject-btn"
            type="button"
            onClick={onRequestEject}
            disabled={shuttingDown}
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border border-red-500/25 bg-red-500/10 px-3 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500/15 disabled:opacity-60 dark:text-red-400"
          >
            {shuttingDown ? (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
            ) : (
              <Power className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">{t('portable.ejectButton')}</span>
          </button>
        </div>
      </header>

      {/* Surface principale pleine largeur sans sidebar */}
      <main className="relative flex min-h-0 flex-1 flex-col overflow-hidden bg-[var(--bg-app)]">
        <div aria-hidden="true" className="sift-ambient-glow absolute inset-0 z-0" />
        <div aria-hidden="true" className="sift-noise-overlay absolute inset-0 z-0" />

        <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-hidden">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeView}
              initial={
                reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, filter: 'blur(2px)' }
              }
              animate={
                reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, filter: 'blur(0px)' }
              }
              exit={
                reducedMotion ? { opacity: 0 } : { opacity: 0, y: -5, filter: 'blur(2px)' }
              }
              transition={{ duration: reducedMotion ? 0.1 : 0.18, ease: [0.16, 1, 0.3, 1] }}
              className="flex h-full min-h-0 w-full flex-col overflow-hidden"
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </div>
      </main>

      {/* Modale de confirmation avant éjection si une conversion ou surveillance est active */}
      <AnimatePresence>
        {ejectConfirmOpen && (
          <motion.div
            id="portable-eject-confirm-modal"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="portable-eject-confirm-title"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.14 }}
            onClick={(e) => {
              if (e.target === e.currentTarget && !shuttingDown) onCancelEject?.();
            }}
            className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 px-4 backdrop-blur-sm"
          >
            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 8 }}
              animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96, y: 6 }}
              transition={{ type: 'spring', stiffness: 460, damping: 32 }}
              className="sift-elevated w-full max-w-md rounded-2xl border border-[var(--border-hover)] bg-[var(--bg-card)] p-6"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-300">
                  <AlertTriangle className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3
                    id="portable-eject-confirm-title"
                    className="text-sm font-bold text-[var(--text-primary)]"
                  >
                    {t('portable.confirmTitle')}
                  </h3>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {t('portable.confirmMessage')}
                  </p>
                </div>
              </div>

              {(converting || activeWatchCount > 0) && (
                <ul className="mt-4 space-y-1.5 rounded-xl border border-amber-500/25 bg-amber-500/10 p-3 text-xs font-medium text-amber-700 dark:text-amber-200">
                  {converting && <li>• {t('portable.confirmConvertingWarning')}</li>}
                  {activeWatchCount > 0 && (
                    <li>
                      •{' '}
                      {t('portable.confirmWatchWarning', {
                        count: activeWatchCount,
                      })}
                    </li>
                  )}
                </ul>
              )}

              <div className="mt-5 flex items-center justify-end gap-2">
                <button
                  id="portable-eject-cancel-btn"
                  type="button"
                  disabled={shuttingDown}
                  onClick={onCancelEject}
                  className="sift-btn-secondary rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
                >
                  {t('portable.cancel')}
                </button>
                <button
                  id="portable-eject-confirm-btn"
                  type="button"
                  disabled={shuttingDown}
                  onClick={onConfirmEject}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
                >
                  {shuttingDown ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Power className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {shuttingDown ? t('portable.stopping') : t('portable.confirmAction')}
                  </span>
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
