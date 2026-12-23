import { ArrowRight, ChevronsLeftRight, ShieldCheck } from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useRef, useState } from 'react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import SiftLogo from './SiftLogo.jsx';

const ORIGINAL_KB = 2860; // 2.8 Mo

function formatShowcaseSize(kb, lang) {
  const unitKB = lang === 'en' ? 'KB' : 'Ko';
  const unitMB = lang === 'en' ? 'MB' : 'Mo';
  if (kb >= 1024) {
    return `${(kb / 1024).toFixed(1)} ${unitMB}`;
  }
  return `${Math.round(kb)} ${unitKB}`;
}

/**
 * Illustration vectorielle stylisée (zéro image externe lourde) utilisée
 * dans le comparateur interactif du Hero : montagne alpine au crépuscule.
 */
function ShowcaseArtwork({ optimized = false, blurPx = 0 }) {
  return (
    <svg
      viewBox="0 0 640 360"
      preserveAspectRatio="xMidYMid slice"
      className="h-full w-full select-none"
      style={
        optimized && blurPx > 0
          ? { filter: `blur(${blurPx.toFixed(2)}px) saturate(1.04)` }
          : undefined
      }
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sh-sky" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#0B1224" />
          <stop offset="48%" stopColor="#172554" />
          <stop offset="100%" stopColor="#0E7490" />
        </linearGradient>
        <radialGradient id="sh-sun" cx="68%" cy="32%" r="32%">
          <stop offset="0%" stopColor="#67E8F9" stopOpacity="0.95" />
          <stop offset="35%" stopColor="#38BDF8" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="sh-peak-back" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3B82F6" stopOpacity="0.7" />
          <stop offset="100%" stopColor="#0F172A" stopOpacity="0.95" />
        </linearGradient>
        <linearGradient id="sh-peak-front" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1E293B" />
          <stop offset="100%" stopColor="#090B10" />
        </linearGradient>
        <linearGradient id="sh-lake" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#090B10" stopOpacity="0.98" />
        </linearGradient>
      </defs>

      <rect width="640" height="360" fill="url(#sh-sky)" />
      <rect width="640" height="360" fill="url(#sh-sun)" />

      {/* Étoiles subtiles */}
      <circle cx="96" cy="58" r="1.5" fill="#E0F2FE" opacity="0.7" />
      <circle cx="182" cy="42" r="1.1" fill="#E0F2FE" opacity="0.5" />
      <circle cx="290" cy="68" r="1.4" fill="#BAE6FD" opacity="0.65" />
      <circle cx="540" cy="54" r="1.3" fill="#E0F2FE" opacity="0.6" />
      <circle cx="485" cy="86" r="1" fill="#BAE6FD" opacity="0.5" />

      {/* Disque lumineux */}
      <circle cx="435" cy="112" r="34" fill="#E0F2FE" opacity="0.92" />

      {/* Chaîne de montagnes arrière */}
      <path
        d="M0 245 L105 148 L215 218 L345 122 L475 215 L568 152 L640 205 L640 360 L0 360 Z"
        fill="url(#sh-peak-back)"
      />

      {/* Chaîne de montagnes avant */}
      <path
        d="M0 278 L145 178 L272 252 L408 164 L548 258 L640 215 L640 360 L0 360 Z"
        fill="url(#sh-peak-front)"
      />

      {/* Reflet lacustre */}
      <rect x="0" y="268" width="640" height="92" fill="url(#sh-lake)" />
      <ellipse cx="435" cy="296" rx="92" ry="8" fill="#67E8F9" opacity="0.28" />
      <ellipse cx="435" cy="318" rx="64" ry="5" fill="#38BDF8" opacity="0.2" />

      {/* Fine grille de contrôle visible uniquement sur l'original pour souligner le split */}
      {!optimized && (
        <g opacity="0.12" stroke="#E0F2FE" strokeWidth="0.7">
          <line x1="0" y1="90" x2="640" y2="90" />
          <line x1="0" y1="180" x2="640" y2="180" />
          <line x1="160" y1="0" x2="160" y2="360" />
          <line x1="320" y1="0" x2="320" y2="360" />
          <line x1="480" y1="0" x2="480" y2="360" />
        </g>
      )}
    </svg>
  );
}

