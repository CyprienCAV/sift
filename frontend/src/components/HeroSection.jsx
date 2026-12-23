import {
  ArrowDownRight,
  ArrowRight,
  Code2,
  Download,
  Layers,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { motion } from 'motion/react';
import { IS_STANDALONE } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import HeroShowcase from './HeroShowcase.jsx';

const BENTO_ICONS = [ShieldCheck, Layers, Sparkles, Code2];

const STANDALONE_FORMAT_CHIPS = [
  'png',
  'jpg',
  'webp',
  'bmp',
  'ico',
  'pdf',
  'md',
  'html',
  'txt',
  'json',
  'csv',
  'yaml',
  'xml',
  'zip',
];

const STANDARD_FORMAT_CHIPS = [
  'png',
  'jpg',
  'webp',
  'tiff',
  'bmp',
  'ico',
  'pdf',
  'docx',
  'md',
  'html',
  'txt',
  'json',
  'csv',
  'yaml',
  'xml',
  'xlsx',
  'zip',
];

export default function HeroSection() {
  const { t, dict } = useLanguage();
  const { reducedMotion } = usePreferences();
  const bentoCards = IS_STANDALONE
    ? dict.hero.bentoStandalone || dict.hero.bentoStandard
    : dict.hero.bentoStandard;
  const formatChips = IS_STANDALONE ? STANDALONE_FORMAT_CHIPS : STANDARD_FORMAT_CHIPS;

  return (
    <section
      id="presentation"
      className="relative overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-app)] pt-10 pb-14 sm:pt-12 sm:pb-16 lg:pt-14 lg:pb-20"
    >
      {/* Matière Obsidian/Crisp : grille architecturale masquée + halo radial + grain subtil */}
      <div aria-hidden="true" className="sift-hero-grid absolute inset-0" />
      <div aria-hidden="true" className="sift-ambient-glow absolute inset-0" />
      <div aria-hidden="true" className="sift-noise-overlay absolute inset-0" />

      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* Grille asymétrique 2 colonnes — tient au-dessus de la ligne de flottaison à 1280×720 */}
        <div className="grid items-center gap-10 lg:grid-cols-12 lg:gap-10">
          {/* Colonne gauche : proposition produit nette + CTAs + formats réellement supportés */}
          <motion.div
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.36, ease: [0.16, 1, 0.3, 1] }}
            className="flex flex-col items-center text-center lg:col-span-6 lg:items-start lg:text-left"
          >
            {/* Pill d'en-tête sobre */}
            <div
              id="hero-eyebrow-pill"
              className="sift-inset-highlight mb-5 inline-flex items-center gap-2 rounded-full border border-[var(--border-hover)] bg-[var(--bg-panel)]/90 px-3 py-1 text-xs font-semibold text-[var(--text-secondary)] backdrop-blur-sm"
            >
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor: 'var(--accent)',
                  boxShadow: '0 0 8px var(--accent-ring)',
                }}
              />
              <span>{IS_STANDALONE ? t('hero.pillStandalone') : t('hero.pillStandard')}</span>
            </div>

            <h1 className="text-3xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-4xl lg:text-[2.85rem] lg:leading-[1.08]">
              {t('hero.titleLine1')}{' '}
              <span className="sift-text-gradient">{t('hero.titleAccent')}</span>
            </h1>

            <p className="mt-4 max-w-xl text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              {IS_STANDALONE ? t('hero.subtitleStandalone') : t('hero.subtitleStandard')}
            </p>

            {/* 2 Boutons CTA principaux */}
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3 lg:justify-start">
              <motion.a
                id="hero-cta-converter"
                href="#converter"
                whileHover={reducedMotion ? undefined : { y: -1 }}
                whileTap={{ scale: 0.98 }}
                className="sift-btn-accent inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold"
              >
                <span>{t('hero.ctaPrimary')}</span>
                <ArrowRight className="h-4 w-4" />
              </motion.a>

              <motion.a
                id="hero-cta-downloads"
                href="#downloads"
                whileHover={reducedMotion ? undefined : { y: -1 }}
                whileTap={{ scale: 0.98 }}
                className="sift-btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold"
              >
                <Download className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <span>{t('hero.ctaWindows')}</span>
              </motion.a>
            </div>

            {/* Rangée compacte avec UNIQUEMENT les formats réellement actifs dans ce mode */}
            <div className="mt-7 w-full max-w-xl">
              <div
                id="hero-active-formats"
                className="flex flex-wrap items-center justify-center gap-1.5 lg:justify-start"
              >
                {formatChips.map((fmt) => (
                  <span
                    key={fmt}
                    className="sift-inset-highlight rounded-md border border-[var(--border-subtle)] bg-[var(--bg-panel)]/90 px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]"
                  >
                    .{fmt}
                  </span>
                ))}

                {IS_STANDALONE && (
                  <a
                    id="hero-media-windows-pill"
                    href="#downloads"
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--accent-ring)] px-2 py-0.5 text-[11px] font-semibold transition-opacity hover:opacity-85"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <span>{t('hero.mediaWindowsPill')}</span>
                    <ArrowDownRight className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </motion.div>

          {/* Colonne droite : Aperçu interactif haute fidélité du studio Sift */}
          <div className="lg:col-span-6">
            <HeroShowcase />
          </div>
        </div>

        {/* Bandeau Bento compact de 4 engagements (apparitions échelonnées whileInView) */}
        <div
          id="hero-bento-perks"
          className="mt-12 grid gap-3.5 sm:grid-cols-2 lg:mt-14 lg:grid-cols-4"
        >
          {bentoCards.map((card, index) => {
            const Icon = BENTO_ICONS[index] || ShieldCheck;
            return (
              <motion.article
                key={card.title}
                initial={reducedMotion ? false : { opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ delay: index * 0.05, duration: 0.28 }}
                className="sift-elevated group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)]/90 p-4.5 backdrop-blur-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-hover)]"
              >
                <div
                  className="sift-inset-highlight mb-3 flex h-9 w-9 items-center justify-center rounded-xl border border-[var(--accent-ring)]"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
                  {card.title}
                </h2>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                  {card.description}
                </p>
              </motion.article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
