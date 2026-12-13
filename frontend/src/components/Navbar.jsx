import { Menu, Moon, Sun, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';

const SECTIONS = [
  { id: 'presentation', key: 'nav.presentation' },
  { id: 'converter', key: 'nav.converter' },
  { id: 'history', key: 'nav.history' },
  { id: 'downloads', key: 'nav.downloads' },
  { id: 'contact', key: 'nav.contact' },
];

export default function Navbar({ apiOnline }) {
  const { isDark, toggleTheme } = useTheme();
  const { lang, setLang, t } = useLanguage();
  const [activeSection, setActiveSection] = useState('presentation');
  const [mobileOpen, setMobileOpen] = useState(false);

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

  const handleNavClick = (id) => {
    setActiveSection(id);
    setMobileOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md dark:border-slate-800/80 dark:bg-[#0B1120]/85">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Marque & Logo */}
        <a
          id="nav-brand-logo"
          href="#presentation"
          onClick={() => handleNavClick('presentation')}
          className="group flex items-center gap-2.5 focus:outline-none"
        >
          <span className="relative flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-slate-200/90 shadow-xs transition-transform duration-150 group-hover:scale-[1.03] dark:bg-white/95 dark:ring-white/20">
            <img
              src="/logo.png"
              alt="Sift logo"
              className="h-full w-full translate-y-[17%] scale-[2.3] object-cover"
            />
          </span>
          <span className="text-[17px] font-semibold tracking-tight text-[#0F172A] dark:text-white">
            Sift
          </span>
        </a>

        {/* Navigation principale (Desktop) */}
        <nav aria-label="Navigation principale" className="hidden items-center gap-1 md:flex">
          {SECTIONS.map(({ id, key }) => {
            const isActive = activeSection === id;
            return (
              <a
                key={id}
                id={`nav-link-${id}`}
                href={`#${id}`}
                onClick={() => handleNavClick(id)}
                className={`rounded-lg px-3.5 py-2 text-sm font-medium transition-colors duration-150 ${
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

        {/* Actions globales : statut API, Switch FR/EN, Switch Thème */}
        <div className="flex items-center gap-2">
          {/* Indicateur discret d'état du backend */}
          <div
            title={apiOnline ? t('nav.apiOnline') : t('nav.apiOffline')}
            className="hidden items-center gap-1.5 rounded-full border border-slate-200/90 bg-slate-50/80 px-2.5 py-1 text-xs font-medium text-slate-600 sm:flex dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-400"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                apiOnline ? 'bg-emerald-500' : 'bg-amber-500'
              }`}
            />
            <span className="hidden lg:inline">
              {apiOnline ? t('nav.apiOnline') : t('nav.apiOffline')}
            </span>
          </div>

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
          </nav>
        </div>
      )}
    </header>
  );
}
