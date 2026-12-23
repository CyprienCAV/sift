import { ArrowRight, Check, Download, ExternalLink, Globe, Monitor, Usb } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';

const EDITION_ICONS = {
  web: Globe,
  portable: Usb,
  desktop: Monitor,
};

const BADGE_STYLES = {
  active:
    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
  available:
    'border-blue-200 bg-blue-50 text-[#2563EB] dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300',
  version:
    'border-blue-200 bg-blue-50 text-[#2563EB] dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-blue-300',
  roadmap:
    'border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
};

export default function DownloadsSection() {
  const { t, dict } = useLanguage();
  const editions = dict.downloads.editions;

  return (
    <section
      id="downloads"
      className="border-b border-slate-200/70 bg-white py-20 sm:py-24 dark:border-slate-800/70 dark:bg-[#0B1120]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2563EB] dark:text-blue-400">
            {t('downloads.sectionTag')}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-[#0F172A] sm:text-3xl dark:text-white">
            {t('downloads.title')}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
            {t('downloads.subtitle')}
          </p>
        </div>

        <div className="mt-10 grid gap-6 lg:grid-cols-3">
          {editions.map((edition) => {
            const Icon = EDITION_ICONS[edition.id] || Globe;
            const isHighlighted = edition.id === 'desktop';
            const isAvailableAction =
              edition.badgeTone === 'active' || edition.badgeTone === 'available';

            return (
              <article
                key={edition.id}
                id={`edition-card-${edition.id}`}
                className={`flex flex-col justify-between rounded-2xl border p-6 transition-all duration-200 hover:-translate-y-0.5 ${
                  isHighlighted
                    ? 'border-[#2563EB]/40 bg-white shadow-[0_12px_36px_rgba(37,99,235,0.12)] dark:border-blue-500/45 dark:bg-slate-900/95 dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)]'
                    : isAvailableAction
                      ? 'border-slate-200/95 bg-white shadow-[0_6px_22px_rgba(15,23,42,0.04)] hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/80 dark:hover:border-slate-700'
                      : 'border-slate-200/90 bg-slate-50/50 hover:border-slate-300 hover:bg-white hover:shadow-[0_10px_28px_rgba(15,23,42,0.06)] dark:border-slate-800 dark:bg-slate-900/55 dark:hover:border-slate-700 dark:hover:bg-slate-900'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div
                      className={`flex h-11 w-11 items-center justify-center rounded-xl ${
                        isAvailableAction
                          ? 'bg-[#2563EB] text-white shadow-xs'
                          : 'bg-white text-[#0F172A] ring-1 ring-slate-200/90 dark:bg-slate-800 dark:text-slate-100 dark:ring-slate-700'
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <span
                      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        BADGE_STYLES[edition.badgeTone] || BADGE_STYLES.roadmap
                      }`}
                    >
                      {edition.badge}
                    </span>
                  </div>

                  <h3 className="mt-5 text-lg font-semibold tracking-tight text-[#0F172A] dark:text-white">
                    {edition.name}
                  </h3>
                  <p className="mt-1 text-xs font-medium text-[#2563EB] dark:text-blue-400">
                    {edition.tagline}
                  </p>
                  <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                    {edition.description}
                  </p>

                  <ul className="mt-5 space-y-2.5 border-t border-slate-200/70 pt-5 dark:border-slate-800">
                    {edition.features.map((feat) => (
                      <li
                        key={feat}
                        className="flex items-start gap-2.5 text-sm text-slate-700 dark:text-slate-300"
                      >
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-blue-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-7 space-y-2.5">
                  <a
                    id={`edition-cta-${edition.id}`}
                    href={edition.href}
                    target={edition.external ? '_blank' : undefined}
                    rel={edition.external ? 'noopener noreferrer' : undefined}
                    className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-colors ${
                      isHighlighted
                        ? 'bg-[#2563EB] text-white shadow-xs hover:bg-[#1D4ED8]'
                        : isAvailableAction
                          ? 'bg-[#0F172A] text-white shadow-xs hover:bg-slate-800 dark:bg-slate-100 dark:text-[#0F172A] dark:hover:bg-white'
                          : 'border border-slate-200 bg-white text-[#0F172A] hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {edition.isDirectDownload && <Download className="h-4 w-4 shrink-0" />}
                    <span>{edition.cta}</span>
                    {!edition.isDirectDownload &&
                      (edition.external ? (
                        <ExternalLink className="h-4 w-4 opacity-75" />
                      ) : (
                        <ArrowRight className="h-4 w-4" />
                      ))}
                  </a>

                  {edition.secondaryHref && edition.secondaryCta && (
                    <a
                      id={`edition-secondary-${edition.id}`}
                      href={edition.secondaryHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg py-1 text-xs font-medium text-slate-500 transition-colors hover:text-[#2563EB] dark:text-slate-400 dark:hover:text-blue-400"
                    >
                      <span>{edition.secondaryCta}</span>
                      <ExternalLink className="h-3 w-3 opacity-75" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
