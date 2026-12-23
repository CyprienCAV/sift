import { ExternalLink } from 'lucide-react';
import { IS_STANDALONE } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import SiftLogo from './SiftLogo.jsx';

export default function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="border-t border-[var(--border-subtle)] bg-[var(--bg-panel)] py-12">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-4 sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <div className="flex items-center gap-3">
          <SiftLogo size={30} interactive />
          <div>
            <p className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">Sift</p>
            <p className="text-xs text-[var(--text-muted)]">
              {IS_STANDALONE ? t('footer.taglineStandalone') : t('footer.tagline')}
            </p>
          </div>
        </div>

        <nav
          aria-label="Footer navigation"
          className="flex flex-wrap items-center gap-x-6 gap-y-2.5 text-xs font-medium text-[var(--text-secondary)]"
        >
          <a href="#converter" className="transition-colors hover:text-[var(--text-primary)]">
            {t('nav.converterShort')}
          </a>
          <a href="#automation" className="transition-colors hover:text-[var(--text-primary)]">
            {t('nav.automation')}
          </a>
          <a href="#history" className="transition-colors hover:text-[var(--text-primary)]">
            {t('nav.history')}
          </a>
          <a href="#downloads" className="transition-colors hover:text-[var(--text-primary)]">
            {t('nav.downloadsShort')}
          </a>
          <a
            href="https://github.com/CyprienCAV/sift/issues"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 transition-colors hover:text-[var(--text-primary)]"
          >
            <span>{t('footer.issues')}</span>
            <ExternalLink className="h-3 w-3 opacity-70" />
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
        </nav>
      </div>

      <div className="mx-auto mt-8 flex max-w-6xl flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] px-4 pt-6 sm:px-6 lg:px-8">
        <p id="footer-tech-note" className="text-xs text-[var(--text-muted)]">
          {IS_STANDALONE ? t('footer.rightsStandalone') : t('footer.rightsStandard')}
        </p>
        <a
          href="https://github.com/CyprienCAV/sift"
          target="_blank"
          rel="noopener noreferrer"
          className="font-mono text-[11px] text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
        >
          github.com/CyprienCAV/sift
        </a>
      </div>
    </footer>
  );
}
