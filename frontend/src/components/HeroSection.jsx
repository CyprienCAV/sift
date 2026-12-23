import { ArrowDownRight, ArrowRight, Layers, ShieldCheck, Zap } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext.jsx';

const CARD_ICONS = [Layers, Zap, ShieldCheck];

const FORMAT_BADGES = [
  'PNG',
  'JPG',
  'TIFF',
  'BMP',
  'ICO',
  'PDF',
  'DOCX',
  'MD',
  'HTML',
  'TXT',
  'JSON',
  'CSV',
  'YAML',
  'XML',
  'XLSX',
  'MP4',
  'WEBM',
  'GIF',
  'MP3',
  'WAV',
];

export default function HeroSection() {
  const { t, dict } = useLanguage();
  const cards = dict.hero.cards;

  return (
    <section
      id="presentation"
      className="relative overflow-hidden border-b border-slate-200/70 bg-white py-20 sm:py-28 dark:border-slate-800/70 dark:bg-[#0B1120]"
    >
      {/* Halo lumineux très subtil, sans grille ni effet néon */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 bg-gradient-to-b from-[#2563EB]/[0.05] to-transparent dark:from-[#2563EB]/[0.09]"
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="mx-auto flex max-w-3xl flex-col items-center text-center">
          {/* Logo Sift mis en valeur */}
          <div className="mb-8 flex h-24 w-24 items-center justify-center overflow-hidden rounded-3xl bg-white p-1.5 shadow-[0_8px_30px_rgba(15,23,42,0.08)] ring-1 ring-slate-200/90 sm:h-28 sm:w-28 dark:shadow-[0_12px_36px_rgba(0,0,0,0.45)] dark:ring-white/15">
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="Sift"
              className="h-full w-full rounded-2xl object-contain"
            />
          </div>

          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#2563EB] dark:text-blue-400">
            {t('hero.eyebrow')}
          </p>

          <h1 className="text-4xl font-bold tracking-[-0.03em] text-[#0F172A] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08] dark:text-white">
            {t('hero.title')}
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-slate-600 sm:text-lg dark:text-slate-400">
            {t('hero.subtitle')}
          </p>

          {/* Boutons CTA */}
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <a
              id="hero-cta-converter"
              href="#converter"
              className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#1D4ED8] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 active:scale-[0.99]"
            >
              <span>{t('hero.ctaPrimary')}</span>
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              id="hero-cta-downloads"
              href="#downloads"
              className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-5 py-3 text-sm font-semibold text-[#0F172A] shadow-2xs transition-colors duration-150 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
            >
              <span>{t('hero.ctaSecondary')}</span>
              <ArrowDownRight className="h-4 w-4 text-slate-400" />
            </a>
          </div>

          {/* Ruban sobre des formats supportés */}
          <div className="mt-10 flex w-full max-w-4xl flex-wrap items-center justify-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-slate-400 dark:text-slate-500">
              {t('hero.formatsLabel')} :
            </span>
            {FORMAT_BADGES.map((fmt) => (
              <span
                key={fmt}
                className="rounded-md border border-slate-200/80 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-600 dark:border-slate-800 dark:bg-slate-900/90 dark:text-slate-400"
              >
                .{fmt.toLowerCase()}
              </span>
            ))}
          </div>
        </div>

        {/* 3 cartes atouts clés */}
        <div className="mt-16 grid gap-5 md:grid-cols-3">
          {cards.map((card, index) => {
            const Icon = CARD_ICONS[index];
            return (
              <article
                key={card.title}
                className="group rounded-2xl border border-slate-200/85 bg-slate-50/60 p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:bg-white hover:shadow-[0_10px_30px_rgba(15,23,42,0.06)] dark:border-slate-800/90 dark:bg-slate-900/60 dark:hover:border-slate-700 dark:hover:bg-slate-900"
              >
                <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#2563EB] shadow-2xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-700/80">
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-base font-semibold tracking-tight text-[#0F172A] dark:text-white">
                  {card.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {card.description}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
