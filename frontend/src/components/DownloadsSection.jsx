import {
  ArrowRight,
  Check,
  Container,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Info,
  Monitor,
  Terminal,
  Usb,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useState } from 'react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';

const DOCKER_COMMAND = 'git clone https://github.com/CyprienCAV/sift.git && cd sift && docker compose up -d';

export default function DownloadsSection({ onNotify }) {
  const { t, dict } = useLanguage();
  const { reducedMotion } = usePreferences();
  const [copiedDocker, setCopiedDocker] = useState(false);

  const bento = dict.downloads.bento;

  const handleCopyDocker = async () => {
    try {
      await navigator.clipboard.writeText(DOCKER_COMMAND);
      setCopiedDocker(true);
      onNotify?.({ type: 'success', message: t('downloads.dockerCopiedToast') });
      setTimeout(() => setCopiedDocker(false), 2200);
    } catch {
      onNotify?.({ type: 'info', message: DOCKER_COMMAND });
    }
  };

  return (
    <section
      id="downloads"
      className="relative overflow-hidden border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p
            className="text-xs font-semibold uppercase tracking-[0.16em]"
            style={{ color: 'var(--accent)' }}
          >
            {t('downloads.sectionTag')}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-3xl">
            {t('downloads.title')}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            {t('downloads.subtitle')}
          </p>
        </div>

        {/* Grille Bento asymétrique 4 éditions (7/5 puis 6/6) */}
        <div className="mt-10 grid gap-5 lg:grid-cols-12">
          {/* 1. CARTE VEDETTE LARGE : Sift Desktop ++ (Windows) */}
          <motion.article
            id="edition-card-desktop"
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ duration: 0.28 }}
            className="sift-elevated relative flex flex-col justify-between overflow-hidden rounded-2xl border border-[var(--accent-ring)] bg-[var(--bg-card)] p-6 sm:p-7 lg:col-span-7"
          >
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 -right-24 h-64 w-64 rounded-full opacity-45 blur-3xl"
              style={{ backgroundColor: 'var(--accent-soft)' }}
            />

            <div className="relative z-10">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div
                  className="sift-inset-highlight flex h-11 w-11 items-center justify-center rounded-xl text-white shadow-sm"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent), var(--accent-end))',
                  }}
                >
                  <Monitor className="h-5 w-5" />
                </div>
                <span
                  className="inline-flex items-center rounded-full border border-[var(--accent-ring)] px-3 py-1 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {bento.desktop.badge}
                </span>
              </div>

              <h3 className="mt-5 text-xl font-bold tracking-tight text-[var(--text-primary)]">
                {bento.desktop.name}
              </h3>
              <p className="mt-1 text-xs font-semibold" style={{ color: 'var(--accent)' }}>
                {bento.desktop.tagline}
              </p>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {bento.desktop.description}
              </p>

              <ul className="mt-5 grid gap-2.5 border-t border-[var(--border-subtle)] pt-5 sm:grid-cols-2">
                {bento.desktop.features.map((feat) => (
                  <li
                    key={feat}
                    className="flex items-start gap-2 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]"
                  >
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: 'var(--accent)' }}
                    />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="relative z-10 mt-6 space-y-3">
              <div className="flex flex-wrap items-center gap-3">
                <a
                  id="edition-cta-desktop"
                  href="https://github.com/CyprienCAV/sift/releases/latest/download/Sift-Desktop-Setup.exe"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="sift-btn-accent inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold sm:flex-none"
                >
                  <Download className="h-4 w-4 shrink-0" />
                  <span>{bento.desktop.cta}</span>
                </a>

                <a
                  id="edition-secondary-desktop"
                  href="https://github.com/CyprienCAV/sift/releases"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
                >
                  <span>{bento.desktop.secondaryCta}</span>
                  <ExternalLink className="h-3 w-3 opacity-80" />
                </a>
              </div>

              {/* Note rassurante GitHub Actions / Windows SmartScreen */}
              <div className="flex items-start gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/85 px-3.5 py-2.5 text-[11px] leading-relaxed text-[var(--text-muted)]">
                <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                <span>{bento.desktop.smartScreenNote}</span>
              </div>
            </div>
          </motion.article>

          {/* 2. Sift Web Local */}
          <motion.article
            id="edition-card-web"
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ delay: 0.06, duration: 0.28 }}
            className="sift-elevated flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 transition-colors hover:border-[var(--border-hover)] lg:col-span-5"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="sift-inset-highlight flex h-11 w-11 items-center justify-center rounded-xl border border-emerald-500/30 bg-emerald-500/12 text-emerald-600 dark:text-emerald-400">
                  <Globe className="h-5 w-5" />
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/30 bg-emerald-500/12 px-2.5 py-1 text-xs font-semibold text-emerald-700 dark:text-emerald-300">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                  <span>{bento.web.badge}</span>
                </span>
              </div>

              <h3 className="mt-5 text-lg font-bold tracking-tight text-[var(--text-primary)]">
                {bento.web.name}
              </h3>
              <p className="mt-1 text-xs font-medium text-emerald-600 dark:text-emerald-400">
                {bento.web.tagline}
              </p>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {bento.web.description}
              </p>

              <ul className="mt-5 space-y-2.5 border-t border-[var(--border-subtle)] pt-5">
                {bento.web.features.map((feat) => (
                  <li
                    key={feat}
                    className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-7">
              <a
                id="edition-cta-web"
                href="#converter"
                className="sift-btn-secondary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold"
              >
                <span>{bento.web.cta}</span>
                <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </motion.article>

          {/* 3. Sift Portable — Clé USB */}
          <motion.article
            id="edition-card-portable"
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ delay: 0.1, duration: 0.28 }}
            className="sift-elevated flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 transition-colors hover:border-[var(--border-hover)] lg:col-span-6"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div
                  className="sift-inset-highlight flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--accent-ring)]"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Usb className="h-5 w-5" />
                </div>
                <span className="inline-flex items-center rounded-full border border-[var(--border-hover)] bg-[var(--bg-app)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                  {bento.portable.badge}
                </span>
              </div>

              <h3 className="mt-5 text-lg font-bold tracking-tight text-[var(--text-primary)]">
                {bento.portable.name}
              </h3>
              <p className="mt-1 text-xs font-medium" style={{ color: 'var(--accent)' }}>
                {bento.portable.tagline}
              </p>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {bento.portable.description}
              </p>

              <ul className="mt-5 space-y-2.5 border-t border-[var(--border-subtle)] pt-5">
                {bento.portable.features.map((feat) => (
                  <li
                    key={feat}
                    className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]"
                  >
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: 'var(--accent)' }}
                    />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <a
                id="edition-cta-portable"
                href="https://github.com/CyprienCAV/sift/releases/latest/download/Sift-Portable-win64.zip"
                target="_blank"
                rel="noopener noreferrer"
                className="sift-btn-secondary inline-flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold sm:flex-none"
              >
                <Download className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                <span>{bento.portable.cta}</span>
              </a>

              <a
                id="edition-secondary-portable"
                href="https://github.com/CyprienCAV/sift/releases"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
              >
                <span>{bento.portable.secondaryCta}</span>
                <ExternalLink className="h-3 w-3 opacity-80" />
              </a>
            </div>
          </motion.article>

          {/* 4. Docker (Auto-hébergé) avec commande copiable en 1 clic */}
          <motion.article
            id="edition-card-docker"
            initial={reducedMotion ? false : { opacity: 0, y: 14 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-40px' }}
            transition={{ delay: 0.14, duration: 0.28 }}
            className="sift-elevated flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-6 transition-colors hover:border-[var(--border-hover)] lg:col-span-6"
          >
            <div>
              <div className="flex items-start justify-between gap-3">
                <div className="sift-inset-highlight flex h-11 w-11 items-center justify-center rounded-xl border border-[var(--border-hover)] bg-[var(--bg-app)] text-[var(--text-primary)]">
                  <Container className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                </div>
                <span className="inline-flex items-center rounded-full border border-[var(--border-hover)] bg-[var(--bg-app)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--text-secondary)]">
                  {bento.docker.badge}
                </span>
              </div>

              <h3 className="mt-5 text-lg font-bold tracking-tight text-[var(--text-primary)]">
                {bento.docker.name}
              </h3>
              <p className="mt-1 text-xs font-medium" style={{ color: 'var(--accent)' }}>
                {bento.docker.tagline}
              </p>
              <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)]">
                {bento.docker.description}
              </p>

              <ul className="mt-5 space-y-2.5 border-t border-[var(--border-subtle)] pt-5">
                {bento.docker.features.map((feat) => (
                  <li
                    key={feat}
                    className="flex items-start gap-2.5 text-xs leading-relaxed text-[var(--text-secondary)] sm:text-[13px]"
                  >
                    <Check
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{ color: 'var(--accent)' }}
                    />
                    <span>{feat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="mt-6 space-y-2.5">
              <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hover)] bg-[#090B10] px-3.5 py-2.5 text-slate-200">
                <div className="flex min-w-0 items-center gap-2 font-mono text-[11px]">
                  <Terminal className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <code className="truncate">{DOCKER_COMMAND}</code>
                </div>
                <motion.button
                  id="docker-copy-btn"
                  type="button"
                  whileTap={{ scale: 0.94 }}
                  onClick={handleCopyDocker}
                  className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-white/15"
                >
                  {copiedDocker ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span className="text-emerald-300">{bento.docker.copied}</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>{bento.docker.copy}</span>
                    </>
                  )}
                </motion.button>
              </div>
              <p className="text-[11px] text-[var(--text-muted)]">{bento.docker.portHint}</p>
            </div>
          </motion.article>
        </div>
      </div>
    </section>
  );
}
