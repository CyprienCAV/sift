import {
  AlertTriangle,
  Archive,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronsLeftRight,
  ClipboardPaste,
  Cpu,
  Database,
  Download,
  Edit3,
  FileImage,
  FileText,
  Film,
  FolderOpen,
  FolderSearch,
  Layers,
  Loader2,
  Lock,
  Minimize2,
  Music,
  Plus,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FALLBACK_FORMATS, IS_STANDALONE, api, getApiBaseUrl } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import {
  getPendingCliFiles,
  hasTauriRuntime,
  isTauriDesktop,
  notifyNative,
  onOpenFiles,
  openFolder,
  readCliFile,
  revealInExplorer,
  saveConvertedFile,
} from '../utils/desktopBridge.js';
import CompareSliderModal from './CompareSliderModal.jsx';
import PresetModal from './PresetModal.jsx';
import ToggleSwitch from './ToggleSwitch.jsx';

const BROWSER_PREVIEWABLE_IMAGES = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp']);
const TRANSPARENT_IMAGE_EXTS = new Set(['png', 'webp', 'ico', 'gif']);
const TEXT_PREVIEW_EXTS = new Set([
  'json',
  'csv',
  'yaml',
  'yml',
  'xml',
  'txt',
  'md',
  'html',
  'htm',
]);

const FLOATING_BADGES = [
  { label: '.PNG', x: '14%', y: '22%', dur: 4.6, delay: 0 },
  { label: '.PDF', x: '81%', y: '20%', dur: 5.2, delay: 0.4 },
  { label: '.WEBP', x: '11%', y: '72%', dur: 5.0, delay: 0.9 },
  { label: '.JSON', x: '84%', y: '70%', dur: 4.8, delay: 0.6 },
  { label: '.MP4', x: '68%', y: '14%', dur: 5.5, delay: 1.2 },
];

const STANDALONE_FLOATING_BADGES = [
  { label: '.PNG', x: '14%', y: '22%', dur: 4.6, delay: 0 },
  { label: '.PDF', x: '81%', y: '20%', dur: 5.2, delay: 0.4 },
  { label: '.WEBP', x: '11%', y: '72%', dur: 5.0, delay: 0.9 },
  { label: '.JSON', x: '84%', y: '70%', dur: 4.8, delay: 0.6 },
  { label: '.CSV', x: '68%', y: '14%', dur: 5.5, delay: 1.2 },
];

const MEDIA_PREVIEW_FORMATS = ['mp4', 'webm', 'mov', 'gif', 'mp3', 'wav', 'ogg', 'flac'];

const STARTER_PRESETS = [
  {
    id: 'starter-web-light',
    starterKey: 'webLight',
    target_format: 'webp',
    quality: 75,
    as_zip: 0,
    merge_pdf: 0,
    icon: Zap,
  },
  {
    id: 'starter-max-quality',
    starterKey: 'maxQuality',
    target_format: 'same',
    quality: 95,
    as_zip: 0,
    merge_pdf: 0,
    icon: Sparkles,
  },
  {
    id: 'starter-pdf-archive',
    starterKey: 'pdfArchive',
    target_format: 'pdf',
    quality: 85,
    as_zip: 0,
    merge_pdf: 1,
    icon: Layers,
  },
];

function getFileExtension(filename) {
  const parts = String(filename || '').split('.');
  if (parts.length < 2) return '';
  return parts.pop().trim().toLowerCase();
}

function formatFileSize(bytes, lang) {
  const num = Number(bytes || 0);
  const abs = Math.abs(num);
  const unitB = lang === 'en' ? 'B' : 'o';
  const unitKB = lang === 'en' ? 'KB' : 'Ko';
  const unitMB = lang === 'en' ? 'MB' : 'Mo';

  if (abs < 1024) return `${Math.round(abs)} ${unitB}`;
  if (abs < 1024 * 1024) return `${(abs / 1024).toFixed(1)} ${unitKB}`;
  return `${(abs / (1024 * 1024)).toFixed(2)} ${unitMB}`;
}

function formatTodayDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatPasteTimestamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
}

function sanitizePreviewSegment(rawValue, fallback = 'fichier') {
  const withoutControl = Array.from(String(rawValue || ''))
    .map((ch) => (ch.codePointAt(0) < 32 ? '_' : ch))
    .join('');

  const cleaned = withoutControl
    .replace(/\.\.+/g, '_')
    .replace(/[<>:"/\\|?*]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[._\s]+|[._\s]+$/g, '')
    .slice(0, 120)
    .trim();
  return cleaned || fallback;
}

function localizeApiError(message, lang, t) {
  if (!message) return t('converter.errorGeneric');
  if (lang !== 'en') return message;

  const sigMismatch = message.match(
    /^Le fichier "(.+)" ne correspond pas au format \.([A-Z0-9]+) \(signature détectée : (.+)\)\.$/,
  );
  if (sigMismatch) {
    return t('converter.magicMismatchSig', {
      file: sigMismatch[1],
      expected: sigMismatch[2],
      detected: sigMismatch[3],
    });
  }

  const corruptMismatch = message.match(
    /^Le fichier "(.+)" ne correspond pas au format \.([A-Z0-9]+) \(en-tête binaire incompatible/,
  );
  if (corruptMismatch) {
    return t('converter.magicCorrupt', {
      file: corruptMismatch[1],
      expected: corruptMismatch[2],
    });
  }

  const binaryInText = message.match(
    /^Le fichier "(.+)" semble être un fichier binaire \((.+)\) et non un fichier \.([A-Z0-9]+)\.$/,
  );
  if (binaryInText) {
    return t('converter.magicBinaryInText', {
      file: binaryInText[1],
      detected: binaryInText[2],
      expected: binaryInText[3],
    });
  }

  const emptyFile = message.match(
    /^Le fichier "(.+)" est vide et ne correspond pas au format \.([A-Z0-9]+)\.$/,
  );
  if (emptyFile) {
    return t('converter.magicEmpty', {
      file: emptyFile[1],
      expected: emptyFile[2],
    });
  }

  return message;
}

function getQualityTier(quality) {
  if (quality <= 45) return 'ultraCompact';
  if (quality <= 75) return 'balanced';
  if (quality < 100) return 'high';
  return 'lossless';
}

function isEditableElement(target) {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
}

function AnimatedSavedPercent({ value }) {
  const target = Number(value || 0);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (target === 0) return undefined;
    let frame = 0;
    const totalFrames = 18;
    let rafId = 0;
    const step = () => {
      frame += 1;
      const eased = 1 - Math.pow(1 - frame / totalFrames, 3);
      setDisplay(Number((target * eased).toFixed(1)));
      if (frame < totalFrames) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(target);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  const shown = target === 0 ? 0 : display;
  return <span className="tabular-nums">{shown > 0 ? `-${shown}%` : `${shown}%`}</span>;
}

function FilePreviewThumb({ item, onCompare, compact = false }) {
  const [imgError, setImgError] = useState(false);
  const isLocked = Boolean(item.requiredEngine);
  const isUnsupported = !item.category && !isLocked;
  const effectiveCategory = item.category || item.lockedCategory;
  const boxSize = compact ? 'h-8 w-8' : 'h-10 w-10';

  if (item.previewUrl && !imgError && BROWSER_PREVIEWABLE_IMAGES.has(item.ext)) {
    return (
      <button
        type="button"
        onClick={() => onCompare?.(item.id)}
        title={item.file.name}
        className={`group relative ${boxSize} shrink-0 overflow-hidden rounded-lg bg-[var(--bg-subtle)] ring-1 ring-[var(--border-subtle)] transition-transform hover:scale-105`}
      >
        <img
          src={item.previewUrl}
          alt={item.file.name}
          onError={() => setImgError(true)}
          className="h-full w-full object-cover"
        />
      </button>
    );
  }

  return (
    <div
      className={`flex ${boxSize} shrink-0 items-center justify-center rounded-lg ${
        isUnsupported
          ? 'bg-red-500/15 text-red-500 dark:text-red-400'
          : isLocked
            ? 'ring-1 ring-[var(--accent-ring)]'
            : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)] ring-1 ring-[var(--border-subtle)]'
      }`}
      style={
        isLocked
          ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
          : undefined
      }
    >
      {effectiveCategory === 'image' ? (
        <FileImage className="h-4 w-4" />
      ) : effectiveCategory === 'data' ? (
        <Database className="h-4 w-4" />
      ) : effectiveCategory === 'audio' ? (
        <Music className="h-4 w-4" />
      ) : effectiveCategory === 'video' ? (
        <Film className="h-4 w-4" />
      ) : (
        <FileText className="h-4 w-4" />
      )}
    </div>
  );
}

function getFormatGridColsClass(count) {
  if (count <= 3) return 'grid-cols-3';
  if (count === 4) return 'grid-cols-4';
  if (count === 5) return 'grid-cols-3 sm:grid-cols-5';
  if (count === 6) return 'grid-cols-3';
  return 'grid-cols-4';
}

function formatPresetDisplayName(name, targetFormat) {
  const raw = String(name || '').trim();
  if (!raw) return '';
  if (!targetFormat || targetFormat === 'same') return raw;
  const escaped = targetFormat.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const fmtPattern = new RegExp(`\\b${escaped}\\b`, 'i');
  return raw
    .replace(/\s*\(([^)]+)\)\s*/g, (full, inner) => {
      if (!fmtPattern.test(inner)) return full;
      const remaining = inner
        .replace(fmtPattern, '')
        .replace(/^[\s·•,\-/]+|[\s·•,\-/]+$/g, '')
        .trim();
      return remaining ? ` · ${remaining}` : '';
    })
    .replace(/\s+/g, ' ')
    .trim();
}

function computeAspectRatioLabel(width, height) {
  if (!width || !height) return '';
  const gcd = (a, b) => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(width, height);
  const rw = Math.round(width / divisor);
  const rh = Math.round(height / divisor);
  if (rw <= 21 && rh <= 21) return `${rw}:${rh}`;
  const decimal = (width / height).toFixed(2).replace(/\.00$/, '');
  return `${decimal}:1`;
}

function estimateImageOutputBytesHeuristic(inputBytes, srcExt, targetExt, quality) {
  const size = Math.max(1, Number(inputBytes || 0));
  const qNorm = Math.max(0, Math.min(1, (Number(quality || 80) - 10) / 90));
  const out = targetExt === 'same' ? srcExt : targetExt;
  const fromUncompressed = srcExt === 'bmp' || srcExt === 'tiff' || srcExt === 'png';

  if (out === 'webp') {
    const base = fromUncompressed ? 0.16 + 0.36 * qNorm : 0.42 + 0.42 * qNorm;
    return Math.max(512, Math.round(size * base));
  }
  if (out === 'jpg' || out === 'jpeg') {
    const base = fromUncompressed ? 0.2 + 0.44 * qNorm : 0.48 + 0.46 * qNorm;
    return Math.max(512, Math.round(size * base));
  }
  if (out === 'png') {
    const base = srcExt === 'png' ? 0.62 + 0.34 * qNorm : 1.15 + 0.35 * qNorm;
    return Math.max(512, Math.round(size * base));
  }
  if (out === 'ico') {
    return Math.min(size, Math.max(4096, Math.round(16384 + 28000 * qNorm)));
  }
  if (out === 'bmp') {
    return Math.round(size * (srcExt === 'bmp' ? 1 : 2.6));
  }
  if (out === 'pdf') {
    const base = fromUncompressed ? 0.28 + 0.44 * qNorm : 0.56 + 0.42 * qNorm;
    return Math.max(2048, Math.round(size * base) + 2800);
  }
  return Math.max(512, Math.round(size * (0.55 + 0.4 * qNorm)));
}

async function loadDrawableImage(file) {
  if (typeof createImageBitmap === 'function') {
    const bitmap = await createImageBitmap(file);
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      cleanup: () => bitmap.close?.(),
    };
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    return {
      source: img,
      width: img.naturalWidth || img.width,
      height: img.naturalHeight || img.height,
      cleanup: () => URL.revokeObjectURL(url),
    };
  } catch (err) {
    URL.revokeObjectURL(url);
    throw err;
  }
}

async function estimateImageViaCanvas(file, srcExt, targetFormat, quality, maxWidth, maxHeight) {
  const effectiveOut = targetFormat === 'same' ? srcExt : targetFormat;
  const mimeMap = {
    webp: 'image/webp',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
  };
  const mime = mimeMap[effectiveOut];

  if (
    !mime ||
    !BROWSER_PREVIEWABLE_IMAGES.has(srcExt) ||
    typeof document === 'undefined'
  ) {
    return estimateImageOutputBytesHeuristic(file.size, srcExt, effectiveOut, quality);
  }

  let drawable = null;
  try {
    drawable = await loadDrawableImage(file);
    let targetW = drawable.width;
    let targetH = drawable.height;
    const mw = Number(maxWidth) > 0 ? Number(maxWidth) : 0;
    const mh = Number(maxHeight) > 0 ? Number(maxHeight) : 0;

    if (mw > 0 && targetW > mw) {
      targetH = Math.max(1, Math.round((targetH * mw) / targetW));
      targetW = mw;
    }
    if (mh > 0 && targetH > mh) {
      targetW = Math.max(1, Math.round((targetW * mh) / targetH));
      targetH = mh;
    }

    const maxSampleEdge = 1024;
    let sampleW = targetW;
    let sampleH = targetH;
    if (sampleW > maxSampleEdge || sampleH > maxSampleEdge) {
      const ratio = Math.min(maxSampleEdge / sampleW, maxSampleEdge / sampleH);
      sampleW = Math.max(1, Math.round(sampleW * ratio));
      sampleH = Math.max(1, Math.round(sampleH * ratio));
    }

    const canvas = document.createElement('canvas');
    canvas.width = sampleW;
    canvas.height = sampleH;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return estimateImageOutputBytesHeuristic(file.size, srcExt, effectiveOut, quality);
    }

    if (mime === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, sampleW, sampleH);
    }
    ctx.drawImage(drawable.source, 0, 0, sampleW, sampleH);

    const blob = await new Promise((resolve) => {
      canvas.toBlob(resolve, mime, Math.max(0.1, Math.min(1, Number(quality || 80) / 100)));
    });
    if (!blob || !blob.size) {
      return estimateImageOutputBytesHeuristic(file.size, srcExt, effectiveOut, quality);
    }

    const areaScale =
      sampleW === targetW && sampleH === targetH
        ? 1
        : Math.pow((targetW * targetH) / (sampleW * sampleH), 0.88);
    let estimated = Math.round(blob.size * areaScale);

    // Canvas PNG encode ignores quality parameter; reflect expected compression curve gently
    if (mime === 'image/png' && quality < 100) {
      const qNorm = Math.max(0, Math.min(1, (Number(quality) - 10) / 90));
      estimated = Math.round(estimated * (0.64 + 0.36 * qNorm));
    }

    return Math.max(256, estimated);
  } catch {
    return estimateImageOutputBytesHeuristic(file.size, srcExt, effectiveOut, quality);
  } finally {
    drawable?.cleanup?.();
  }
}