/**
 * Aperçu interactif haute fidélité du studio Sift (colonne droite du Hero).
 * Permet de glisser directement le curseur Avant/Après et la qualité simulée.
 */
export default function HeroShowcase() {
  const { lang, t } = useLanguage();
  const { reducedMotion } = usePreferences();
  const frameRef = useRef(null);

  const [splitPct, setSplitPct] = useState(52);
  const [quality, setQuality] = useState(80);
  const [draggingSplit, setDraggingSplit] = useState(false);

  // Calcule un poids WebP réaliste en fonction de la qualité (80% -> ~680 Ko, -76%)
  const ratio = 0.08 + Math.pow(quality / 100, 1.85) * 0.24;
  const compressedKb = Math.round(ORIGINAL_KB * ratio);
  const savedPct = Math.max(5, Math.min(94, Math.round((1 - compressedKb / ORIGINAL_KB) * 100)));
  const simulatedBlur = quality < 45 ? ((45 - quality) / 35) * 1.4 : 0;

  const updateSplitFromClientX = useCallback((clientX) => {
    const el = frameRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = ((clientX - rect.left) / rect.width) * 100;
    setSplitPct(Math.max(12, Math.min(88, Math.round(next))));
  }, []);

  const handlePointerDown = (e) => {
    setDraggingSplit(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerMove = (e) => {
    if (!draggingSplit) return;
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerUp = (e) => {
    if (!draggingSplit) return;
    setDraggingSplit(false);
    e.currentTarget.releasePointerCapture?.(e.pointerId);
  };

  const qualityFillPct = ((quality - 20) / 80) * 100;

  return (
    <motion.div
      id="hero-showcase"
      initial={reducedMotion ? false : { opacity: 0, y: 18, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.42, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
      className="relative"
    >
      {/* Halo ambiant discret derrière la fenêtre du studio */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-4 -z-10 rounded-[32px] opacity-40 blur-2xl"
        style={{
          background:
            'radial-gradient(65% 60% at 50% 45%, var(--accent-soft), transparent 76%)',
        }}
      />

      <motion.div
        animate={reducedMotion ? undefined : { y: [0, -4, 0] }}
        transition={{ repeat: Infinity, duration: 6.4, ease: 'easeInOut' }}
        className="overflow-hidden rounded-2xl border border-white/10 bg-[#0F131B] text-[#F8FAFC] shadow-[inset_0_1px_0_0_rgba(255,255,255,0.08),0_24px_64px_-24px_rgba(0,0,0,0.65)]"
      >
        {/* Mini TitleBar fidèle à l'application Desktop */}
        <div className="flex h-9 items-center justify-between border-b border-white/[0.07] bg-[#0B0E14] px-3.5">
          <div className="flex items-center gap-2">
            <SiftLogo size={16} />
            <span className="text-xs font-semibold tracking-tight text-slate-100">Sift</span>
            <span
              className="rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              Studio
            </span>
          </div>
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span className="h-2 w-2 rounded-full bg-white/15" />
            <span className="h-2 w-2 rounded-full bg-white/15" />
            <span className="h-2 w-2 rounded-full bg-white/25" />
          </div>
        </div>

        {/* En-tête fichier exemple + badge gain animé */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.06] bg-[#121722] px-4 py-2.5 text-xs">
          <div className="flex min-w-0 items-center gap-1.5 font-mono">
            <span className="truncate font-medium text-slate-200">photo_vacances.png</span>
            <ArrowRight className="h-3 w-3 shrink-0 text-slate-500" />
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-bold uppercase"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              .WEBP
            </span>
          </div>

          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums">
            <span className="text-slate-400">{formatShowcaseSize(ORIGINAL_KB, lang)}</span>
            <ArrowRight className="h-3 w-3 text-slate-600" />
            <span id="hero-showcase-size" className="font-semibold text-white">
              {formatShowcaseSize(compressedKb, lang)}
            </span>
            <motion.span
              key={savedPct}
              initial={reducedMotion ? false : { scale: 0.92 }}
              animate={{ scale: 1 }}
              transition={{ type: 'spring', stiffness: 520, damping: 24 }}
              id="hero-showcase-saved"
              className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 text-[11px] font-bold text-emerald-300"
            >
              -{savedPct}%
            </motion.span>
          </div>
        </div>

        {/* Zone split-view interactive Avant / Après */}
        <div className="p-3.5">
          <div
            ref={frameRef}
            id="hero-showcase-viewport"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative aspect-[16/9] w-full cursor-ew-resize touch-none overflow-hidden rounded-xl border border-white/10 bg-[#090B10] select-none"
          >
            {/* Couche Optimisée (droite / fond) */}
            <div className="absolute inset-0">
              <ShowcaseArtwork optimized blurPx={simulatedBlur} />
            </div>

            {/* Couche Originale (gauche / clippée dynamiquement) */}
            <div
              className="absolute inset-0"
              style={{ clipPath: `inset(0 ${100 - splitPct}% 0 0)` }}
            >
              <ShowcaseArtwork optimized={false} />
            </div>

            {/* Badges coins Original vs Compressé */}
            <span className="pointer-events-none absolute top-2.5 left-2.5 rounded-md border border-white/15 bg-[#090B10]/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-slate-200 backdrop-blur-sm tabular-nums">
              {t('hero.showcase.originalBadge')} · {formatShowcaseSize(ORIGINAL_KB, lang)}
            </span>

            <span className="pointer-events-none absolute top-2.5 right-2.5 inline-flex items-center gap-1 rounded-md border border-emerald-400/30 bg-[#090B10]/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-300 backdrop-blur-sm tabular-nums">
              <span>.WEBP · {formatShowcaseSize(compressedKb, lang)}</span>
            </span>

            <span className="pointer-events-none absolute right-2.5 bottom-2.5 inline-flex items-center gap-1 rounded-md border border-white/10 bg-[#090B10]/75 px-2 py-0.5 text-[10px] font-medium text-slate-300 backdrop-blur-sm">
              <ShieldCheck className="h-3 w-3 text-emerald-400" />
              <span>{t('automation.stepNoExif')}</span>
            </span>

            {/* Ligne de séparation & poignée interactive */}
            <div
              className="pointer-events-none absolute inset-y-0 z-10 w-0.5 bg-white/90 shadow-[0_0_12px_rgba(0,0,0,0.65)]"
              style={{ left: `${splitPct}%` }}
            >
              <div
                className="absolute top-1/2 left-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-white shadow-lg"
                style={{ backgroundColor: 'var(--accent)' }}
              >
                <ChevronsLeftRight className="h-3.5 w-3.5" />
              </div>
            </div>
          </div>

          {/* Barre interactive Qualité + Indication glisser */}
          <div className="mt-3 rounded-xl border border-white/[0.07] bg-[#151B27] px-3.5 py-2.5">
            <div className="flex items-center justify-between gap-2 text-[11px]">
              <label
                htmlFor="hero-showcase-slider"
                className="font-medium text-slate-300"
              >
                {t('hero.showcase.sliderLabel')}
              </label>
              <span
                className="rounded px-1.5 py-0.5 font-mono text-[11px] font-bold tabular-nums"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                {quality}%
              </span>
            </div>

            <input
              id="hero-showcase-slider"
              type="range"
              min={20}
              max={100}
              step={5}
              value={quality}
              aria-label={t('hero.showcase.sliderLabel')}
              onChange={(e) => {
                const nextQ = Number(e.target.value);
                setQuality(nextQ);
                setSplitPct(Math.max(20, Math.min(82, Math.round(92 - nextQ * 0.6))));
              }}
              style={{
                background: `linear-gradient(to right, var(--accent) 0%, var(--accent-end) ${qualityFillPct}%, #232C3F ${qualityFillPct}%, #232C3F 100%)`,
              }}
              className="sift-range mt-2 w-full"
            />

            <div className="mt-1.5 flex items-center justify-between text-[10px] text-slate-400">
              <span>{t('hero.showcase.dragHint')}</span>
              <span className="font-mono text-emerald-400 tabular-nums">
                -{savedPct}% · {formatShowcaseSize(compressedKb, lang)}
              </span>
            </div>
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
