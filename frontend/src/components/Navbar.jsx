import {
  Cpu,
  Loader2,
  Menu,
  Minimize2,
  Monitor,
  Moon,
  Power,
  ShieldCheck,
  Sun,
  Usb,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { IS_STANDALONE, api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { hideToTray, isTauriDesktop, quitApp } from '../utils/desktopBridge.js';

const SECTIONS = [
  { id: 'presentation', key: 'nav.presentation' },
  { id: 'converter', key: 'nav.converter' },
  { id: 'automation', key: 'nav.automation' },
  { id: 'history', key: 'nav.history' },
  { id: 'downloads', key: 'nav.downloads' },
  { id: 'contact', key: 'nav.contact' },
];

export default function Navbar({
  apiOnline,
  ffmpegInstalled = false,
  onOpenEngines,
  onPortableShutdown,
  onNotify,
}) {
  const { isDark, toggleTheme } = useTheme();
  const { lang, setLang, t } = useLanguage();
  const [activeSection, setActiveSection] = useState('presentation');
  const [mobileOpen, setMobileOpen] = useState(false);

  const tauriDesktop = isTauriDesktop();
  const [runtimeMode, setRuntimeMode] = useState(() =>
    IS_STANDALONE ? 'web-standalone' : tauriDesktop ? 'desktop' : 'standard',
  );
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [shuttingDown, setShuttingDown] = useState(false);

  const isPortable = runtimeMode === 'portable';
  const isDesktop = runtimeMode === 'desktop';
  const isStandalone = runtimeMode === 'web-standalone';

  useEffect(() => {
    let cancelled = false;
    api
      .getSystemInfo()
      .then((info) => {
        if (!cancelled) {
          if (
            info?.mode === 'portable' ||
            info?.mode === 'desktop' ||
            info?.mode === 'web-standalone'
          ) {
            setRuntimeMode(info.mode);
          } else {
            setRuntimeMode(
              IS_STANDALONE ? 'web-standalone' : isTauriDesktop() ? 'desktop' : 'standard',
            );
          }
        }
      })
      .catch(() => {
        if (!cancelled) {
          setRuntimeMode(
            IS_STANDALONE ? 'web-standalone' : isTauriDesktop() ? 'desktop' : 'standard',
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const updateActiveSection = () => {
      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 40;
      if (nearBottom) {
        setActiveSection('contact');
        return;
      }

      let current = SECTIONS[0].id;
      for (const { id } of SECTIONS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 140) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    updateActiveSection();
    window.addEventListener('scroll', updateActiveSection, { passive: true });
    return () => window.removeEventListener('scroll', updateActiveSection);
  }, []);

  useEffect(() => {
    if (!confirmOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !shuttingDown) {
        setConfirmOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [confirmOpen, shuttingDown]);

  const handleNavClick = (id) => {
    setActiveSection(id);
    setMobileOpen(false);
  };

  const handleHideToTray = async () => {
    try {
      await hideToTray();
    } catch {
      // Ignore hors Tauri
    }
  };

  const handleConfirmShutdown = async () => {
    setShuttingDown(true);
    try {
      if (isDesktop && tauriDesktop) {
        await quitApp();
        return;
      }
      await api.shutdownPortableServer();
      setConfirmOpen(false);
      onPortableShutdown?.();
    } catch (err) {
      setShuttingDown(false);
      onNotify?.({
        type: 'error',
        message: err?.message || t('portable.shutdownError'),
      });
    }
  };

  return (
    <>
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0B1120]/85">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
          {/* Marque, Logo & Badge discret Mode (USB Portable / Desktop ++ / Web Local) */}
          <div className="flex shrink-0 items-center gap-2.5">
            <a
              id="nav-brand-logo"
              href="#presentation"
              onClick={() => handleNavClick('presentation')}
              className="group flex shrink-0 items-center gap-2.5 focus:outline-none"
            >
              <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-slate-200/90 shadow-xs transition-transform duration-150 group-hover:scale-[1.03] dark:bg-white/95 dark:ring-white/20">
                <img
                  src={`${import.meta.env.BASE_URL}logo.png`}
                  alt="Sift logo"
                  className="h-full w-full translate-y-[17%] scale-[2.3] object-cover"
                />
              </span>
              <span className="text-[17px] font-semibold tracking-tight text-[#0F172A] dark:text-white">
                Sift
              </span>
            </a>

            {isPortable && (
              <span
                id="portable-mode-badge"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#2563EB]/25 bg-[#2563EB]/[0.07] px-2.5 py-0.5 text-[11px] font-semibold text-[#2563EB] dark:border-blue-400/30 dark:bg-blue-500/15 dark:text-blue-300"
              >
                <Usb className="h-3 w-3 shrink-0" />
                <span>{t('portable.badge')}</span>
              </span>
            )}

            {isDesktop && (
              <span
                id="desktop-mode-badge"
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-indigo-200/90 bg-indigo-50/80 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-300"
              >
                <Monitor className="h-3 w-3 shrink-0" />
                <span>{t('desktop.badge')}</span>
              </span>
            )}

            {isStandalone && (
              <span
                id="standalone-mode-badge"
                title={t('standalone.badgeTitle')}
                className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200/90 bg-emerald-50/80 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300"
              >
                <ShieldCheck className="h-3 w-3 shrink-0" />
                <span>{t('standalone.badge')}</span>
              </span>
            )}
          </div>

          {/* Navigation principale (Desktop) */}
          <nav aria-label="Navigation principale" className="hidden items-center gap-0.5 lg:gap-1 md:flex">
            {SECTIONS.map(({ id, key }) => {
              const isActive = activeSection === id;
              return (
                <a
                  key={id}
                  id={`nav-link-${id}`}
                  href={`#${id}`}
                  onClick={() => handleNavClick(id)}
                  className={`whitespace-nowrap rounded-lg px-2 py-2 text-[13px] font-medium transition-colors duration-150 lg:px-2.5 lg:text-sm ${
                    isActive
                      ? 'bg-slate-100 text-[#0F172A] dark:bg-slate-800/90 dark:text-white'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800/50 dark:hover:text-slate-100'
                  }`}
                >
                  {t(key)}
                </a>
              );
            })}
          </nav>

          {/* Actions globales : statut API, Moteurs, Quitter USB (si portable), Switch FR/EN, Switch Thème */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Indicateur discret d'état du backend */}
            <div
              title={apiOnline ? t('nav.apiOnline') : t('nav.apiOffline')}
              className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-slate-200/90 bg-slate-50/80 px-2.5 py-1.5 text-xs font-medium text-slate-600 sm:flex dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400"
            >
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  apiOnline ? 'bg-emerald-500' : 'bg-amber-500'
                }`}
              />
              <span className="hidden 2xl:inline">
                {apiOnline ? t('nav.apiOnline') : t('nav.apiOffline')}
              </span>
            </div>

            {/* Bouton discret Moteurs modulaires (/engines) */}
            <button
              id="nav-engines-btn"
              type="button"
              onClick={onOpenEngines}
              title={ffmpegInstalled ? t('nav.enginesReadyTitle') : t('nav.enginesOptionalTitle')}
              className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-200/90 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-[#0F172A] sm:inline-flex dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-700 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              <Cpu className="h-3.5 w-3.5 shrink-0 text-[#2563EB] dark:text-blue-400" />
              <span>{t('nav.engines')}</span>
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  ffmpegInstalled
                    ? 'bg-emerald-500'
                    : 'bg-slate-300 dark:bg-slate-600'
                }`}
              />
            </button>

            {/* Bouton d'arrêt sécurisé (affiché uniquement en mode portable USB) */}
            {isPortable && (
              <button
                id="portable-shutdown-btn"
                type="button"
                onClick={() => setConfirmOpen(true)}
                className="hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-200/90 bg-red-50/70 px-2.5 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:border-red-300 hover:bg-red-100/80 sm:inline-flex dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
              >
                <Power className="h-3.5 w-3.5 shrink-0" />
                <span>{t('portable.quitButton')}</span>
              </button>
            )}

            {/* Actions discrètes Desktop ++ : réduire dans le tray & quitter complètement */}
            {isDesktop && (
              <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                {tauriDesktop && (
                  <button
                    id="desktop-minimize-tray-btn"
                    type="button"
                    onClick={handleHideToTray}
                    title={t('desktop.minimizeToTray')}
                    aria-label={t('desktop.minimizeToTray')}
                    className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-[#0F172A] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <Minimize2 className="h-4 w-4" />
                  </button>
                )}
                <button
                  id="desktop-quit-btn"
                  type="button"
                  onClick={() => setConfirmOpen(true)}
                  title={t('desktop.quitApp')}
                  aria-label={t('desktop.quitApp')}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-red-200/90 bg-red-50/70 text-red-700 transition-colors hover:border-red-300 hover:bg-red-100/80 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
                >
                  <Power className="h-4 w-4" />
                </button>
              </div>
            )}

            {/* Switch Langue FR / EN */}
            <div
              role="group"
              aria-label={t('nav.switchLang')}
              className="flex items-center rounded-lg border border-slate-200/90 bg-slate-50/80 p-0.5 dark:border-slate-800 dark:bg-slate-900"
            >
              <button
                id="lang-switch-fr"
                type="button"
                onClick={() => setLang('fr')}
                className={`rounded-md px-2 py-1 text-xs font-semibold transition-all duration-150 ${
                  lang === 'fr'
                    ? 'bg-white text-[#0F172A] shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                FR
              </button>
              <button
                id="lang-switch-en"
                type="button"
                onClick={() => setLang('en')}
                className={`rounded-md px-2 py-1 text-xs font-semibold transition-all duration-150 ${
                  lang === 'en'
                    ? 'bg-white text-[#0F172A] shadow-xs dark:bg-slate-800 dark:text-white'
                    : 'text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                EN
              </button>
            </div>

            {/* Switch Thème Clair / Sombre */}
            <button
              id="theme-toggle-btn"
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? t('nav.themeLight') : t('nav.themeDark')}
              title={isDark ? t('nav.themeLight') : t('nav.themeDark')}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-600 transition-colors duration-150 hover:bg-slate-50 hover:text-[#0F172A] dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800 dark:hover:text-white"
            >
              {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            {/* Bouton Menu Mobile */}
            <button
              id="mobile-menu-toggle"
              type="button"
              onClick={() => setMobileOpen((prev) => !prev)}
              aria-label={mobileOpen ? t('nav.closeMenu') : t('nav.openMenu')}
              aria-expanded={mobileOpen}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200/90 bg-white text-slate-700 transition-colors hover:bg-slate-50 md:hidden dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {/* Menu déroulant Mobile */}
        {mobileOpen && (
          <div className="border-t border-slate-200/80 bg-white px-4 py-3 md:hidden dark:border-slate-800 dark:bg-[#0B1120]">
            <nav className="flex flex-col gap-1">
              {SECTIONS.map(({ id, key }) => {
                const isActive = activeSection === id;
                return (
                  <a
                    key={id}
                    href={`#${id}`}
                    onClick={() => handleNavClick(id)}
                    className={`rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-slate-100 text-[#0F172A] dark:bg-slate-800 dark:text-white'
                        : 'text-slate-600 hover:bg-slate-50 dark:text-slate-400 dark:hover:bg-slate-800/50'
                    }`}
                  >
                    {t(key)}
                  </a>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  onOpenEngines?.();
                }}
                className="mt-1 inline-flex items-center justify-between rounded-lg border border-slate-200/90 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
              >
                <span className="inline-flex items-center gap-2">
                  <Cpu className="h-4 w-4 text-[#2563EB] dark:text-blue-400" />
                  <span>{t('nav.engines')}</span>
                </span>
                <span
                  className={`h-2 w-2 rounded-full ${
                    ffmpegInstalled ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-600'
                  }`}
                />
              </button>

              {isPortable && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    setConfirmOpen(true);
                  }}
                  className="mt-2 inline-flex items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                >
                  <Power className="h-4 w-4" />
                  <span>{t('portable.quitButton')}</span>
                </button>
              )}

              {isDesktop && (
                <div className="mt-2 flex gap-2">
                  {tauriDesktop && (
                    <button
                      type="button"
                      onClick={() => {
                        setMobileOpen(false);
                        handleHideToTray();
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    >
                      <Minimize2 className="h-4 w-4" />
                      <span>Tray</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setMobileOpen(false);
                      setConfirmOpen(true);
                    }}
                    className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm font-semibold text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
                  >
                    <Power className="h-4 w-4" />
                    <span>{t('desktop.quitApp')}</span>
                  </button>
                </div>
              )}
            </nav>
          </div>
        )}
      </header>

      {/* Modale de confirmation avant arrêt sécurisé (USB Portable ou Desktop ++) */}
      {confirmOpen && (
        <div
          id="portable-confirm-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="portable-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4 backdrop-blur-xs dark:bg-black/70"
          onClick={(e) => {
            if (e.target === e.currentTarget && !shuttingDown) {
              setConfirmOpen(false);
            }
          }}
        >
          <div className="w-full max-w-md animate-sift-in rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-red-50 text-red-600 dark:bg-red-500/15 dark:text-red-400">
                <Power className="h-5 w-5" />
              </div>
              <div>
                <h3
                  id="portable-confirm-title"
                  className="text-base font-semibold tracking-tight text-[#0F172A] dark:text-white"
                >
                  {isDesktop ? t('desktop.confirmTitle') : t('portable.confirmTitle')}
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {isDesktop ? t('desktop.confirmMessage') : t('portable.confirmMessage')}
                </p>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                disabled={shuttingDown}
                onClick={() => setConfirmOpen(false)}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
              >
                {t('portable.cancel')}
              </button>
              <button
                id="portable-confirm-shutdown-btn"
                type="button"
                disabled={shuttingDown}
                onClick={handleConfirmShutdown}
                className="inline-flex items-center gap-2 rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-red-700 disabled:opacity-60"
              >
                {shuttingDown ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t('portable.stopping')}</span>
                  </>
                ) : (
                  <>
                    <Power className="h-4 w-4" />
                    <span>
                      {isDesktop ? t('desktop.confirmAction') : t('portable.confirmAction')}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