function SingleFileSpotlight({
  item,
  lang,
  t,
  isDesktopShell,
  isCompact,
  onCompare,
  onRemove,
}) {
  const [imgError, setImgError] = useState(false);
  const [dimsState, setDimsState] = useState(null);
  const [textPreviewState, setTextPreviewState] = useState(null);

  const isLocked = Boolean(item.requiredEngine);
  const isUnsupported = !item.category && !isLocked;
  const effectiveCategory = item.category || item.lockedCategory;
  const isPreviewableImage =
    Boolean(item.previewUrl) && !imgError && BROWSER_PREVIEWABLE_IMAGES.has(item.ext);
  const isTextPreviewable = !isPreviewableImage && TEXT_PREVIEW_EXTS.has(item.ext);
  const showCheckerboard = TRANSPARENT_IMAGE_EXTS.has(item.ext);

  useEffect(() => {
    if (!isTextPreviewable || !item.file) return undefined;
    let cancelled = false;
    item.file
      .slice(0, 2800)
      .text()
      .then((content) => {
        if (cancelled) return;
        const normalized = content.replace(/\r\n/g, '\n');
        const allLines = normalized.split('\n');
        const previewLines = allLines.slice(0, 8).join('\n');
        setTextPreviewState({
          id: item.id,
          snippet: previewLines,
          lineCount: allLines.length,
          truncated: item.file.size > 2800 || allLines.length > 8,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isTextPreviewable, item.id, item.file]);

  const activeDims = dimsState && dimsState.id === item.id ? dimsState : null;
  const activeTextPreview =
    textPreviewState && textPreviewState.id === item.id ? textPreviewState : null;
  const ratioLabel = activeDims
    ? computeAspectRatioLabel(activeDims.width, activeDims.height)
    : '';

  return (
    <motion.div
      key="single-file-spotlight"
      id="single-file-preview"
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.18 }}
      className="flex min-h-0 flex-1 flex-col overflow-hidden"
    >
      {/* Barre compacte du fichier unique */}
      <div
        className={`flex shrink-0 items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-3.5 ${
          isCompact ? 'py-2' : 'py-2.5'
        }`}
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <FilePreviewThumb item={item} onCompare={onCompare} compact={isCompact} />
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-[var(--text-primary)] sm:text-[13px]">
              {item.file.name}
            </p>
            <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              {formatFileSize(item.file.size, lang)}
              {activeDims ? ` · ${activeDims.width} × ${activeDims.height} px` : ''}
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
              isUnsupported
                ? 'bg-red-500/15 text-red-500'
                : isLocked
                  ? ''
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
            }`}
            style={
              isLocked
                ? { backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }
                : undefined
            }
          >
            {isLocked && <Lock className="h-2.5 w-2.5" />}
            .{item.ext || '?'}
          </span>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            aria-label={t('converter.removeFile', { name: item.file.name })}
            className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Zone centrale d'aperçu riche occupant harmonieusement l'espace disponible */}
      <div
        className={`relative flex min-h-0 flex-1 flex-col items-center justify-center overflow-hidden ${
          isCompact ? 'p-3' : 'p-4'
        }`}
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            background:
              'radial-gradient(60% 60% at 50% 45%, color-mix(in srgb, var(--accent) 9%, transparent), transparent 72%)',
          }}
        />

        {isPreviewableImage ? (
          <div className="relative z-10 flex h-full w-full min-h-0 flex-col items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => onCompare?.(item.id)}
              title={t('converter.compareButton')}
              className={`group relative flex min-h-0 max-w-full flex-1 items-center justify-center overflow-hidden rounded-xl border border-[var(--border-hover)] shadow-[0_12px_32px_-16px_rgba(0,0,0,0.45)] transition-all hover:border-[var(--accent-ring)] ${
                showCheckerboard ? 'sift-checkerboard' : 'bg-[var(--bg-app)]'
              } ${isDesktopShell ? 'max-h-full' : 'max-h-[210px]'}`}
            >
              <img
                src={item.previewUrl}
                alt={item.file.name}
                onError={() => setImgError(true)}
                onLoad={(e) => {
                  const w = e.currentTarget.naturalWidth;
                  const h = e.currentTarget.naturalHeight;
                  if (w > 0 && h > 0) {
                    setDimsState({ id: item.id, width: w, height: h });
                  }
                }}
                className="max-h-full max-w-full object-contain p-2 transition-transform duration-200 group-hover:scale-[1.015]"
              />
            </button>

            {/* Métadonnées de l'image en badges nets tabular-nums */}
            <div className="flex shrink-0 flex-wrap items-center justify-center gap-1.5 font-mono text-[11px] tabular-nums">
              {activeDims && (
                <span
                  id="single-preview-dimensions"
                  className="sift-inset-highlight rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-semibold text-[var(--text-primary)]"
                >
                  {activeDims.width} × {activeDims.height} px
                </span>
              )}
              {ratioLabel && (
                <span className="sift-inset-highlight rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[var(--text-secondary)]">
                  {t('converter.previewRatioLabel')} {ratioLabel}
                </span>
              )}
              <span className="sift-inset-highlight rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[var(--text-secondary)]">
                {formatFileSize(item.file.size, lang)}
              </span>
              {showCheckerboard && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1 font-sans text-[10px] font-medium text-[var(--text-muted)]">
                  <span className="sift-checkerboard h-2.5 w-2.5 rounded-xs border border-[var(--border-hover)]" />
                  <span>{t('converter.previewTransparencyHint')}</span>
                </span>
              )}
            </div>
          </div>
        ) : isTextPreviewable ? (
          <div className="relative z-10 flex w-full max-w-lg flex-col gap-2.5">
            <div className="sift-inset-highlight relative overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-card)]/70 px-3 py-1.5 text-[10px]">
                <span className="font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                  {t('converter.previewTextExcerpt')}
                </span>
                <span className="font-mono font-semibold text-[var(--text-secondary)] tabular-nums">
                  .{item.ext.toUpperCase()}
                  {activeTextPreview
                    ? ` · ${t('converter.previewLinesCount', {
                        count: activeTextPreview.lineCount,
                      })}`
                    : ''}
                </span>
              </div>
              <pre className="max-h-[156px] overflow-hidden whitespace-pre-wrap break-words px-3.5 py-2.5 font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">
                {activeTextPreview?.snippet || '…'}
              </pre>
              {activeTextPreview?.truncated && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-8 bg-gradient-to-t from-[var(--bg-app)] to-transparent"
                />
              )}
            </div>
            <div className="flex flex-wrap items-center justify-center gap-1.5 font-mono text-[11px] tabular-nums">
              <span className="sift-inset-highlight rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-semibold uppercase text-[var(--text-primary)]">
                .{item.ext}
              </span>
              <span className="sift-inset-highlight rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-[var(--text-secondary)]">
                {formatFileSize(item.file.size, lang)}
              </span>
            </div>
          </div>
        ) : (
          <div className="relative z-10 flex flex-col items-center justify-center gap-3 text-center">
            <div
              className="sift-elevated flex h-16 w-16 items-center justify-center rounded-2xl border border-[var(--accent-ring)]"
              style={{
                background:
                  'linear-gradient(145deg, var(--accent-soft), rgba(255,255,255,0.03))',
                color: 'var(--accent)',
              }}
            >
              {effectiveCategory === 'image' ? (
                <FileImage className="h-7 w-7" />
              ) : effectiveCategory === 'data' ? (
                <Database className="h-7 w-7" />
              ) : effectiveCategory === 'audio' ? (
                <Music className="h-7 w-7" />
              ) : effectiveCategory === 'video' ? (
                <Film className="h-7 w-7" />
              ) : (
                <FileText className="h-7 w-7" />
              )}
            </div>
            <div className="max-w-xs space-y-1">
              <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                {item.file.name}
              </p>
              <div className="flex flex-wrap items-center justify-center gap-1.5 font-mono text-[11px] tabular-nums">
                <span className="sift-inset-highlight rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 font-semibold uppercase text-[var(--text-primary)]">
                  .{item.ext || '?'}
                </span>
                <span className="sift-inset-highlight rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 text-[var(--text-secondary)]">
                  {formatFileSize(item.file.size, lang)}
                </span>
                {effectiveCategory && (
                  <span className="sift-inset-highlight rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-0.5 font-sans text-[11px] text-[var(--text-muted)]">
                    {t(`converter.categories.${effectiveCategory}`)}
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default function ConverterSection({
  shellMode = 'web',
  apiOnline,
  formatsRefreshKey = 0,
  onOpenEngines,
  onRetryHealth,
  onNotify,
  onConversionSuccess,
  onConvertingChange,
  onCliFilesFocus,
}) {
  const isDesktopShell = shellMode === 'desktop';
  const { lang, t } = useLanguage();
  const { preferences, isCompact, reducedMotion } = usePreferences();
  const fileInputRef = useRef(null);
  const dropzoneRef = useRef(null);
  const filesRef = useRef([]);
  const lastResultUrlRef = useRef(null);
  const dragCounterRef = useRef(0);

  const [formatsData, setFormatsData] = useState(FALLBACK_FORMATS);
  const [presets, setPresets] = useState([]);
  const [presetsLoading, setPresetsLoading] = useState(true);

  const [files, setFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [windowDragOver, setWindowDragOver] = useState(false);
  const [formatCategoryTab, setFormatCategoryTab] = useState('image');
  const [targetFormat, setTargetFormat] = useState('webp');
  const [quality, setQuality] = useState(() => preferences.defaultQuality ?? 80);
  const [asZip, setAsZip] = useState(false);
  const [mergePdf, setMergePdf] = useState(false);

  // Options avancées (accordéon repliable fermé par défaut)
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [maxWidth, setMaxWidth] = useState('');
  const [maxHeight, setMaxHeight] = useState('');
  const [stripMetadata, setStripMetadata] = useState(true);
  const [renamePattern, setRenamePattern] = useState('');

  const [activePresetId, setActivePresetId] = useState(null);
  const [converting, setConverting] = useState(false);
  const [convertProgress, setConvertProgress] = useState(0);
  const [convertError, setConvertError] = useState('');
  const [lastResult, setLastResult] = useState(null);
  const [readyPulseKey, setReadyPulseKey] = useState(0);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState(null);

  // Comparateur Avant / Après
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareFileId, setCompareFileId] = useState('');

  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    onConvertingChange?.(converting);
  }, [converting, onConvertingChange]);

  useEffect(() => {
    return () => {
      for (const item of filesRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      if (lastResultUrlRef.current) {
        URL.revokeObjectURL(lastResultUrlRef.current);
      }
    };
  }, []);

  // Barre de progression fluide intégrée pendant la conversion
  useEffect(() => {
    if (!converting) return undefined;
    const interval = setInterval(() => {
      setConvertProgress((prev) => {
        if (prev >= 92) return prev;
        const step = prev < 50 ? 12 : prev < 78 ? 6 : 2;
        return Math.min(92, prev + step);
      });
    }, 170);
    return () => clearInterval(interval);
  }, [converting]);

  const loadBackendData = useCallback(async () => {
    setPresetsLoading(true);
    try {
      const [fetchedFormats, fetchedPresets] = await Promise.all([
        api.getFormats(),
        api.getPresets(),
      ]);
      if (fetchedFormats?.categories && fetchedFormats?.conversions) {
        setFormatsData(fetchedFormats);
      }
      if (Array.isArray(fetchedPresets)) {
        setPresets(fetchedPresets);
      }
    } catch {
      // Garde FALLBACK_FORMATS si l'API est temporairement hors ligne
    } finally {
      setPresetsLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.getFormats(), api.getPresets()])
      .then(([fetchedFormats, fetchedPresets]) => {
        if (cancelled) return;
        if (fetchedFormats?.categories && fetchedFormats?.conversions) {
          setFormatsData(fetchedFormats);
        }
        if (Array.isArray(fetchedPresets)) {
          setPresets(fetchedPresets);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setPresetsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    if (formatsRefreshKey === 0) return undefined;
    let cancelled = false;

    api
      .getFormats()
      .then((fetchedFormats) => {
        if (!cancelled && fetchedFormats?.categories && fetchedFormats?.conversions) {
          setFormatsData(fetchedFormats);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [formatsRefreshKey]);

  const categoryList = useMemo(
    () => Object.values(formatsData.categories || {}),
    [formatsData],
  );

  const ffmpegUnlocked = useMemo(() => {
    return Boolean(
      formatsData.categories?.audio ||
        formatsData.categories?.video ||
        formatsData.requiredEngines?.ffmpeg?.installed,
    );
  }, [formatsData]);

  const mediaOutputs = useMemo(() => {
    const audioOut = formatsData.categories?.audio?.outputs || [];
    const videoOut = formatsData.categories?.video?.outputs || [];
    const combined = Array.from(new Set([...videoOut, ...audioOut]));
    return combined.length > 0 ? combined : MEDIA_PREVIEW_FORMATS;
  }, [formatsData]);

  const segmentedTabs = useMemo(
    () => [
      { id: 'image', label: t('converter.categories.image'), icon: FileImage },
      { id: 'document', label: t('converter.categories.document'), icon: FileText },
      { id: 'data', label: t('converter.categories.data'), icon: Database },
      { id: 'media', label: t('converter.categories.media'), icon: Film },
    ],
    [t],
  );

  const activeCategoryOutputs = useMemo(() => {
    if (formatCategoryTab === 'media') {
      return ffmpegUnlocked ? mediaOutputs : [];
    }
    const found = categoryList.find((c) => c.id === formatCategoryTab);
    return found ? Array.from(new Set(found.outputs || [])) : [];
  }, [categoryList, formatCategoryTab, ffmpegUnlocked, mediaOutputs]);

  const allOutputFormats = useMemo(() => {
    return Array.from(new Set(categoryList.flatMap((cat) => cat.outputs || [])));
  }, [categoryList]);

  const lockedFfmpegInputs = useMemo(() => {
    const req = formatsData.requiredEngines?.ffmpeg;
    if (!req || req.installed) return [];
    return Array.isArray(req.inputs) ? req.inputs : [];
  }, [formatsData]);

  const allAcceptedInputs = useMemo(() => {
    const activeExts = Object.keys(formatsData.conversions || {});
    const allExts = Array.from(new Set([...activeExts, ...lockedFfmpegInputs]));
    return allExts.map((ext) => `.${ext}`).join(',');
  }, [formatsData, lockedFfmpegInputs]);

  const sameFormatInputs = useMemo(
    () =>
      formatsData.capabilities?.sameFormatCompression ||
      FALLBACK_FORMATS.capabilities.sameFormatCompression,
    [formatsData],
  );

  const pdfMergeInputs = useMemo(
    () =>
      formatsData.capabilities?.pdfMergeInputs || FALLBACK_FORMATS.capabilities.pdfMergeInputs,
    [formatsData],
  );

  const getCategoryForExt = useCallback(
    (ext) => {
      for (const cat of Object.values(formatsData.categories || {})) {
        if (cat.inputs?.includes(ext)) return cat.id;
      }
      return null;
    },
    [formatsData],
  );

  const getLockedCategoryForExt = useCallback(
    (ext) => {
      for (const cat of Object.values(formatsData.lockedFormats || {})) {
        if (cat.inputs?.includes(ext)) return cat.id;
      }
      return null;
    },
    [formatsData],
  );

  const analysis = useMemo(() => {
    if (files.length === 0) {
      return {
        enrichedFiles: [],
        lockedEngineFiles: [],
        unsupportedFiles: [],
        categories: [],
        compatibleOutputs: [],
        canUseSameFormat: false,
        allMergeableForPdf: false,
        hasConflict: false,
        imageFiles: [],
        totalInputBytes: 0,
      };
    }

    const enrichedFiles = files.map((item) => {
      const ext = getFileExtension(item.file.name);
      const category = getCategoryForExt(ext);
      const lockedCategory = !category ? getLockedCategoryForExt(ext) : null;
      const requiredEngine =
        !category && (lockedCategory || lockedFfmpegInputs.includes(ext)) ? 'ffmpeg' : null;
      const outputs = formatsData.conversions?.[ext] ?? [];
      return {
        ...item,
        ext,
        category,
        lockedCategory,
        requiredEngine,
        outputs,
      };
    });

    const totalInputBytes = enrichedFiles.reduce((acc, f) => acc + Number(f.file?.size || 0), 0);
    const lockedEngineFiles = enrichedFiles.filter((f) => Boolean(f.requiredEngine));
    const unsupportedFiles = enrichedFiles.filter((f) => !f.category && !f.requiredEngine);
    const categories = Array.from(
      new Set(enrichedFiles.map((f) => f.category).filter(Boolean)),
    );
    const imageFiles = enrichedFiles.filter((f) => f.category === 'image');

    if (unsupportedFiles.length > 0 || lockedEngineFiles.length > 0) {
      return {
        enrichedFiles,
        lockedEngineFiles,
        unsupportedFiles,
        categories,
        compatibleOutputs: [],
        canUseSameFormat: false,
        allMergeableForPdf: false,
        hasConflict: false,
        imageFiles,
        totalInputBytes,
      };
    }

    let intersection = [...enrichedFiles[0].outputs];
    for (let i = 1; i < enrichedFiles.length; i += 1) {
      const nextSet = new Set(enrichedFiles[i].outputs);
      intersection = intersection.filter((fmt) => nextSet.has(fmt));
    }

    const canUseSameFormat = enrichedFiles.every((f) => sameFormatInputs.includes(f.ext));
    const allMergeableForPdf = enrichedFiles.every((f) => pdfMergeInputs.includes(f.ext));
    const hasConflict = intersection.length === 0 && !canUseSameFormat;

    return {
      enrichedFiles,
      lockedEngineFiles,
      unsupportedFiles,
      categories,
      compatibleOutputs: intersection,
      canUseSameFormat,
      allMergeableForPdf,
      hasConflict,
      imageFiles,
      totalInputBytes,
    };
  }, [
    files,
    formatsData,
    getCategoryForExt,
    getLockedCategoryForExt,
    lockedFfmpegInputs,
    sameFormatInputs,
    pdfMergeInputs,
  ]);

  const activeTargetFormat = useMemo(() => {
    if (files.length === 0) return targetFormat || 'webp';
    if (targetFormat === 'same' && analysis.canUseSameFormat) return 'same';
    if (analysis.compatibleOutputs.includes(targetFormat)) return targetFormat;
    if (analysis.compatibleOutputs.length > 0) {
      const firstExt = analysis.enrichedFiles[0]?.ext;
      return (
        analysis.compatibleOutputs.find((fmt) => fmt !== firstExt) ||
        analysis.compatibleOutputs[0]
      );
    }
    if (analysis.canUseSameFormat) return 'same';
    return '';
  }, [
    files.length,
    analysis.compatibleOutputs,
    analysis.canUseSameFormat,
    analysis.enrichedFiles,
    targetFormat,
  ]);

  const isPdfOutput =
    activeTargetFormat === 'pdf' ||
    (activeTargetFormat === 'same' &&
      analysis.enrichedFiles.length > 0 &&
      analysis.enrichedFiles.every((f) => f.ext === 'pdf'));

  const showMergePdf = files.length > 1 && analysis.allMergeableForPdf && isPdfOutput;
  const effectiveMergePdf = showMergePdf && mergePdf;
  const autoZipNotice = files.length > 1 && !effectiveMergePdf;
  const willZip = asZip || autoZipNotice;

  const hasCustomAdvanced =
    Boolean(maxWidth.trim()) ||
    Boolean(maxHeight.trim()) ||
    Boolean(renamePattern.trim());

  const renamePreviewFilename = useMemo(() => {
    const sampleFile = analysis.enrichedFiles[0];
    const sampleName = sampleFile?.file?.name || 'photo.png';
    const sampleBase = sampleName.replace(/\.[^.]+$/, '') || 'photo';
    const sampleExt = sampleFile?.ext || 'png';
    const outExt =
      activeTargetFormat === 'same'
        ? sampleExt === 'yml'
          ? 'yaml'
          : sampleExt
        : activeTargetFormat || 'webp';

    if (!renamePattern.trim()) {
      return `${sanitizePreviewSegment(sampleBase, 'photo')}.${outExt}`;
    }

    const expanded = renamePattern
      .trim()
      .replaceAll('{name}', sanitizePreviewSegment(sampleBase, 'photo'))
      .replaceAll('{date}', formatTodayDate())
      .replaceAll('{index}', '1');

    return `${sanitizePreviewSegment(expanded, sampleBase)}.${outExt}`;
  }, [analysis.enrichedFiles, activeTargetFormat, renamePattern]);

  const addFiles = useCallback((fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;
    setConvertError('');
    setLastResult(null);

    setFiles((prev) => {
      const wasEmpty = prev.length === 0;
      const next = [...prev];
      for (const file of incoming) {
        const key = `${file.name}-${file.size}-${file.lastModified}`;
        const alreadyExists = next.some((item) => item.id === key);
        if (!alreadyExists && next.length < 50) {
          const ext = getFileExtension(file.name);
          const previewUrl = BROWSER_PREVIEWABLE_IMAGES.has(ext)
            ? URL.createObjectURL(file)
            : null;
          next.push({ id: key, file, previewUrl });
        }
      }
      if (wasEmpty && next.length > 0) {
        setReadyPulseKey((k) => k + 1);
      }
      return next;
    });
  }, []);

  // Collage presse-papiers réel (Ctrl+V) : images / captures d'écran ou fichiers copiés
  useEffect(() => {
    const handlePaste = (event) => {
      if (isEditableElement(event.target)) return;
      const clipboardData = event.clipboardData;
      if (!clipboardData) return;

      const pastedFiles = [];
      if (clipboardData.files && clipboardData.files.length > 0) {
        for (const f of Array.from(clipboardData.files)) {
          if (f.name && f.name.includes('.')) {
            pastedFiles.push(f);
          } else {
            const ext = (f.type?.split('/')[1] || 'png').replace('jpeg', 'jpg');
            pastedFiles.push(
              new File([f], `capture_${formatPasteTimestamp()}.${ext}`, {
                type: f.type || 'image/png',
                lastModified: Date.now(),
              }),
            );
          }
        }
      } else if (clipboardData.items && clipboardData.items.length > 0) {
        for (const item of Array.from(clipboardData.items)) {
          if (item.kind === 'file') {
            const blob = item.getAsFile();
            if (blob) {
              const ext = (blob.type?.split('/')[1] || 'png').replace('jpeg', 'jpg');
              const name =
                blob.name && blob.name.includes('.')
                  ? blob.name
                  : `capture_${formatPasteTimestamp()}.${ext}`;
              pastedFiles.push(
                new File([blob], name, {
                  type: blob.type || 'image/png',
                  lastModified: Date.now(),
                }),
              );
            }
          }
        }
      }

      if (pastedFiles.length > 0) {
        event.preventDefault();
        addFiles(pastedFiles);
        onNotify?.({
          type: 'success',
          message:
            pastedFiles.length === 1
              ? t('converter.pastedOneToast', { name: pastedFiles[0].name })
              : t('converter.pastedManyToast', { count: pastedFiles.length }),
        });
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [addFiles, onNotify, t]);

  // Overlay drag-and-drop plein écran en mode Desktop Studio
  useEffect(() => {
    if (!isDesktopShell) return undefined;

    const hasFiles = (e) =>
      e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');

    const handleDragEnter = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current += 1;
      setWindowDragOver(true);
    };

    const handleDragOver = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
    };

    const handleDragLeave = (e) => {
      if (!hasFiles(e)) return;
      dragCounterRef.current = Math.max(0, dragCounterRef.current - 1);
      if (dragCounterRef.current === 0) {
        setWindowDragOver(false);
      }
    };

    const handleWindowDrop = (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragCounterRef.current = 0;
      setWindowDragOver(false);
      setIsDragging(false);
      if (e.dataTransfer?.files?.length) {
        addFiles(e.dataTransfer.files);
      }
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleWindowDrop);
    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleWindowDrop);
    };
  }, [isDesktopShell, addFiles]);

  // Chargement automatique des fichiers transmis par le clic-droit Windows (Tauri Desktop ++)
  useEffect(() => {
    if (!isTauriDesktop()) return undefined;
    let cancelled = false;

    const ingestCliPaths = async (paths) => {
      if (!Array.isArray(paths) || paths.length === 0) return;
      const loadedFiles = [];

      for (const filePath of paths) {
        try {
          const payload = await readCliFile(filePath);
          if (payload?.name && Array.isArray(payload.bytes)) {
            const bytes = new Uint8Array(payload.bytes);
            loadedFiles.push(new File([bytes], payload.name));
          }
        } catch {
          if (!cancelled) {
            onNotify?.({ type: 'error', message: t('desktop.cliFileError') });
          }
        }
      }

      if (!cancelled && loadedFiles.length > 0) {
        addFiles(loadedFiles);
        onCliFilesFocus?.();
        if (!isDesktopShell) {
          document.getElementById('converter')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
          });
        }
        onNotify?.({
          type: 'info',
          message: t('desktop.cliFilesLoaded', { count: loadedFiles.length }),
        });
      }
    };

    getPendingCliFiles()
      .then((pending) => {
        if (!cancelled && pending.length > 0) {
          ingestCliPaths(pending);
        }
      })
      .catch(() => {});

    const unlisten = onOpenFiles((incomingPaths) => {
      if (!cancelled) {
        ingestCliPaths(incomingPaths);
      }
    });

    return () => {
      cancelled = true;
      unlisten();
    };
  }, [addFiles, isDesktopShell, onCliFilesFocus, onNotify, t]);

  const removeFile = (id) => {
    setConvertError('');
    setLastResult(null);
    setFiles((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target?.previewUrl) {
        URL.revokeObjectURL(target.previewUrl);
      }
      return prev.filter((item) => item.id !== id);
    });
  };

  const clearFiles = () => {
    setConvertError('');
    setLastResult(null);
    if (lastResultUrlRef.current) {
      URL.revokeObjectURL(lastResultUrlRef.current);
      lastResultUrlRef.current = null;
    }
    setFiles((prev) => {
      for (const item of prev) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
      return [];
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    dragCounterRef.current = 0;
    setWindowDragOver(false);
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
  };

  const handleDropzoneMouseMove = (e) => {
    const el = dropzoneRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty('--mx', `${Math.round(e.clientX - rect.left)}px`);
    el.style.setProperty('--my', `${Math.round(e.clientY - rect.top)}px`);
  };

  const insertRenameToken = (token) => {
    setRenamePattern((prev) => {
      if (!prev.trim()) return token;
      const needsSeparator = !prev.endsWith('_') && !prev.endsWith('-');
      return `${prev}${needsSeparator ? '_' : ''}${token}`;
    });
  };

  const handleApplyPreset = (preset, isStarter = false) => {
    setActivePresetId(preset.id);
    setQuality(Number(preset.quality ?? 80));
    setAsZip(Boolean(preset.as_zip));
    if (preset.merge_pdf !== undefined) {
      setMergePdf(Boolean(preset.merge_pdf));
    }

    const label = isStarter
      ? t(`converter.starterPresets.${preset.starterKey}`)
      : preset.name;

    const compatible =
      files.length === 0 ||
      (preset.target_format === 'same' && analysis.canUseSameFormat) ||
      analysis.compatibleOutputs.includes(preset.target_format);

    if (compatible) {
      setTargetFormat(preset.target_format);
      onNotify?.({
        type: 'info',
        message: t('converter.presetApplied', { name: label }),
      });
    } else {
      onNotify?.({
        type: 'error',
        message: t('converter.presetIncompatible', {
          name: label,
          quality: preset.quality,
          format:
            preset.target_format === 'same'
              ? t('presets.sameFormatBadge')
              : preset.target_format.toUpperCase(),
        }),
      });
    }
  };

  const handleSavePreset = async (payload) => {
    if (editingPreset) {
      const updated = await api.updatePreset(editingPreset.id, payload);
      setPresets((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
      onNotify?.({
        type: 'success',
        message: t('presets.updatedToast', { name: updated.name }),
      });
    } else {
      const created = await api.createPreset(payload);
      setPresets((prev) => [created, ...prev]);
      onNotify?.({
        type: 'success',
        message: t('presets.createdToast', { name: created.name }),
      });
    }
  };

  const handleDeletePreset = async (id) => {
    try {
      await api.deletePreset(id);
      setPresets((prev) => prev.filter((p) => p.id !== id));
      if (activePresetId === id) setActivePresetId(null);
      onNotify?.({ type: 'success', message: t('presets.deletedToast') });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    }
  };

  const triggerDownloadUrl = (url, filename) => {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  };

  const canConvert =
    files.length > 0 &&
    Boolean(activeTargetFormat) &&
    analysis.lockedEngineFiles.length === 0 &&
    analysis.unsupportedFiles.length === 0 &&
    !analysis.hasConflict &&
    !converting;

  const handleConvert = useCallback(async () => {
    if (!canConvert) return;

    const inputBytesSnapshot = analysis.totalInputBytes;
    const countSnapshot = files.length;

    setConverting(true);
    setConvertProgress(14);
    setConvertError('');
    setLastResult(null);
    if (lastResultUrlRef.current) {
      URL.revokeObjectURL(lastResultUrlRef.current);
      lastResultUrlRef.current = null;
    }

    try {
      const { blob, filename } = await api.convertFiles({
        files: files.map((item) => item.file),
        targetFormat: activeTargetFormat,
        quality,
        asZip,
        mergePdf: effectiveMergePdf,
        maxWidth: maxWidth.trim() || undefined,
        maxHeight: maxHeight.trim() || undefined,
        stripMetadata,
        renamePattern: renamePattern.trim() || undefined,
      });

      setConvertProgress(100);
      const downloadUrl = URL.createObjectURL(blob);
      lastResultUrlRef.current = downloadUrl;

      let finalFilename = filename;
      let savedPath = '';
      let savedDir = '';

      if (isDesktopShell && hasTauriRuntime() && preferences.defaultOutputDir) {
        try {
          const saved = await saveConvertedFile(preferences.defaultOutputDir, filename, blob);
          if (saved?.savedPath) {
            finalFilename = saved.savedName || filename;
            savedPath = saved.savedPath;
            savedDir = saved.dirPath || preferences.defaultOutputDir;
            if (preferences.postConvertAction === 'open_folder') {
              openFolder(savedDir).catch(() => {});
            }
          } else {
            triggerDownloadUrl(downloadUrl, filename);
          }
        } catch {
          triggerDownloadUrl(downloadUrl, filename);
        }
      } else {
        triggerDownloadUrl(downloadUrl, filename);
      }

      const savedBytes = Math.max(0, inputBytesSnapshot - blob.size);
      const savedPercent =
        inputBytesSnapshot > 0
          ? Number(((savedBytes / inputBytesSnapshot) * 100).toFixed(1))
          : 0;

      setLastResult({
        filename: finalFilename,
        size: blob.size,
        originalSize: inputBytesSnapshot,
        savedBytes,
        savedPercent,
        count: countSnapshot,
        downloadUrl,
        savedPath,
        savedDir,
      });

      onConversionSuccess?.();
      onNotify?.({
        type: 'success',
        message: savedPath
          ? t('converter.successSavedToFolder', { filename: finalFilename })
          : t('converter.successDownload', { filename: finalFilename }),
      });

      if (isDesktopShell && hasTauriRuntime() && preferences.nativeNotifications) {
        notifyNative({
          title: t('converter.nativeNotifyTitle'),
          body:
            savedBytes > 0
              ? t('converter.nativeNotifyBodySaved', {
                  filename: finalFilename,
                  saved: formatFileSize(savedBytes, lang),
                })
              : t('converter.nativeNotifyBodyDone', {
                  filename: finalFilename,
                  size: formatFileSize(blob.size, lang),
                }),
          onlyWhenBackground: !preferences.notifyAlways,
        }).catch(() => {});
      }
    } catch (err) {
      if (err?.code === 'ENGINE_REQUIRED' && err?.engine === 'ffmpeg') {
        onOpenEngines?.();
      }
      const friendlyMsg = localizeApiError(err.message, lang, t);
      setConvertError(friendlyMsg);
      onNotify?.({
        type: 'error',
        message: friendlyMsg,
      });
    } finally {
      setConverting(false);
    }
  }, [
    canConvert,
    analysis.totalInputBytes,
    files,
    activeTargetFormat,
    quality,
    asZip,
    effectiveMergePdf,
    maxWidth,
    maxHeight,
    stripMetadata,
    renamePattern,
    isDesktopShell,
    preferences.defaultOutputDir,
    preferences.postConvertAction,
    preferences.nativeNotifications,
    preferences.notifyAlways,
    onConversionSuccess,
    onNotify,
    onOpenEngines,
    lang,
    t,
  ]);

  // Raccourcis clavier Studio : Ctrl+O (Desktop) & Ctrl+Enter (convertir)
  useEffect(() => {
    const handleShortcuts = (event) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      if (isEditableElement(event.target)) return;
      const key = event.key.toLowerCase();
      if (isDesktopShell && key === 'o') {
        event.preventDefault();
        fileInputRef.current?.click();
      } else if (event.key === 'Enter' && canConvert) {
        event.preventDefault();
        handleConvert();
      }
    };
    window.addEventListener('keydown', handleShortcuts);
    return () => window.removeEventListener('keydown', handleShortcuts);
  }, [isDesktopShell, canConvert, handleConvert]);

  const openComparator = (fileId) => {
    if (analysis.imageFiles.length === 0) return;
    setCompareFileId(fileId || analysis.imageFiles[0].id);
    setCompareOpen(true);
  };

  // Estimation indicative débouncée du poids de sortie pour les images chargées
  const [estimateState, setEstimateState] = useState(null);
  const estimateSignature = useMemo(() => {
    if (
      analysis.imageFiles.length === 0 ||
      !activeTargetFormat ||
      analysis.hasConflict ||
      analysis.unsupportedFiles.length > 0 ||
      analysis.lockedEngineFiles.length > 0
    ) {
      return '';
    }
    const ids = analysis.imageFiles.map((f) => f.id).join(',');
    return `${ids}|${activeTargetFormat}|${quality}|${maxWidth.trim()}|${maxHeight.trim()}|${willZip ? 1 : 0}`;
  }, [
    analysis.imageFiles,
    analysis.hasConflict,
    analysis.unsupportedFiles.length,
    analysis.lockedEngineFiles.length,
    activeTargetFormat,
    quality,
    maxWidth,
    maxHeight,
    willZip,
  ]);

  useEffect(() => {
    if (!estimateSignature || analysis.imageFiles.length === 0) return undefined;
    let cancelled = false;
    const timer = setTimeout(async () => {
      const sampleItem = analysis.imageFiles[0];
      const estimatedSingle = await estimateImageViaCanvas(
        sampleItem.file,
        sampleItem.ext,
        activeTargetFormat,
        quality,
        maxWidth.trim(),
        maxHeight.trim(),
      );
      if (cancelled || !estimatedSingle) return;

      let totalEstimated = estimatedSingle;
      if (analysis.imageFiles.length > 1 && sampleItem.file.size > 0) {
        const ratio = estimatedSingle / sampleItem.file.size;
        totalEstimated = Math.max(
          512,
          Math.round(analysis.totalInputBytes * ratio) + (willZip ? 512 : 0),
        );
      } else if (willZip) {
        totalEstimated += 256;
      }

      setEstimateState({
        key: estimateSignature,
        bytes: totalEstimated,
      });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    estimateSignature,
    analysis.imageFiles,
    analysis.totalInputBytes,
    activeTargetFormat,
    quality,
    maxWidth,
    maxHeight,
    willZip,
  ]);

  const activeEstimatedBytes =
    estimateSignature && estimateState?.key === estimateSignature ? estimateState.bytes : null;

  const estimatedDeltaPct = useMemo(() => {
    if (!activeEstimatedBytes || analysis.totalInputBytes <= 0) return null;
    const pct = Math.round(
      ((activeEstimatedBytes - analysis.totalInputBytes) / analysis.totalInputBytes) * 100,
    );
    return pct;
  }, [activeEstimatedBytes, analysis.totalInputBytes]);

  const qualityTier = getQualityTier(quality);
  const qualityFillPct = ((quality - 10) / 90) * 100;
  const sliderTrackStyle = {
    background: `linear-gradient(to right, var(--accent) 0%, var(--accent-end) ${qualityFillPct}%, var(--bg-subtle) ${qualityFillPct}%, var(--bg-subtle) 100%)`,
  };

  const summaryFormatLabel =
    activeTargetFormat === 'same'
      ? t('presets.sameFormatBadge').toUpperCase()
      : `.${(activeTargetFormat || 'webp').toUpperCase()}`;

  const summaryOutputName = useMemo(() => {
    if (willZip && files.length > 0) return 'sift-converted.zip';
    if (effectiveMergePdf) return 'sift-merged.pdf';
    return renamePreviewFilename;
  }, [willZip, files.length, effectiveMergePdf, renamePreviewFilename]);

  const renderFormatSelector = (compactMode = false) => {
    if (
      files.length > 0 &&
      analysis.compatibleOutputs.length === 0 &&
      !analysis.canUseSameFormat
    ) {
      return null;
    }

    const compatibleOptionCount =
      analysis.compatibleOutputs.length + (analysis.canUseSameFormat ? 1 : 0);
    const categoryLabel = analysis.categories
      .map((cat) => t(`converter.categories.${cat}`))
      .join(' & ');
    const filteredHint =
      compatibleOptionCount === 1
        ? t('converter.targetFormatHintFilteredOne', { category: categoryLabel })
        : t('converter.targetFormatHintFilteredMany', {
            category: categoryLabel,
            count: compatibleOptionCount,
          });

    const handleToggleSameFormat = () => {
      setActivePresetId(null);
      if (activeTargetFormat === 'same' && analysis.compatibleOutputs.length > 0) {
        const firstExt = analysis.enrichedFiles[0]?.ext;
        const nextFormat =
          analysis.compatibleOutputs.find((fmt) => fmt !== firstExt) ||
          analysis.compatibleOutputs[0];
        setTargetFormat(nextFormat);
      } else {
        setTargetFormat('same');
      }
    };

    return (
      <div
        className={
          compactMode
            ? 'sift-elevated shrink-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5'
            : ''
        }
      >
        <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-baseline gap-2">
            <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
              {t('converter.targetFormatLabel')}
            </label>
            <span id="converter-format-hint" className="text-[11px] text-[var(--text-muted)]">
              {files.length === 0 ? t('converter.targetFormatHintEmpty') : filteredHint}
            </span>
          </div>

          {files.length > 0 && analysis.canUseSameFormat && (
            <motion.button
              id="target-format-same"
              whileTap={{ scale: 0.96 }}
              type="button"
              aria-pressed={activeTargetFormat === 'same'}
              onClick={handleToggleSameFormat}
              className={`sift-inset-highlight inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-all ${
                activeTargetFormat === 'same'
                  ? 'border-[var(--accent)] text-[var(--text-primary)]'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]'
              }`}
              style={
                activeTargetFormat === 'same'
                  ? {
                      backgroundColor: 'var(--accent-soft)',
                      boxShadow: '0 0 0 1px var(--accent-ring)',
                    }
                  : undefined
              }
            >
              <Minimize2
                className="h-3 w-3 shrink-0"
                style={activeTargetFormat === 'same' ? { color: 'var(--accent)' } : undefined}
              />
              <span>{t('converter.sameFormatButton')}</span>
              <span
                className={`ml-0.5 h-1.5 w-1.5 rounded-full transition-colors ${
                  activeTargetFormat === 'same' ? '' : 'bg-[var(--border-hover)]'
                }`}
                style={
                  activeTargetFormat === 'same'
                    ? { backgroundColor: 'var(--accent)' }
                    : undefined
                }
              />
            </motion.button>
          )}
        </div>

        {files.length === 0 ? (
          <div className="space-y-3">
            {/* Segmented control équilibré 4 colonnes pleine largeur */}
            <div
              id="format-category-tabs"
              role="tablist"
              className="grid grid-cols-4 gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1"
            >
              {segmentedTabs.map((tab) => {
                const Icon = tab.icon;
                const active = formatCategoryTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`format-tab-${tab.id}`}
                    role="tab"
                    aria-selected={active}
                    type="button"
                    onClick={() => setFormatCategoryTab(tab.id)}
                    className={`relative flex items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId={compactMode ? 'format-tab-pill' : 'web-format-tab-pill'}
                        transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                        className="sift-inset-highlight absolute inset-0 rounded-lg bg-[var(--bg-card)] shadow-sm"
                      />
                    ) : null}
                    <Icon
                      className="relative z-10 h-3.5 w-3.5 shrink-0"
                      style={active ? { color: 'var(--accent)' } : undefined}
                    />
                    <span className="relative z-10 truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Contenu de l'onglet actif */}
            <AnimatePresence mode="wait">
              <motion.div
                key={formatCategoryTab}
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -3 }}
                transition={{ duration: 0.14 }}
              >
                {formatCategoryTab === 'media' && !ffmpegUnlocked ? (
                  IS_STANDALONE ? (
                    <div
                      id="format-media-standalone-card"
                      className="sift-inset-highlight flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                          <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                          <span>{t('converter.mediaStandaloneTitle')}</span>
                        </div>
                        <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                          {t('converter.mediaStandaloneDesc')}
                        </p>
                        <div className="flex flex-wrap gap-1">
                          {MEDIA_PREVIEW_FORMATS.map((fmt) => (
                            <span
                              key={fmt}
                              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--text-muted)]"
                            >
                              .{fmt}
                            </span>
                          ))}
                        </div>
                      </div>
                      <a
                        id="converter-media-downloads-link"
                        href="#downloads"
                        className="sift-btn-accent inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>{t('converter.mediaStandaloneCta')}</span>
                      </a>
                    </div>
                  ) : (
                    <div
                      id="format-media-locked-card"
                      className="sift-inset-highlight flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                          <Lock className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                          <span>{t('converter.mediaUnlockTitle')}</span>
                        </div>
                        <div className="flex flex-wrap gap-1">
                          {MEDIA_PREVIEW_FORMATS.map((fmt) => (
                            <span
                              key={fmt}
                              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--text-muted)]"
                            >
                              .{fmt}
                            </span>
                          ))}
                        </div>
                      </div>
                      <button
                        id="converter-unlock-ffmpeg-link"
                        type="button"
                        onClick={onOpenEngines}
                        className="sift-btn-accent inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                      >
                        <Cpu className="h-3.5 w-3.5" />
                        <span>{t('converter.mediaUnlockCta')}</span>
                      </button>
                    </div>
                  )
                ) : (
                  <div
                    id="format-output-grid"
                    className={`grid gap-2 ${getFormatGridColsClass(activeCategoryOutputs.length)}`}
                  >
                    {activeCategoryOutputs.map((fmt) => {
                      const selected = activeTargetFormat === fmt;
                      return (
                        <motion.button
                          key={`${formatCategoryTab}-${fmt}`}
                          whileTap={{ scale: 0.96 }}
                          type="button"
                          onClick={() => {
                            setTargetFormat(fmt);
                            setActivePresetId(null);
                          }}
                          className={`sift-inset-highlight flex items-center justify-center rounded-xl px-3 py-2 font-mono text-xs font-semibold uppercase tracking-wide transition-all ${
                            selected
                              ? 'border border-transparent text-white'
                              : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]'
                          }`}
                          style={
                            selected
                              ? {
                                  background:
                                    'linear-gradient(180deg, var(--accent) 0%, var(--accent-hover) 100%)',
                                  boxShadow:
                                    'inset 0 1px 0 rgba(255,255,255,0.24), 0 0 0 2px var(--accent-soft), 0 6px 14px -6px var(--accent-ring)',
                                }
                              : undefined
                          }
                        >
                          .{fmt}
                        </motion.button>
                      );
                    })}
                  </div>
                )}
              </motion.div>
            </AnimatePresence>
          </div>
        ) : (
          <div
            id="format-output-grid"
            className={`grid gap-2 ${getFormatGridColsClass(analysis.compatibleOutputs.length)}`}
          >
            {analysis.compatibleOutputs.map((fmt) => {
              const selected = activeTargetFormat === fmt;
              return (
                <motion.button
                  key={fmt}
                  id={`target-format-${fmt}`}
                  whileTap={{ scale: 0.96 }}
                  type="button"
                  onClick={() => {
                    setTargetFormat(fmt);
                    setActivePresetId(null);
                  }}
                  className={`sift-inset-highlight flex items-center justify-center rounded-xl px-3 py-2 font-mono text-xs font-semibold uppercase tracking-wide transition-all ${
                    selected
                      ? 'border border-transparent text-white'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-subtle)]/60 hover:text-[var(--text-primary)]'
                  }`}
                  style={
                    selected
                      ? {
                          background:
                            'linear-gradient(180deg, var(--accent) 0%, var(--accent-hover) 100%)',
                          boxShadow:
                            'inset 0 1px 0 rgba(255,255,255,0.24), 0 0 0 2px var(--accent-soft), 0 6px 14px -6px var(--accent-ring)',
                        }
                      : undefined
                  }
                >
                  .{fmt}
                </motion.button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // =========================================================================
  // STUDIO DE CONVERSION 2 COLONNES (UNIFIÉ DESKTOP ++ & SITE WEB)
  // =========================================================================
  const showStarterPresets = !presetsLoading && presets.length === 0;
  const activeFloatingBadges = IS_STANDALONE ? STANDALONE_FLOATING_BADGES : FLOATING_BADGES;

  const studioContent = (
    <>
      <input
        ref={fileInputRef}
        id="converter-file-input"
        type="file"
        multiple
        accept={allAcceptedInputs}
        onChange={(e) => {
          addFiles(e.target.files);
          e.target.value = '';
        }}
        className="hidden"
      />

      {/* Overlay Drag & Drop plein écran avec faisceau rotatif conic-gradient (Desktop) */}
      <AnimatePresence>
        {windowDragOver ? (
          <motion.div
            id="desktop-drag-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-app)]/80 p-8 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.93, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.96, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 420, damping: 28 }}
              className="relative h-full max-h-[420px] w-full max-w-2xl overflow-hidden rounded-3xl p-[2px] shadow-2xl"
            >
              <div className="sift-drag-beam-ring" />
              <div className="relative flex h-full w-full flex-col items-center justify-center rounded-[22px] bg-[var(--bg-panel)]/95 p-10 text-center">
                <motion.div
                  animate={{ scale: [1, 0.92, 1] }}
                  transition={{ repeat: Infinity, duration: 1.4, ease: 'easeInOut' }}
                  className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl text-white shadow-lg"
                  style={{
                    background: 'linear-gradient(135deg, var(--accent), var(--accent-end))',
                  }}
                >
                  <UploadCloud className="h-8 w-8" />
                </motion.div>
                <span
                  className="mb-2 inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  {t('converter.dropActive')}
                </span>
                <p className="text-sm text-[var(--text-secondary)]">
                  {t('converter.dropSubtitle')}
                </p>
              </div>
            </motion.div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {!isDesktopShell && (
        <div className="mb-7 max-w-2xl">
          <p
            className="text-xs font-semibold uppercase tracking-[0.16em]"
            style={{ color: 'var(--accent)' }}
          >
            {t('converter.sectionTag')}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-3xl">
            {t('converter.title')}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            {IS_STANDALONE ? t('converter.subtitleStandalone') : t('converter.subtitle')}
          </p>
        </div>
      )}

      {!IS_STANDALONE && !apiOnline && (
        <div className="mb-3 flex shrink-0 items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
            <span>{t('converter.apiOfflineBanner', { url: getApiBaseUrl() || '/api' })}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              onRetryHealth?.();
              loadBackendData();
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-amber-500/15 px-2.5 py-1 text-xs font-semibold hover:bg-amber-500/25"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{t('converter.retry')}</span>
          </button>
        </div>
      )}

      {/* Grille 2 panneaux équilibrés (~60% gauche / ~40% droite) */}
      <div
        className={
          isDesktopShell
            ? 'grid min-h-0 flex-1 grid-cols-12 gap-3.5 overflow-hidden'
            : 'grid grid-cols-12 items-stretch gap-4'
        }
      >
        {/* PANNEAU GAUCHE : Zone de dépôt magnétique + File scrollable + Formats 4 colonnes */}
        <div
          className={
            isDesktopShell
              ? 'col-span-12 flex min-h-0 flex-col gap-3 overflow-hidden lg:col-span-7'
              : 'col-span-12 flex flex-col gap-3.5 lg:col-span-7'
          }
        >
          {/* Zone de dépôt vivante & magnétique */}
          <div
            className={`relative overflow-hidden rounded-2xl transition-all ${
              files.length > 0 ? 'shrink-0' : 'flex min-h-0 flex-1'
            } ${isDragging ? 'p-[2px]' : 'p-0'}`}
          >
            {isDragging && <div className="sift-drag-beam-ring" />}

            <div
              ref={dropzoneRef}
              id="converter-dropzone"
              role="button"
              tabIndex={0}
              onMouseMove={handleDropzoneMouseMove}
              onClick={() => fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`sift-elevated group relative w-full cursor-pointer overflow-hidden rounded-2xl border transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${
                isDragging
                  ? 'border-transparent'
                  : 'border-dashed border-[var(--border-hover)] hover:border-[var(--accent-ring)]'
              } ${
                files.length > 0
                  ? 'flex items-center justify-between gap-3 px-4 py-2.5'
                  : isDesktopShell
                    ? 'flex flex-1 flex-col items-center justify-center px-6 py-6 text-center'
                    : 'flex min-h-[340px] flex-1 flex-col items-center justify-center px-6 py-8 text-center'
              }`}
              style={{
                backgroundColor: isDragging ? 'var(--bg-card)' : 'var(--bg-panel)',
              }}
            >
                {/* Spotlight radial suivant la souris */}
                <div
                  aria-hidden="true"
                  className="sift-drop-spotlight pointer-events-none absolute inset-0 opacity-0 transition-opacity duration-300 group-hover:opacity-100"
                />

                {files.length > 0 ? (
                  <>
                    <div className="relative z-10 flex items-center gap-2.5">
                      <div
                        className="sift-inset-highlight flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        <UploadCloud className="h-4 w-4" />
                      </div>
                      <div className="text-left">
                        <p className="text-xs font-semibold text-[var(--text-primary)]">
                          {t('converter.addMoreFiles')}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {t('converter.pasteHintShort')}
                        </p>
                      </div>
                    </div>
                    <span className="sift-btn-secondary relative z-10 shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold">
                      {t('converter.browseFiles')}
                    </span>
                  </>
                ) : (
                  <>
                    {/* Anneaux concentriques respirants */}
                    <div
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 flex items-center justify-center"
                    >
                      <motion.div
                        animate={
                          reducedMotion
                            ? undefined
                            : isDragging
                              ? { scale: 0.78, opacity: 0.5 }
                              : { scale: [1, 1.06, 1], opacity: [0.22, 0.36, 0.22] }
                        }
                        transition={{ repeat: Infinity, duration: 4.5, ease: 'easeInOut' }}
                        className="h-44 w-44 rounded-full border"
                        style={{ borderColor: 'var(--accent-ring)' }}
                      />
                      <motion.div
                        animate={
                          reducedMotion
                            ? undefined
                            : isDragging
                              ? { scale: 0.72, opacity: 0.4 }
                              : { scale: [1, 1.09, 1], opacity: [0.11, 0.22, 0.11] }
                        }
                        transition={{
                          repeat: Infinity,
                          duration: 5.5,
                          delay: 0.6,
                          ease: 'easeInOut',
                        }}
                        className="absolute h-72 w-72 rounded-full border"
                        style={{ borderColor: 'var(--accent-ring)' }}
                      />
                    </div>

                    {/* Badges de formats flottants discrets */}
                    {activeFloatingBadges.map((badge) => (
                      <motion.span
                        key={badge.label}
                        aria-hidden="true"
                        animate={
                          reducedMotion
                            ? undefined
                            : isDragging
                              ? { scale: 0.88, opacity: 0.25 }
                              : { y: [0, -6, 0], opacity: [0.42, 0.72, 0.42] }
                        }
                        transition={{
                          repeat: Infinity,
                          duration: badge.dur,
                          delay: badge.delay,
                          ease: 'easeInOut',
                        }}
                        style={{ left: badge.x, top: badge.y }}
                        className="sift-inset-highlight pointer-events-none absolute hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)]/80 px-2 py-0.5 font-mono text-[10px] font-semibold text-[var(--text-muted)] backdrop-blur-xs sm:inline-block"
                      >
                        {badge.label}
                      </motion.span>
                    ))}

                    {/* Icône centrale dans un écrin vitré */}
                    <motion.div
                      whileHover={reducedMotion ? undefined : { scale: 1.07, y: -2 }}
                      transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                      className="sift-elevated relative z-10 mb-3.5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[var(--accent-ring)]"
                      style={{
                        background:
                          'linear-gradient(145deg, var(--accent-soft), rgba(255,255,255,0.03))',
                        color: 'var(--accent)',
                      }}
                    >
                      <UploadCloud className="h-6 w-6" />
                    </motion.div>

                    <p className="relative z-10 text-sm font-semibold text-[var(--text-primary)]">
                      {isDragging ? t('converter.dropActive') : t('converter.dropTitle')}
                    </p>
                    <p className="relative z-10 mt-1 max-w-md text-xs text-[var(--text-secondary)]">
                      {t('converter.dropSubtitle')}
                    </p>

                    <div className="relative z-10 mt-4 flex flex-wrap items-center justify-center gap-2">
                      <span className="sift-btn-secondary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold">
                        <span>{t('converter.browseFiles')}</span>
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)]/80 px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)]">
                        <ClipboardPaste className="h-3 w-3 opacity-80" />
                        <span>{t('converter.orPaste')}</span>
                        <kbd className="rounded border border-[var(--border-subtle)] bg-[var(--bg-card)] px-1 font-mono text-[10px] font-semibold text-[var(--text-primary)]">
                          Ctrl+V
                        </kbd>
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            {/* Alertes compactes */}
            {analysis.lockedEngineFiles.length > 0 && (
              <div
                id="converter-engine-required-banner"
                role="status"
                className="flex shrink-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--accent-ring)] px-3.5 py-2.5"
                style={{ backgroundColor: 'var(--accent-soft)' }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Cpu className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {IS_STANDALONE
                      ? t('converter.engineStandaloneTitle')
                      : t('converter.engineRequiredTitle')}{' '}
                    —{' '}
                    <span className="text-[var(--text-secondary)]">
                      {analysis.lockedEngineFiles.map((f) => f.file.name).join(', ')}
                    </span>
                  </p>
                </div>
                {IS_STANDALONE ? (
                  <a
                    id="converter-standalone-downloads-btn"
                    href="#downloads"
                    className="sift-btn-accent inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('converter.engineStandaloneCta')}</span>
                  </a>
                ) : (
                  <button
                    id="converter-install-ffmpeg-btn"
                    type="button"
                    onClick={onOpenEngines}
                    className="sift-btn-accent shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold"
                  >
                    {t('converter.engineInstallCta')}
                  </button>
                )}
              </div>
            )}

            {convertError && (
              <div
                id="converter-error-alert"
                role="alert"
                className="flex shrink-0 items-center justify-between gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs font-medium text-red-600 dark:text-red-300"
              >
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>{convertError}</span>
                </div>
                <button type="button" onClick={() => setConvertError('')} aria-label="Close">
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {analysis.unsupportedFiles.length > 0 && (
              <div
                role="alert"
                className="flex shrink-0 items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2 text-xs text-red-600 dark:text-red-300"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {t('converter.unsupportedDesc', {
                    list: analysis.unsupportedFiles.map((f) => f.file.name).join(', '),
                  })}
                </span>
              </div>
            )}

            {analysis.hasConflict && (
              <div
                role="alert"
                className="flex shrink-0 items-center gap-2 rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-2 text-xs text-amber-700 dark:text-amber-300"
              >
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>
                  {t('converter.mixedDesc', {
                    categories: analysis.categories
                      .map((cat) => t(`converter.categories.${cat}`))
                      .join(' + '),
                  })}
                </span>
              </div>
            )}

            {/* File de fichiers : aperçu centré riche si 1 fichier, liste compacte si >= 2 */}
            {files.length > 0 && (
              <div
                className={`sift-elevated flex flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] ${
                  isDesktopShell
                    ? 'min-h-0 flex-1'
                    : files.length === 1
                      ? 'min-h-[290px] max-h-[380px]'
                      : 'max-h-[340px]'
                }`}
              >
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      {t('converter.queueTitle')}
                    </span>
                    <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)] tabular-nums">
                      {files.length === 1
                        ? t('converter.fileCountOne')
                        : t('converter.fileCountMany', { count: files.length })}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {analysis.imageFiles.length > 0 && (
                      <button
                        id="converter-compare-btn"
                        type="button"
                        onClick={() => openComparator(analysis.imageFiles[0].id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-[var(--accent-ring)] px-2.5 py-1 text-[11px] font-semibold transition-opacity hover:opacity-85"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent)',
                        }}
                      >
                        <ChevronsLeftRight className="h-3.5 w-3.5" />
                        <span>{t('converter.compareButton')}</span>
                      </button>
                    )}
                    <button
                      id="converter-clear-files"
                      type="button"
                      onClick={clearFiles}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t('converter.clearAll')}</span>
                    </button>
                  </div>
                </div>

                <AnimatePresence mode="wait" initial={false}>
                  {analysis.enrichedFiles.length === 1 ? (
                    <SingleFileSpotlight
                      key={`single-${analysis.enrichedFiles[0].id}`}
                      item={analysis.enrichedFiles[0]}
                      lang={lang}
                      t={t}
                      isDesktopShell={isDesktopShell}
                      isCompact={isCompact}
                      onCompare={openComparator}
                      onRemove={removeFile}
                    />
                  ) : (
                    <motion.ul
                      key="multi-file-list"
                      initial={{ opacity: 0, y: 4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.16 }}
                      className="sift-scroll flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto"
                    >
                      <AnimatePresence initial={false}>
                        {analysis.enrichedFiles.map((item) => {
                          const isLocked = Boolean(item.requiredEngine);
                          const isUnsupported = !item.category && !isLocked;
                          return (
                            <motion.li
                              key={item.id}
                              initial={{ opacity: 0, x: -10 }}
                              animate={{ opacity: 1, x: 0 }}
                              exit={{ opacity: 0, x: 14, height: 0 }}
                              transition={{ duration: 0.16 }}
                              className={`flex items-center justify-between gap-3 px-3.5 ${
                                isCompact ? 'py-1.5' : 'py-2.5'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <FilePreviewThumb
                                  item={item}
                                  onCompare={openComparator}
                                  compact={isCompact}
                                />
                                <div className="min-w-0">
                                  <p className="truncate text-xs font-medium text-[var(--text-primary)] sm:text-[13px]">
                                    {item.file.name}
                                  </p>
                                  <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                                    {formatFileSize(item.file.size, lang)}
                                  </p>
                                </div>
                              </div>

                              <div className="flex shrink-0 items-center gap-2">
                                <span
                                  className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                    isUnsupported
                                      ? 'bg-red-500/15 text-red-500'
                                      : isLocked
                                        ? ''
                                        : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                                  }`}
                                  style={
                                    isLocked
                                      ? {
                                          backgroundColor: 'var(--accent-soft)',
                                          color: 'var(--accent)',
                                        }
                                      : undefined
                                  }
                                >
                                  {isLocked && <Lock className="h-2.5 w-2.5" />}
                                  .{item.ext || '?'}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => removeFile(item.id)}
                                  aria-label={t('converter.removeFile', { name: item.file.name })}
                                  className="rounded-md p-1 text-[var(--text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10"
                                >
                                  <X className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </motion.li>
                          );
                        })}
                      </AnimatePresence>
                    </motion.ul>
                  )}
                </AnimatePresence>
              </div>
            )}

            {/* Barre de formats équilibrée 4 colonnes */}
            {renderFormatSelector(true)}
          </div>

          {/* PANNEAU DROIT : Inspecteur intelligent, plein & vivant + Résumé + Bouton Convertir */}
          <aside className="sift-elevated col-span-12 flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-5">
            {/* Corps scrollable équilibré de l'inspecteur */}
            <div
              className={`sift-scroll flex flex-1 flex-col justify-between overflow-y-auto ${
                isCompact ? 'gap-2.5 p-3' : 'gap-3.5 p-4'
              }`}
            >
              <div className={isCompact ? 'space-y-2.5' : 'space-y-3.5'}>
                {/* Presets rapides sans troncature ni redondance de format */}
                <div>
                  <div className="mb-2 flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      <Sparkles className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                      <span>{t('presets.title')}</span>
                    </span>
                    <button
                      id="preset-create-btn"
                      type="button"
                      onClick={() => {
                        setEditingPreset(null);
                        setModalOpen(true);
                      }}
                      className="sift-btn-secondary inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-semibold"
                    >
                      <Plus className="h-3 w-3" />
                      <span>{t('converter.savePresetChip')}</span>
                    </button>
                  </div>

                  {presetsLoading ? (
                    <div className="flex gap-1.5">
                      <div className="h-7 w-28 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
                      <div className="h-7 w-32 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
                    </div>
                  ) : showStarterPresets ? (
                    <div id="starter-presets-list" className="flex flex-wrap gap-1.5">
                      {STARTER_PRESETS.map((starter) => {
                        const Icon = starter.icon;
                        const active = activePresetId === starter.id;
                        return (
                          <motion.button
                            key={starter.id}
                            id={`starter-preset-${starter.starterKey}`}
                            whileTap={{ scale: 0.96 }}
                            type="button"
                            onClick={() => handleApplyPreset(starter, true)}
                            className={`sift-inset-highlight inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                              active
                                ? 'border-[var(--accent)] text-[var(--text-primary)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]'
                            }`}
                            style={active ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                          >
                            <Icon className="h-3 w-3 shrink-0" style={{ color: 'var(--accent)' }} />
                            <span>{t(`converter.starterPresets.${starter.starterKey}`)}</span>
                          </motion.button>
                        );
                      })}
                    </div>
                  ) : (
                    <div id="custom-presets-list" className="flex flex-wrap gap-1.5">
                      {presets.map((preset) => {
                        const active = activePresetId === preset.id;
                        const cleanLabel = formatPresetDisplayName(
                          preset.name,
                          preset.target_format,
                        );
                        return (
                          <div
                            key={preset.id}
                            className={`sift-inset-highlight group inline-flex max-w-full items-center rounded-lg border text-xs transition-colors ${
                              active
                                ? 'border-[var(--accent)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-hover)]'
                            }`}
                            style={active ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                          >
                            <button
                              type="button"
                              onClick={() => handleApplyPreset(preset)}
                              className="flex min-w-0 items-center gap-1.5 px-2.5 py-1.5 text-left font-medium text-[var(--text-primary)]"
                            >
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: 'var(--accent)' }}
                              />
                              <span className="whitespace-nowrap">{cleanLabel}</span>
                              <span
                                className="shrink-0 rounded bg-[var(--bg-app)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase"
                                style={{ color: 'var(--accent)' }}
                              >
                                {preset.target_format === 'same'
                                  ? 'OPT'
                                  : `.${preset.target_format}`}
                              </span>
                            </button>
                            <div className="flex shrink-0 items-center pr-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingPreset(preset);
                                  setModalOpen(true);
                                }}
                                aria-label={t('presets.edit')}
                                className="rounded p-1 text-[var(--text-muted)]/55 transition-colors hover:text-[var(--text-primary)] group-hover:text-[var(--text-secondary)]"
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeletePreset(preset.id)}
                                aria-label={t('presets.delete')}
                                className="rounded p-1 text-[var(--text-muted)]/55 transition-colors hover:text-red-500 group-hover:text-[var(--text-secondary)]"
                              >
                                <X className="h-3 w-3" />
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Curseur Qualité / Compression avec piste remplie dynamiquement */}
                <div
                  className={`sift-inset-highlight rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] ${
                    isCompact ? 'p-3' : 'p-3.5'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="converter-quality-slider"
                      className="text-xs font-semibold text-[var(--text-primary)]"
                    >
                      {t('converter.qualityLabel')}
                    </label>
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[10px] font-semibold text-[var(--text-secondary)]">
                        {t(`converter.qualityTiers.${qualityTier}`)}
                      </span>
                      <motion.span
                        key={quality}
                        initial={{ scale: 0.9 }}
                        animate={{ scale: 1 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 24 }}
                        className="rounded-md px-2 py-0.5 font-mono text-xs font-bold tabular-nums"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        {quality}%
                      </motion.span>
                    </div>
                  </div>
                  <input
                    id="converter-quality-slider"
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={quality}
                    onChange={(e) => {
                      setQuality(Number(e.target.value));
                      setActivePresetId(null);
                    }}
                    style={sliderTrackStyle}
                    className="sift-range mt-3 w-full"
                  />
                  <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)]">
                    <span>10%</span>
                    <span className="font-sans">{t('converter.qualityEstimateHint')}</span>
                    <span>100%</span>
                  </div>
                </div>

                {/* Toggles animés premium avec bordure réactive à l'état actif */}
                <div className={isCompact ? 'space-y-1.5' : 'space-y-2'}>
                  <div
                    className={`sift-inset-highlight flex items-center justify-between gap-3 rounded-xl border transition-colors ${
                      isCompact ? 'px-3 py-2.5' : 'px-3.5 py-3'
                    }`}
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: willZip ? 'var(--accent-ring)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Archive className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {t('converter.asZipLabel')}
                        </p>
                        <p className="truncate text-[11px] text-[var(--text-muted)]">
                          {autoZipNotice ? t('converter.asZipAutoNote') : t('converter.asZipHint')}
                        </p>
                      </div>
                    </div>
                    <ToggleSwitch
                      id="converter-aszip-toggle"
                      size="sm"
                      checked={willZip}
                      disabled={autoZipNotice}
                      ariaLabel={t('converter.asZipLabel')}
                      onChange={(next) => {
                        setAsZip(next);
                        setActivePresetId(null);
                      }}
                    />
                  </div>

                  <AnimatePresence initial={false}>
                    {showMergePdf && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden"
                      >
                        <div
                          className={`sift-inset-highlight flex items-center justify-between gap-3 rounded-xl border transition-colors ${
                            isCompact ? 'px-3 py-2.5' : 'px-3.5 py-3'
                          }`}
                          style={{
                            backgroundColor: 'var(--bg-card)',
                            borderColor: effectiveMergePdf
                              ? 'var(--accent-ring)'
                              : 'var(--border-subtle)',
                          }}
                        >
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Layers
                              className="h-4 w-4 shrink-0"
                              style={{ color: 'var(--accent)' }}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                                {t('converter.mergePdfLabel')}
                              </p>
                              <p className="truncate text-[11px] text-[var(--text-muted)]">
                                {t('converter.mergePdfHint')}
                              </p>
                            </div>
                          </div>
                          <ToggleSwitch
                            id="converter-mergepdf-toggle"
                            size="sm"
                            checked={effectiveMergePdf}
                            ariaLabel={t('converter.mergePdfLabel')}
                            onChange={setMergePdf}
                          />
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>

                  <div
                    className={`sift-inset-highlight flex items-center justify-between gap-3 rounded-xl border transition-colors ${
                      isCompact ? 'px-3 py-2.5' : 'px-3.5 py-3'
                    }`}
                    style={{
                      backgroundColor: 'var(--bg-card)',
                      borderColor: stripMetadata ? 'var(--accent-ring)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Shield className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {t('converter.stripMetadataLabel')}
                        </p>
                        <p className="truncate text-[11px] text-[var(--text-muted)]">
                          {t('converter.stripMetadataHint')}
                        </p>
                      </div>
                    </div>
                    <ToggleSwitch
                      id="advanced-strip-metadata"
                      size="sm"
                      checked={stripMetadata}
                      ariaLabel={t('converter.stripMetadataLabel')}
                      onChange={setStripMetadata}
                    />
                  </div>
                </div>

                {/* Accordéon animé : Options avancées */}
                <div className="sift-inset-highlight overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                  <button
                    id="advanced-options-toggle"
                    type="button"
                    aria-expanded={advancedOpen}
                    onClick={() => setAdvancedOpen((prev) => !prev)}
                    className={`flex w-full items-center justify-between gap-2 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.03] ${
                      isCompact ? 'px-3 py-2.5' : 'px-3.5 py-3'
                    }`}
                  >
                    <span className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
                      <span>{t('converter.advancedTitle')}</span>
                      {hasCustomAdvanced && (
                        <span
                          className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {t('converter.advancedActive')}
                        </span>
                      )}
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 text-[var(--text-muted)] transition-transform duration-150 ${
                        advancedOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>

                  <AnimatePresence initial={false}>
                    {advancedOpen && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={{ duration: 0.18 }}
                        className="overflow-hidden border-t border-[var(--border-subtle)]"
                      >
                        <div className="space-y-3 p-3.5">
                          <div>
                            <p className="text-[11px] font-semibold text-[var(--text-secondary)]">
                              {t('converter.resizeLabel')}
                            </p>
                            <div className="mt-1.5 grid grid-cols-2 gap-2">
                              <input
                                id="advanced-max-width"
                                type="number"
                                min={1}
                                max={16000}
                                value={maxWidth}
                                onChange={(e) => setMaxWidth(e.target.value)}
                                placeholder={`${t('converter.maxWidthLabel')} (1920)`}
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                              />
                              <input
                                id="advanced-max-height"
                                type="number"
                                min={1}
                                max={16000}
                                value={maxHeight}
                                onChange={(e) => setMaxHeight(e.target.value)}
                                placeholder={`${t('converter.maxHeightLabel')} (1080)`}
                                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                              />
                            </div>
                          </div>

                          <div>
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <label
                                htmlFor="advanced-rename-pattern"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--text-secondary)]"
                              >
                                <Tag className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                                <span>{t('converter.renameLabel')}</span>
                              </label>
                              <div className="flex items-center gap-1">
                                {['{name}', '{date}', '{index}'].map((token) => (
                                  <button
                                    key={token}
                                    id={`insert-token-${token.slice(1, -1)}`}
                                    type="button"
                                    onClick={() => insertRenameToken(token)}
                                    className="rounded border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
                                  >
                                    +{token}
                                  </button>
                                ))}
                              </div>
                            </div>
                            <input
                              id="advanced-rename-pattern"
                              type="text"
                              value={renamePattern}
                              onChange={(e) => setRenamePattern(e.target.value)}
                              placeholder="{date}_{name}_{index}"
                              className="mt-1.5 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 py-1.5 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                            />
                            <p
                              id="advanced-rename-preview"
                              className="mt-1 truncate text-[11px] text-[var(--text-muted)]"
                            >
                              {t('converter.renamePreview')}{' '}
                              <span className="font-mono font-semibold text-[var(--text-primary)]">
                                {renamePreviewFilename}
                              </span>
                            </p>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>
            </div>

            {/* Footer fixe : Carte de résumé enrichie (avec estimation poids) + Résultat animé + Bouton Convertir */}
            <div className="sift-inset-highlight shrink-0 space-y-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-card)]/95 p-3.5">
              {/* Carte de résumé en direct du pipeline */}
              <div
                id="converter-live-summary"
                className="sift-inset-highlight space-y-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2.5 text-[11px]"
              >
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono font-semibold">
                    <span className="rounded bg-[var(--bg-card)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                      {files.length > 0
                        ? files.length === 1
                          ? `.${(analysis.enrichedFiles[0]?.ext || 'FILE').toUpperCase()}`
                          : `${files.length}×`
                        : 'SOURCE'}
                    </span>
                    <ArrowRight className="h-3 w-3 text-[var(--text-muted)]" />
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {summaryFormatLabel}
                    </span>
                    <span className="text-[var(--text-muted)]">·</span>
                    <span className="text-[var(--text-primary)] tabular-nums">{quality}%</span>
                    {stripMetadata && (
                      <>
                        <span className="text-[var(--text-muted)]">·</span>
                        <span className="font-sans text-[10px] font-medium text-[var(--text-secondary)]">
                          {t('automation.stepNoExif')}
                        </span>
                      </>
                    )}
                    {willZip && (
                      <>
                        <span className="text-[var(--text-muted)]">·</span>
                        <span className="font-mono text-[10px] text-[var(--text-secondary)]">
                          ZIP
                        </span>
                      </>
                    )}
                  </div>

                  {files.length > 0 && activeEstimatedBytes ? (
                    <div
                      id="converter-size-estimate"
                      title={t('converter.summaryEstimateTitle')}
                      className="flex items-center gap-1.5 font-mono text-[10px] tabular-nums"
                    >
                      <span className="text-[var(--text-muted)]">
                        {formatFileSize(analysis.totalInputBytes, lang)}
                      </span>
                      <ArrowRight className="h-2.5 w-2.5 text-[var(--text-muted)]" />
                      <span className="font-semibold text-[var(--text-primary)]">
                        ~{formatFileSize(activeEstimatedBytes, lang)}
                      </span>
                      {estimatedDeltaPct !== null && (
                        <span
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                            estimatedDeltaPct < 0
                              ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                              : estimatedDeltaPct > 0
                                ? 'bg-amber-500/15 text-amber-600 dark:text-amber-300'
                                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                          }`}
                        >
                          {estimatedDeltaPct > 0 ? `+${estimatedDeltaPct}%` : `${estimatedDeltaPct}%`}
                        </span>
                      )}
                    </div>
                  ) : files.length > 0 ? (
                    <span className="font-mono text-[10px] font-medium text-[var(--text-muted)] tabular-nums">
                      {formatFileSize(analysis.totalInputBytes, lang)}
                    </span>
                  ) : (
                    <span className="text-[10px] font-medium text-[var(--text-muted)]">
                      {t(`converter.qualityTiers.${qualityTier}`)}
                    </span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-1.5">
                  <p className="min-w-0 truncate font-mono text-[10px] text-[var(--text-muted)]">
                    {t('converter.summaryOutputLabel')}{' '}
                    <span className="text-[var(--text-secondary)]">{summaryOutputName}</span>
                  </p>
                  {files.length === 0 ? (
                    <span className="hidden shrink-0 text-[10px] text-[var(--text-muted)] sm:inline">
                      {t('converter.summaryReadyIdle')}
                    </span>
                  ) : null}
                </div>
              </div>

              {/* Bandeau de résultat animé avec économies & actions directes */}
              <AnimatePresence>
                {lastResult && !converting && (
                  <motion.div
                    id="converter-result-banner"
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ type: 'spring', stiffness: 460, damping: 30 }}
                    className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <motion.span
                        initial={{ scale: 0.5, rotate: -20 }}
                        animate={{ scale: 1, rotate: 0 }}
                        transition={{ type: 'spring', stiffness: 520, damping: 22 }}
                      >
                        <CheckCircle2 className="h-4 w-4 shrink-0" />
                      </motion.span>
                      <div className="min-w-0">
                        <p className="truncate font-mono text-[11px] font-semibold">
                          {lastResult.filename}
                        </p>
                        <p className="font-mono text-[10px] opacity-90 tabular-nums">
                          {lastResult.savedBytes > 0 ? (
                            <>
                              {t('converter.resultSaved', {
                                size: formatFileSize(lastResult.savedBytes, lang),
                              })}{' '}
                              (<AnimatedSavedPercent value={lastResult.savedPercent} />)
                            </>
                          ) : (
                            formatFileSize(lastResult.size, lang)
                          )}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {lastResult.savedPath && (
                        <button
                          id="converter-reveal-explorer-btn"
                          type="button"
                          onClick={() =>
                            revealInExplorer(lastResult.savedPath).catch((err) =>
                              onNotify?.({ type: 'error', message: err?.message || String(err) }),
                            )
                          }
                          title={t('converter.revealInExplorerBtn')}
                          aria-label={t('converter.revealInExplorerBtn')}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold transition-colors hover:bg-emerald-500/25"
                        >
                          <FolderSearch className="h-3 w-3" />
                          <span className="hidden sm:inline">
                            {t('converter.revealInExplorerBtn')}
                          </span>
                        </button>
                      )}
                      {lastResult.savedDir && (
                        <button
                          id="converter-open-folder-btn"
                          type="button"
                          onClick={() =>
                            openFolder(lastResult.savedDir).catch((err) =>
                              onNotify?.({ type: 'error', message: err?.message || String(err) }),
                            )
                          }
                          title={t('converter.openOutputFolderBtn')}
                          aria-label={t('converter.openOutputFolderBtn')}
                          className="rounded-md bg-emerald-500/15 p-1 transition-colors hover:bg-emerald-500/25"
                        >
                          <FolderOpen className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {analysis.imageFiles.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openComparator(analysis.imageFiles[0].id)}
                          className="rounded-md bg-emerald-500/15 px-2 py-1 text-[10px] font-semibold transition-colors hover:bg-emerald-500/25"
                        >
                          {t('converter.compareShort')}
                        </button>
                      )}
                      {lastResult.downloadUrl && (
                        <button
                          type="button"
                          onClick={() =>
                            triggerDownloadUrl(lastResult.downloadUrl, lastResult.filename)
                          }
                          title={t('converter.downloadAgain')}
                          aria-label={t('converter.downloadAgain')}
                          className="rounded-md bg-emerald-500/15 p-1 transition-colors hover:bg-emerald-500/25"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Bouton Convertir repensé (lisible à vide, lumineux prêt, barre intégrée en cours) */}
              <motion.button
                key={readyPulseKey}
                id="converter-submit-btn"
                type="button"
                disabled={!canConvert}
                initial={canConvert && !reducedMotion ? { scale: 0.985 } : false}
                animate={canConvert && !reducedMotion ? { scale: [0.99, 1.01, 1] } : { scale: 1 }}
                transition={{ duration: 0.28 }}
                whileTap={canConvert ? { scale: 0.985 } : undefined}
                onClick={handleConvert}
                className={`relative inline-flex w-full items-center justify-center gap-2 overflow-hidden rounded-xl px-5 py-3 text-sm font-semibold transition-all disabled:cursor-not-allowed ${
                  canConvert || converting
                    ? 'sift-btn-accent'
                    : 'sift-inset-highlight border border-[var(--border-hover)] bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
                }`}
              >
                {/* Barre de progression lumineuse intégrée dans le bouton */}
                {converting && (
                  <motion.span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-y-0 left-0 bg-white/20"
                    initial={{ width: '8%' }}
                    animate={{ width: `${convertProgress}%` }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                  />
                )}

                <span className="relative z-10 inline-flex items-center gap-2">
                  {converting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>{t('converter.convertingButton')}</span>
                      <span className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-[11px] tabular-nums">
                        {convertProgress}%
                      </span>
                    </>
                  ) : files.length === 0 ? (
                    <>
                      <Download className="h-4 w-4 opacity-70" />
                      <span>{t('converter.convertButtonIdle')}</span>
                    </>
                  ) : (
                    <>
                      <Download className="h-4 w-4" />
                      <span>
                        {files.length > 1
                          ? t('converter.convertButtonCount', { count: files.length })
                          : t('converter.convertButton')}
                      </span>
                      <kbd className="ml-1 hidden rounded bg-white/15 px-1.5 py-0.5 font-mono text-[10px] font-medium text-white/90 sm:inline-block">
                        Ctrl+↵
                      </kbd>
                    </>
                  )}
                </span>
              </motion.button>
            </div>
          </aside>
        </div>

      {modalOpen && (
        <PresetModal
          key={editingPreset ? editingPreset.id : 'new-preset'}
          editingPreset={editingPreset}
          outputFormats={allOutputFormats}
          onClose={() => setModalOpen(false)}
          onSubmit={handleSavePreset}
        />
      )}

      {compareOpen && analysis.imageFiles.length > 0 && (
        <CompareSliderModal
          key={compareFileId || analysis.imageFiles[0].id}
          imageFiles={analysis.imageFiles}
          initialFileId={compareFileId}
          initialQuality={quality}
          targetFormat={activeTargetFormat || 'same'}
          maxWidth={maxWidth.trim() || undefined}
          maxHeight={maxHeight.trim() || undefined}
          stripMetadata={stripMetadata}
          onApplyQuality={(nextQuality) => {
            setQuality(nextQuality);
            setActivePresetId(null);
          }}
          onClose={() => setCompareOpen(false)}
        />
      )}
    </>
  );

  if (isDesktopShell) {
    return (
      <section
        id="converter"
        className={`relative flex h-full min-h-0 w-full flex-col overflow-hidden ${
          isCompact ? 'p-3' : 'p-4'
        }`}
      >
        {studioContent}
      </section>
    );
  }

  return (
    <section
      id="converter"
      className="relative border-b border-[var(--border-subtle)] bg-[var(--bg-app)] py-16 sm:py-20"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">{studioContent}</div>
    </section>
  );
}
