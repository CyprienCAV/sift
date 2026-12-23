import { ExternalLink } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';
import SiftLogo from './SiftLogo.jsx';

export default function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] py-12">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="flex items-center gap-3">
          <SiftLogo size={32} />
          <div>
            <p className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">Sift</p>
            <p className="text-xs text-[var(--text-muted)]">{t('footer.tagline')}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-xs font-medium text-[var(--text-secondary)]">
          <a href="#presentation" className="transition-colors hover:text-[var(--text-primary)]">
            {t('nav.presentation')}
          </a>
          <a href="#converter" className="transition-colors hover:text-[var(--text-primary)]">
            {t('nav.converter')}
          </a>
          <a href="#history" className="transition-colors hover:text-[var(--text-primary)]">
            {t('nav.history')}
          </a>
          <a href="#downloads" className="transition-colors hover:text-[var(--text-primary)]">
            {t('nav.downloads')}
          </a>
          <a href="#contact" className="transition-colors hover:text-[var(--text-primary)]">
            {t('nav.contact')}
          </a>
          <a
            href="https://github.com/CyprienCAV/sift/releases"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold transition-opacity hover:opacity-80"
            style={{ color: 'var(--accent)' }}
          >
            <span>{t('footer.releases')}</span>
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>

      <div className="mx-auto mt-8 max-w-6xl border-t border-[var(--border-subtle)] px-4 pt-6 sm:px-6 lg:px-8">
        <p className="text-xs text-[var(--text-muted)]">{t('footer.rights')}</p>
      </div>
    </footer>
  );
}
