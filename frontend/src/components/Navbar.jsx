import { Check, Cpu, Menu, Moon, ShieldCheck, Sun, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { IS_STANDALONE } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { ACCENT_LIST, ACCENT_PRESETS } from '../context/preferencesConfig.js';
import SiftLogo from './SiftLogo.jsx';

const WEB_SECTIONS = [
  { id: 'converter', key: 'nav.converterShort' },
  { id: 'automation', key: 'nav.automation' },
  { id: 'history', key: 'nav.history' },
  { id: 'downloads', key: 'nav.downloadsShort' },
];

function GitHubIcon({ className = 'h-4 w-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.58.11.79-.25.79-.56 0-.28-.01-1.02-.02-2-3.2.7-3.88-1.54-3.88-1.54-.52-1.33-1.28-1.69-1.28-1.69-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.76 2.7 1.25 3.36.96.1-.75.4-1.25.73-1.54-2.55-.29-5.24-1.28-5.24-5.69 0-1.26.45-2.29 1.19-3.09-.12-.29-.52-1.46.11-3.05 0 0 .97-.31 3.18 1.18a11.08 11.08 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.59.23 2.76.11 3.05.74.8 1.19 1.83 1.19 3.09 0 4.42-2.69 5.39-5.26 5.68.42.36.79 1.07.79 2.16 0 1.56-.01 2.82-.01 3.2 0 .31.21.68.8.56A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
    </svg>
  );
}

export default function Navbar({
  ffmpegInstalled = false,
  onOpenEngines,
}) {
  const { preferences, isDark, toggleTheme, setAccent } = usePreferences();
  const { lang, setLang, t } = useLanguage();
  const [activeSection, setActiveSection] = useState('');
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [accentMenuOpen, setAccentMenuOpen] = useState(false);
  const accentMenuRef = useRef(null);

  const activeAccentSwatch =
    ACCENT_PRESETS[preferences.accent]?.swatch || ACCENT_PRESETS.blue.swatch;

  useEffect(() => {
    const updateScrollState = () => {
      setScrolled(window.scrollY > 12);

      const nearBottom =
        window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 60;
      if (nearBottom) {
        setActiveSection('downloads');
        return;
      }

      let current = '';
      for (const { id } of WEB_SECTIONS) {
        const el = document.getElementById(id);
        if (el && el.getBoundingClientRect().top <= 160) {
          current = id;
        }
      }
      setActiveSection(current);
    };

    updateScrollState();
    window.addEventListener('scroll', updateScrollState, { passive: true });
    return () => window.removeEventListener('scroll', updateScrollState);
  }, []);

  useEffect(() => {
    if (!accentMenuOpen) return undefined;
    const handleOutside = (e) => {
      if (accentMenuRef.current && !accentMenuRef.current.contains(e.target)) {
        setAccentMenuOpen(false);
      }
    };
    const handleKey = (e) => {
      if (e.key === 'Escape') setAccentMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [accentMenuOpen]);

  const handleNavClick = (id) => {
    setActiveSection(id);
    setMobileOpen(false);
  };

  return (
    <header
      id="web-navbar"
      className={`sticky top-0 z-40 transition-all duration-200 ${
        scrolled
          ? 'sift-inset-highlight border-b border-[var(--border-subtle)] bg-[var(--bg-panel)]/82 shadow-[0_8px_30px_-20px_rgba(0,0,0,0.45)] backdrop-blur-xl'
          : 'border-b border-transparent bg-[var(--bg-app)]/75 backdrop-blur-md'
      }`}
    >
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Gauche : Logo transparent + Sift + badge discret Web Local */}
        <div className="flex shrink-0 items-center gap-2.5">
          <a
            id="nav-brand-logo"
            href="#presentation"
            onClick={() => handleNavClick('')}
            className="group flex shrink-0 items-center gap-2.5 focus:outline-none"
          >
            <SiftLogo size={28} interactive />
            <span className="text-[17px] font-semibold tracking-tight text-[var(--text-primary)]">
              Sift
            </span>
          </a>

          {IS_STANDALONE && (
            <span
              id="standalone-mode-badge"
              title={t('standalone.badgeTitle')}
              className="sift-inset-highlight inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
            >
              <ShieldCheck className="h-3 w-3 shrink-0" />
              <span>{t('standalone.badge')}</span>
            </span>
          )}
        </div>

        {/* Centre : 4 liens max avec pastille active coulissante */}
        <nav
          aria-label="Navigation principale"
          className="hidden items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)]/70 p-1 lg:flex"
        >
          {WEB_SECTIONS.map(({ id, key }) => {
            const isActive = activeSection === id;
            return (
              <a
                key={id}
                id={`nav-link-${id}`}
                href={`#${id}`}
                onClick={() => handleNavClick(id)}
                className={`relative whitespace-nowrap rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-colors duration-150 ${
                  isActive
                    ? 'text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isActive && (
                  <motion.span
                    layoutId="web-nav-pill"
                    transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                    className="sift-inset-highlight absolute inset-0 rounded-lg bg-[var(--bg-card)] shadow-xs"
                  />
                )}
                <span className="relative z-10">{t(key)}</span>
              </a>
            );
          })}
        </nav>

        {/* Droite : Moteurs (standard uniquement), Accent rapide, FR/EN, Thème, GitHub, Mobile */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {!IS_STANDALONE && (
            <button
              id="nav-engines-btn"
              type="button"
              onClick={onOpenEngines}
              title={ffmpegInstalled ? t('nav.enginesReadyTitle') : t('nav.enginesOptionalTitle')}
              className="sift-btn-secondary hidden shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs font-medium sm:inline-flex"
            >
              <Cpu className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>{t('nav.engines')}</span>
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                  ffmpegInstalled ? 'bg-emerald-500' : 'bg-slate-400/70'
                }`}
              />
            </button>
          )}

          {/* Sélecteur rapide des 5 couleurs d'accentuation */}
          <div ref={accentMenuRef} className="relative">
            <button
              id="nav-accent-btn"
              type="button"
              onClick={() => setAccentMenuOpen((prev) => !prev)}
              aria-label={t('nav.accentColor')}
              aria-expanded={accentMenuOpen}
              title={t('nav.accentColor')}
              className="sift-btn-secondary flex h-9 w-9 items-center justify-center rounded-lg"
            >
              <span
                className="h-3.5 w-3.5 rounded-full ring-2 ring-white/40 transition-transform"
                style={{
                  backgroundColor: activeAccentSwatch,
                  boxShadow: '0 0 10px var(--accent-ring)',
                }}
              />
            </button>

            <AnimatePresence>
              {accentMenuOpen && (
                <motion.div
                  id="nav-accent-popover"
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ duration: 0.14 }}
                  className="sift-elevated absolute right-0 mt-2 w-44 rounded-xl border border-[var(--border-hover)] bg-[var(--bg-card)] p-2 shadow-xl"
                >
                  <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    {t('nav.accentColor')}
                  </p>
                  <div className="mt-1 space-y-0.5">
                    {ACCENT_LIST.map((preset) => {
                      const active = preferences.accent === preset.id;
                      return (
                        <button
                          key={preset.id}
                          id={`nav-accent-option-${preset.id}`}
                          type="button"
                          onClick={() => {
                            setAccent(preset.id);
                            setAccentMenuOpen(false);
                          }}
                          className={`flex w-full items-center justify-between rounded-lg px-2 py-1.5 text-xs font-medium transition-colors ${
                            active
                              ? 'text-[var(--text-primary)]'
                              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                          }`}
                          style={active ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                        >
                          <span className="flex items-center gap-2">
                            <span
                              className="h-3 w-3 rounded-full"
                              style={{ backgroundColor: preset.swatch }}
                            />
                            <span>{t(`settings.accents.${preset.id}`)}</span>
                          </span>
                          {active && (
                            <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Switch Langue FR / EN */}
          <div
            role="group"
            aria-label={t('nav.switchLang')}
            className="sift-inset-highlight flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-0.5"
          >
            <button
              id="lang-switch-fr"
              type="button"
              onClick={() => setLang('fr')}
              className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-all duration-150 ${
                lang === 'fr'
                  ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              FR
            </button>
            <button
              id="lang-switch-en"
              type="button"
              onClick={() => setLang('en')}
              className={`rounded-md px-2 py-1 font-mono text-[11px] font-semibold transition-all duration-150 ${
                lang === 'en'
                  ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xs'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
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
            className="sift-btn-secondary flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {/* Lien icône GitHub */}
          <a
            id="nav-github-link"
            href="https://github.com/CyprienCAV/sift"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="GitHub"
            title="GitHub — CyprienCAV/sift"
            className="sift-btn-secondary hidden h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] sm:flex"
          >
            <GitHubIcon className="h-4 w-4" />
          </a>

          {/* Bouton Menu Mobile sous lg */}
          <button
            id="mobile-menu-toggle"
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? t('nav.closeMenu') : t('nav.openMenu')}
            aria-expanded={mobileOpen}
            className="sift-btn-secondary flex h-9 w-9 items-center justify-center rounded-lg text-[var(--text-secondary)] lg:hidden"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Menu mobile animé */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            id="mobile-nav-drawer"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden border-t border-[var(--border-subtle)] bg-[var(--bg-panel)]/95 backdrop-blur-xl lg:hidden"
          >
            <nav className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-3.5 sm:px-6">
              {WEB_SECTIONS.map(({ id, key }) => {
                const isActive = activeSection === id;
                return (
                  <a
                    key={id}
                    href={`#${id}`}
                    onClick={() => handleNavClick(id)}
                    className={`rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                      isActive
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                    style={isActive ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                  >
                    {t(key)}
                  </a>
                );
              })}

              {!IS_STANDALONE && (
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onOpenEngines?.();
                  }}
                  className="sift-btn-secondary mt-1 inline-flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium"
                >
                  <span className="inline-flex items-center gap-2">
                    <Cpu className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                    <span>{t('nav.engines')}</span>
                  </span>
                  <span
                    className={`h-2 w-2 rounded-full ${
                      ffmpegInstalled ? 'bg-emerald-500' : 'bg-slate-400/70'
                    }`}
                  />
                </button>
              )}

              <div className="mt-2 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
                <div className="flex items-center gap-1.5">
                  {ACCENT_LIST.map((preset) => {
                    const active = preferences.accent === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => setAccent(preset.id)}
                        aria-label={t(`settings.accents.${preset.id}`)}
                        className={`flex h-7 w-7 items-center justify-center rounded-full border transition-transform ${
                          active ? 'scale-110 border-[var(--text-primary)]' : 'border-transparent'
                        }`}
                      >
                        <span
                          className="h-4 w-4 rounded-full"
                          style={{ backgroundColor: preset.swatch }}
                        />
                      </button>
                    );
                  })}
                </div>

                <a
                  href="https://github.com/CyprienCAV/sift"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sift-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  <GitHubIcon className="h-3.5 w-3.5" />
                  <span>GitHub</span>
                </a>
              </div>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
