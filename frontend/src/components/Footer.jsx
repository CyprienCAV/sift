import { ExternalLink } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';

export default function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="border-t border-slate-200/80 bg-white py-12 dark:border-slate-800/80 dark:bg-[#0B1120]">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="flex items-center gap-3.5">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white ring-1 ring-slate-200/90 shadow-2xs dark:bg-white/95 dark:ring-white/20">
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="Sift"
              className="h-full w-full translate-y-[17%] scale-[2.3] object-cover"
            />
          </span>
          <div>
            <p className="text-sm font-semibold tracking-tight text-[#0F172A] dark:text-white">
              Sift
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{t('footer.tagline')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-slate-600 dark:text-slate-400">
          <a href="#presentation" className="transition-colors hover:text-[#0F172A] dark:hover:text-white">
            {t('nav.presentation')}
          </a>
          <a href="#converter" className="transition-colors hover:text-[#0F172A] dark:hover:text-white">
            {t('nav.converter')}
          </a>
          <a href="#history" className="transition-colors hover:text-[#0F172A] dark:hover:text-white">
            {t('nav.history')}
          </a>
          <a href="#downloads" className="transition-colors hover:text-[#0F172A] dark:hover:text-white">
            {t('nav.downloads')}
          </a>
          <a href="#contact" className="transition-colors hover:text-[#0F172A] dark:hover:text-white">
            {t('nav.contact')}
          </a>
          <a
            href="https://github.com/CyprienCAV/sift/releases"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[#2563EB] transition-colors hover:text-[#1D4ED8] dark:text-blue-400 dark:hover:text-blue-300"
          >
            <span>{t('footer.releases')}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      <div className="mx-auto mt-8 max-w-6xl border-t border-slate-100 px-4 pt-6 sm:px-6 lg:px-8 dark:border-slate-800/70">
        <p className="text-xs text-slate-400 dark:text-slate-500">{t('footer.rights')}</p>
      </div>
    </footer>
  );
}
