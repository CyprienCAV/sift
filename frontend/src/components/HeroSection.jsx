import { ArrowDownRight, ArrowRight, Layers, ShieldCheck, Zap } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../context/LanguageContext.jsx';
import SiftLogo from './SiftLogo.jsx';

const CARD_ICONS = [Layers, Zap, ShieldCheck];

const FORMAT_BADGES = [
  'PNG',
  'JPG',
  'WEBP',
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
      className="relative overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] py-20 sm:py-28"
    >
      {/* Halo lumineux très subtil piloté par la variable d'accent */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-80 opacity-45"
        style={{
          background: 'linear-gradient(to bottom, var(--accent-soft), transparent)',
        }}
      />

      <div className="relative mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto flex max-w-3xl flex-col items-center text-center"
        >
          {/* Monogramme Sift 100 % transparent sans carré blanc */}
          <motion.div
            whileHover={{ scale: 1.06, rotate: -2 }}
            transition={{ type: 'spring', stiffness: 420, damping: 24 }}
            className="mb-7 flex items-center justify-center drop-shadow-[0_12px_28px_rgba(37,99,235,0.22)]"
          >
            <SiftLogo size={76} />
          </motion.div>

          <p
            className="mb-3 text-xs font-semibold uppercase tracking-[0.16em]"
            style={{ color: 'var(--accent)' }}
          >
            {t('hero.eyebrow')}
          </p>

          <h1 className="text-4xl font-bold tracking-[-0.03em] text-[var(--text-primary)] sm:text-5xl lg:text-[3.35rem] lg:leading-[1.08]">
            {t('hero.title')}
          </h1>

          <p className="mt-5 max-w-2xl text-base leading-relaxed text-[var(--text-secondary)] sm:text-lg">
            {t('hero.subtitle')}
          </p>

          {/* Boutons CTA */}
          <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
            <motion.a
              id="hero-cta-converter"
              href="#converter"
              whileTap={{ scale: 0.98 }}
              className="sift-btn-accent inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold"
            >
              <span>{t('hero.ctaPrimary')}</span>
              <ArrowRight className="h-4 w-4" />
            </motion.a>
            <a
              id="hero-cta-downloads"
              href="#downloads"
              className="inline-flex items-center gap-2 rounded-xl border border-[var(--border-hover)] bg-[var(--bg-card)] px-5 py-3 text-sm font-semibold text-[var(--text-primary)] shadow-2xs transition-colors duration-150 hover:bg-[var(--bg-subtle)]"
            >
              <span>{t('hero.ctaSecondary')}</span>
              <ArrowDownRight className="h-4 w-4 text-[var(--text-muted)]" />
            </a>
          </div>

          {/* Ruban sobre des formats supportés */}
          <div className="mt-10 flex w-full max-w-4xl flex-wrap items-center justify-center gap-1.5">
            <span className="mr-1 text-xs font-medium text-[var(--text-muted)]">
              {t('hero.formatsLabel')} :
            </span>
            {FORMAT_BADGES.map((fmt) => (
              <span
                key={fmt}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1.5 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]"
              >
                .{fmt.toLowerCase()}
              </span>
            ))}
          </div>
        </motion.div>

        {/* 3 cartes atouts clés */}
        <div className="mt-16 grid gap-5 md:grid-cols-3">
          {cards.map((card, index) => {
            const Icon = CARD_ICONS[index];
            return (
              <motion.article
                key={card.title}
                initial={{ opacity: 0, y: 12 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: '-40px' }}
                transition={{ delay: index * 0.06, duration: 0.28 }}
                className="group rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-6 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-hover)] hover:bg-[var(--bg-card)]"
              >
                <div
                  className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <h2 className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                  {card.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[var(--text-secondary)]">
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
