import {
  AlertCircle,
  Check,
  ChevronsLeftRight,
  Image as ImageIcon,
  Loader2,
  Sliders,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';

function formatBytes(bytes, lang) {
  const abs = Math.abs(bytes);
  const unitB = lang === 'en' ? 'B' : 'o';
  const unitKB = lang === 'en' ? 'KB' : 'Ko';
  const unitMB = lang === 'en' ? 'MB' : 'Mo';

  if (abs < 1024) return `${bytes} ${unitB}`;
  if (abs < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${unitKB}`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} ${unitMB}`;
}

const IMAGE_PREVIEW_FORMATS = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'tiff', 'ico', 'same']);

export default function CompareSliderModal({
  imageFiles,
  initialFileId,
  initialQuality,
  targetFormat,
  maxWidth,
  maxHeight,
  stripMetadata,
  onApplyQuality,
  onClose,
}) {
  const { lang, t } = useLanguage();

  const [selectedFileId, setSelectedFileId] = useState(
    () => initialFileId || imageFiles[0]?.id || '',
  );
  const [quality, setQuality] = useState(initialQuality);
  const [splitPercent, setSplitPercent] = useState(50);
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const stageRef = useRef(null);
  const draggingRef = useRef(false);

  const activeFileEntry = useMemo(
    () => imageFiles.find((item) => item.id === selectedFileId) || imageFiles[0] || null,
    [imageFiles, selectedFileId],
  );

  const effectivePreviewFormat = useMemo(() => {
    if (IMAGE_PREVIEW_FORMATS.has(targetFormat)) {
      return targetFormat;
    }
    return 'same';
  }, [targetFormat]);

  // Fermeture avec Échap
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  // Appel debounced vers POST /api/preview-compress dès que la qualité ou le fichier change
  useEffect(() => {
    if (!activeFileEntry?.file) return undefined;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setLoading(true);
      setError('');

      api
        .previewCompress({
          file: activeFileEntry.file,
          quality,
          targetFormat: effectivePreviewFormat,
          maxWidth,
          maxHeight,
          stripMetadata,
          signal: controller.signal,
        })
        .then((data) => {
          if (!controller.signal.aborted) {
            setPreview(data);
            setLoading(false);
          }
        })
        .catch((err) => {
          if (controller.signal.aborted || err.name === 'AbortError') return;
          setError(err.message || t('comparator.errorGeneric'));
          setLoading(false);
        });
    }, 240);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    activeFileEntry,
    quality,
    effectivePreviewFormat,
    maxWidth,
    maxHeight,
    stripMetadata,
    t,
  ]);

  const updateSplitFromClientX = (clientX) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const ratio = ((clientX - rect.left) / rect.width) * 100;
    const clamped = Math.min(100, Math.max(0, ratio));
    setSplitPercent(clamped);
  };

  const handlePointerDown = (e) => {
    e.preventDefault();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerMove = (e) => {
    if (!draggingRef.current) return;
    updateSplitFromClientX(e.clientX);
  };

  const handlePointerUp = (e) => {
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture?.(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleSliderKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setSplitPercent((prev) => Math.max(0, prev - 5));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setSplitPercent((prev) => Math.min(100, prev + 5));
    }
  };

  if (!activeFileEntry) return null;

  const savedPositive = (preview?.savedBytes ?? 0) > 0;
  const savedNegative = (preview?.savedBytes ?? 0) < 0;

  return (
    <div
      id="compare-slider-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/60 p-3 backdrop-blur-sm sm:p-6 dark:bg-black/75"
      role="dialog"
      aria-modal="true"
      aria-labelledby="compare-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl animate-sift-in flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* En-tête */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 sm:px-6 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#2563EB]/10 text-[#2563EB] dark:bg-blue-500/15 dark:text-blue-400">
              <ChevronsLeftRight className="h-4 w-4" />
            </div>
            <div>
              <h3
                id="compare-modal-title"
                className="text-base font-semibold tracking-tight text-[#0F172A] dark:text-white"
              >
                {t('comparator.title')}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {t('comparator.subtitle')}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {imageFiles.length > 1 && (
              <select
                id="compare-file-selector"
                value={activeFileEntry.id}
                onChange={(e) => setSelectedFileId(e.target.value)}
                aria-label={t('comparator.selectImage')}
                className="max-w-[190px] truncate rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {imageFiles.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.file.name}
                  </option>
                ))}
              </select>
            )}
            <button
              id="compare-modal-close"
              type="button"
              onClick={onClose}
              aria-label={t('comparator.close')}
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Corps scrollable */}
        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:p-6">
          {/* Badges métriques Avant / Après */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('comparator.originalSize')}
              </p>
              <p
                id="compare-original-size"
                className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A] tabular-nums dark:text-white"
              >
                {formatBytes(preview?.originalSize ?? activeFileEntry.file.size, lang)}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('comparator.compressedSize')}
              </p>
              <p
                id="compare-compressed-size"
                className="mt-0.5 font-mono text-sm font-semibold text-[#2563EB] tabular-nums dark:text-blue-400"
              >
                {preview ? formatBytes(preview.compressedSize, lang) : '—'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('comparator.savings')}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                {preview ? (
                  <>
                    <span
                      id="compare-saved-percent"
                      className={`inline-flex items-center rounded-md px-1.5 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                        savedPositive
                          ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : savedNegative
                            ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                            : 'bg-slate-200 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                      }`}
                    >
                      {savedPositive
                        ? `-${preview.savedPercent}%`
                        : savedNegative
                          ? `+${Math.abs(preview.savedPercent)}%`
                          : '0%'}
                    </span>
                    <span className="font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      ({savedPositive ? '-' : savedNegative ? '+' : ''}
                      {formatBytes(Math.abs(preview.savedBytes), lang)})
                    </span>
                  </>
                ) : (
                  <span className="font-mono text-sm text-slate-400">—</span>
                )}
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/50">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t('comparator.dimensions')}
              </p>
              <p
                id="compare-dimensions"
                className="mt-0.5 font-mono text-sm font-semibold text-[#0F172A] tabular-nums dark:text-white"
              >
                {preview?.width && preview?.height
                  ? `${preview.width} × ${preview.height}`
                  : '—'}
              </p>
            </div>
          </div>

          {/* Zone d'erreur éventuelle */}
          {error && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Zone interactive Split-View Avant / Après */}
          <div
            ref={stageRef}
            id="compare-split-stage"
            role="slider"
            tabIndex={0}
            aria-label={t('comparator.sliderAria')}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(splitPercent)}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onKeyDown={handleSliderKeyDown}
            className="sift-checkerboard relative h-72 w-full cursor-ew-resize select-none touch-none overflow-hidden rounded-2xl border border-slate-200/90 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 sm:h-96 dark:border-slate-800"
          >
            {/* Couche droite : Image compressée */}
            {preview?.previewDataUrl ? (
              <img
                src={preview.previewDataUrl}
                alt={t('comparator.compressedLabel')}
                draggable={false}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-slate-400">
                <ImageIcon className="h-10 w-10 opacity-40" />
              </div>
            )}

            {/* Couche gauche : Image originale découpée via clip-path */}
            {activeFileEntry.previewUrl && (
              <img
                src={activeFileEntry.previewUrl}
                alt={t('comparator.originalLabel')}
                draggable={false}
                style={{ clipPath: `inset(0 ${100 - splitPercent}% 0 0)` }}
                className="pointer-events-none absolute inset-0 h-full w-full object-contain"
              />
            )}

            {/* Ligne de séparation et poignée interactive */}
            <div
              style={{ left: `${splitPercent}%` }}
              className="pointer-events-none absolute inset-y-0 z-10 w-0.5 -translate-x-1/2 bg-white shadow-[0_0_8px_rgba(15,23,42,0.55)]"
            >
              <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#2563EB] text-white shadow-lg">
                <ChevronsLeftRight className="h-4 w-4" />
              </div>
            </div>

            {/* Étiquettes flottantes Gauche / Droite */}
            <span className="pointer-events-none absolute top-3 left-3 z-20 rounded-lg bg-[#0F172A]/75 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
              {t('comparator.originalLabel')}
            </span>
            <span className="pointer-events-none absolute top-3 right-3 z-20 rounded-lg bg-[#2563EB]/90 px-2.5 py-1 text-[11px] font-semibold text-white backdrop-blur-xs">
              {t('comparator.compressedLabel')}
              {preview?.targetFormat ? ` (.${preview.targetFormat.toUpperCase()})` : ''}
            </span>

            {/* Indicateur de recalcul debounced */}
            {loading && (
              <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center bg-white/45 backdrop-blur-[1px] dark:bg-[#0B1120]/55">
                <div className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-[#0F172A] shadow-md dark:border-slate-700 dark:bg-slate-900 dark:text-white">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2563EB]" />
                  <span>{t('comparator.loading')}</span>
                </div>
              </div>
            )}
          </div>

          {/* Contrôle qualité en direct dans le comparateur */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-950/50">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="compare-quality-slider"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#0F172A] dark:text-slate-100"
              >
                <Sliders className="h-4 w-4 text-[#2563EB] dark:text-blue-400" />
                <span>{t('comparator.liveQualityLabel')}</span>
              </label>
              <span className="rounded-md bg-white px-2.5 py-0.5 font-mono text-xs font-semibold text-[#2563EB] ring-1 ring-slate-200/80 tabular-nums dark:bg-slate-900 dark:text-blue-400 dark:ring-slate-700">
                {quality}%
              </span>
            </div>
            <input
              id="compare-quality-slider"
              type="range"
              min={10}
              max={100}
              step={5}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="sift-range mt-3 w-full bg-slate-200 dark:bg-slate-800"
            />
            <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
              <span>10%</span>
              <span>{t('comparator.dragHint')}</span>
              <span>100%</span>
            </div>
          </div>
        </div>

        {/* Pied de modale */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-5 py-3.5 sm:px-6 dark:border-slate-800 dark:bg-slate-950/60">
          <p className="truncate text-xs text-slate-500 dark:text-slate-400">
            {activeFileEntry.file.name}
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {t('comparator.close')}
            </button>
            <button
              id="compare-apply-quality-btn"
              type="button"
              onClick={() => {
                onApplyQuality?.(quality);
                onClose();
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8]"
            >
              <Check className="h-3.5 w-3.5" />
              <span>{t('comparator.applyQuality', { quality })}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
