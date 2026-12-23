import {
  AlertTriangle,
  Archive,
  ChevronDown,
  ChevronsLeftRight,
  Cpu,
  Database,
  Download,
  FileImage,
  FileText,
  Film,
  Layers,
  Loader2,
  Lock,
  Minimize2,
  Music,
  RefreshCw,
  Shield,
  SlidersHorizontal,
  Tag,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FALLBACK_FORMATS, IS_STANDALONE, api, getApiBaseUrl } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import {
  getPendingCliFiles,
  isTauriDesktop,
  onOpenFiles,
  readCliFile,
} from '../utils/desktopBridge.js';
import CompareSliderModal from './CompareSliderModal.jsx';
import PresetModal from './PresetModal.jsx';
import PresetsPanel from './PresetsPanel.jsx';

const BROWSER_PREVIEWABLE_IMAGES = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp']);

function getFileExtension(filename) {
  const parts = String(filename || '').split('.');
  if (parts.length < 2) return '';
  return parts.pop().trim().toLowerCase();
}

function formatFileSize(bytes, lang) {
  const unitB = lang === 'en' ? 'B' : 'o';
  const unitKB = lang === 'en' ? 'KB' : 'Ko';
  const unitMB = lang === 'en' ? 'MB' : 'Mo';

  if (bytes < 1024) return `${bytes} ${unitB}`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} ${unitKB}`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} ${unitMB}`;
}

function formatTodayDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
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

/**
 * Traduit proprement les erreurs Magic Bytes renvoyées par le backend lorsque l'interface est en anglais.
 */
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

function FilePreviewThumb({ item, onCompare }) {
  const [imgError, setImgError] = useState(false);
  const isLocked = Boolean(item.requiredEngine);
  const isUnsupported = !item.category && !isLocked;
  const effectiveCategory = item.category || item.lockedCategory;

  if (item.previewUrl && !imgError && BROWSER_PREVIEWABLE_IMAGES.has(item.ext)) {
    return (
      <button
        type="button"
        onClick={() => onCompare?.(item.id)}
        title={item.file.name}
        className="group relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-slate-100 ring-1 ring-slate-200/90 transition-transform hover:scale-105 dark:bg-slate-800 dark:ring-slate-700"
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
      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${
        isUnsupported
          ? 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400'
          : isLocked
            ? 'bg-[#2563EB]/10 text-[#2563EB] ring-1 ring-[#2563EB]/25 dark:bg-blue-500/15 dark:text-blue-300 dark:ring-blue-500/30'
            : 'bg-white text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
      }`}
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

export default function ConverterSection({
  apiOnline,
  formatsRefreshKey = 0,
  onOpenEngines,
  onRetryHealth,
  onNotify,
  onConversionSuccess,
}) {
  const { lang, t } = useLanguage();
  const fileInputRef = useRef(null);
  const filesRef = useRef([]);

  const [formatsData, setFormatsData] = useState(FALLBACK_FORMATS);
  const [presets, setPresets] = useState([]);
  const [presetsLoading, setPresetsLoading] = useState(true);

  const [files, setFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [targetFormat, setTargetFormat] = useState('');
  const [quality, setQuality] = useState(80);
  const [asZip, setAsZip] = useState(false);
  const [mergePdf, setMergePdf] = useState(false);

  // Options avancées (panneau repliable fermé par défaut)
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [maxWidth, setMaxWidth] = useState('');
  const [maxHeight, setMaxHeight] = useState('');
  const [stripMetadata, setStripMetadata] = useState(true);
  const [renamePattern, setRenamePattern] = useState('');

  const [activePresetId, setActivePresetId] = useState(null);
  const [converting, setConverting] = useState(false);
  const [convertError, setConvertError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState(null);

  // Comparateur Avant / Après
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareFileId, setCompareFileId] = useState('');

  // Garde la référence à jour et révoque tous les ObjectURL au démontage
  useEffect(() => {
    filesRef.current = files;
  }, [files]);

  useEffect(() => {
    return () => {
      for (const item of filesRef.current) {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      }
    };
  }, []);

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
      .catch(() => {
        // Garde FALLBACK_FORMATS si l'API est temporairement hors ligne
      })
      .finally(() => {
        if (!cancelled) setPresetsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Rafraîchit dynamiquement GET /api/formats dès qu'un moteur est installé/désinstallé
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
      .catch(() => {
        // Ignore si temporairement hors ligne
      });

    return () => {
      cancelled = true;
    };
  }, [formatsRefreshKey]);

  const allOutputFormats = useMemo(() => {
    const categories = Object.values(formatsData.categories || {});
    return Array.from(new Set(categories.flatMap((cat) => cat.outputs || [])));
  }, [formatsData]);

  const lockedFfmpegInputs = useMemo(() => {
    const req = formatsData.requiredEngines?.ffmpeg;
    if (!req || req.installed) return [];
    return Array.isArray(req.inputs) ? req.inputs : [];
  }, [formatsData]);

  const lockedCategoriesList = useMemo(
    () => Object.values(formatsData.lockedFormats || {}),
    [formatsData],
  );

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

  // Analyse intelligente des fichiers déposés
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

  // Format cible effectif dérivé automatiquement selon les fichiers déposés
  const activeTargetFormat = useMemo(() => {
    if (files.length === 0) return targetFormat;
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

  const hasCustomAdvanced =
    Boolean(maxWidth.trim()) ||
    Boolean(maxHeight.trim()) ||
    !stripMetadata ||
    Boolean(renamePattern.trim());

  // Aperçu en direct du renommage par lot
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
        : activeTargetFormat || 'jpg';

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

    setFiles((prev) => {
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
      return next;
    });
  }, []);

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
        document.getElementById('converter')?.scrollIntoView({
          behavior: 'smooth',
          block: 'start',
        });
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
  }, [addFiles, onNotify, t]);

  const removeFile = (id) => {
    setConvertError('');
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
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
  };

  const insertRenameToken = (token) => {
    setRenamePattern((prev) => {
      if (!prev.trim()) return token;
      const needsSeparator = !prev.endsWith('_') && !prev.endsWith('-');
      return `${prev}${needsSeparator ? '_' : ''}${token}`;
    });
  };

  const handleApplyPreset = (preset) => {
    setActivePresetId(preset.id);
    setQuality(Number(preset.quality ?? 80));
    setAsZip(Boolean(preset.as_zip));

    const compatible =
      files.length === 0 ||
      (preset.target_format === 'same' && analysis.canUseSameFormat) ||
      analysis.compatibleOutputs.includes(preset.target_format);

    if (compatible) {
      setTargetFormat(preset.target_format);
      onNotify?.({
        type: 'info',
        message: t('converter.presetApplied', { name: preset.name }),
      });
    } else {
      onNotify?.({
        type: 'error',
        message: t('converter.presetIncompatible', {
          name: preset.name,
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

  const handleConvert = async () => {
    if (
      files.length === 0 ||
      !activeTargetFormat ||
      analysis.lockedEngineFiles.length > 0 ||
      analysis.unsupportedFiles.length > 0 ||
      analysis.hasConflict
    ) {
      return;
    }

    setConverting(true);
    setConvertError('');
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

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);

      onConversionSuccess?.();
      onNotify?.({
        type: 'success',
        message: t('converter.successDownload', { filename }),
      });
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
  };

  const openComparator = (fileId) => {
    if (analysis.imageFiles.length === 0) return;
    setCompareFileId(fileId || analysis.imageFiles[0].id);
    setCompareOpen(true);
  };

  const canConvert =
    files.length > 0 &&
    Boolean(activeTargetFormat) &&
    analysis.lockedEngineFiles.length === 0 &&
    analysis.unsupportedFiles.length === 0 &&
    !analysis.hasConflict &&
    !converting;

  const autoZipNotice = files.length > 1 && !effectiveMergePdf;

  return (
    <section
      id="converter"
      className="border-b border-slate-200/70 bg-slate-50/70 py-20 sm:py-24 dark:border-slate-800/70 dark:bg-[#0D1426]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* En-tête de section */}
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2563EB] dark:text-blue-400">
            {t('converter.sectionTag')}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-[#0F172A] sm:text-3xl dark:text-white">
            {t('converter.title')}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
            {t('converter.subtitle')}
          </p>
        </div>

        {/* Alerte si l'API backend n'est pas joignable */}
        {!apiOnline && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{t('converter.apiOfflineBanner', { url: getApiBaseUrl() || '/api' })}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                onRetryHealth?.();
                loadBackendData();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-900/10 px-3 py-1.5 text-xs font-semibold transition-colors hover:bg-amber-900/15 dark:bg-amber-400/15 dark:hover:bg-amber-400/25"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t('converter.retry')}</span>
            </button>
          </div>
        )}

        {/* Espace principal (Convertisseur + Presets sauvegardés) */}
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-12">
          {/* Colonne gauche : Zone de dépôt + Réglages */}
          <div className="space-y-6 rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-7 lg:col-span-8 dark:border-slate-800 dark:bg-slate-900/80">
            {/* Zone Drag & Drop */}
            <div
              id="converter-dropzone"
              role="button"
              tabIndex={0}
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
              className={`group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 ${
                isDragging
                  ? 'border-[#2563EB] bg-[#2563EB]/[0.05] dark:border-blue-400 dark:bg-blue-500/10'
                  : 'border-slate-200 bg-slate-50/70 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700/80 dark:bg-slate-950/50 dark:hover:border-slate-600 dark:hover:bg-slate-950/80'
              }`}
            >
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

              <div
                className={`mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl transition-colors ${
                  isDragging
                    ? 'bg-[#2563EB] text-white'
                    : 'bg-white text-[#2563EB] shadow-2xs ring-1 ring-slate-200/90 group-hover:scale-105 dark:bg-slate-900 dark:text-blue-400 dark:ring-slate-700'
                }`}
              >
                <UploadCloud className="h-6 w-6" />
              </div>

              <p className="text-sm font-semibold text-[#0F172A] sm:text-base dark:text-white">
                {isDragging ? t('converter.dropActive') : t('converter.dropTitle')}
              </p>
              <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                {t('converter.dropSubtitle')}
              </p>

              <span className="mt-4 inline-flex items-center rounded-lg border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0F172A] shadow-2xs transition-colors group-hover:border-slate-300 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100">
                {t('converter.browseFiles')}
              </span>
            </div>

            {/* Liste des fichiers sélectionnés avec miniatures d'aperçu */}
            {files.length > 0 && (
              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                      {t('converter.queueTitle')}
                    </h3>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                      {files.length === 1
                        ? t('converter.fileCountOne')
                        : t('converter.fileCountMany', { count: files.length })}
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {analysis.imageFiles.length > 0 && (
                      <button
                        id="converter-compare-btn"
                        type="button"
                        onClick={() => openComparator(analysis.imageFiles[0].id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#2563EB]/30 bg-[#2563EB]/[0.06] px-2.5 py-1 text-xs font-semibold text-[#2563EB] transition-colors hover:bg-[#2563EB]/12 dark:border-blue-500/35 dark:bg-blue-500/10 dark:text-blue-300 dark:hover:bg-blue-500/20"
                      >
                        <ChevronsLeftRight className="h-3.5 w-3.5" />
                        <span>{t('converter.compareButton')}</span>
                      </button>
                    )}

                    <button
                      id="converter-clear-files"
                      type="button"
                      onClick={clearFiles}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t('converter.clearAll')}</span>
                    </button>
                  </div>
                </div>

                <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200/90 bg-slate-50/40 dark:divide-slate-800/80 dark:border-slate-800 dark:bg-slate-950/40">
                  {analysis.enrichedFiles.map((item) => {
                    const isLocked = Boolean(item.requiredEngine);
                    const isUnsupported = !item.category && !isLocked;
                    return (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <FilePreviewThumb item={item} onCompare={openComparator} />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#0F172A] dark:text-slate-100">
                              {item.file.name}
                            </p>
                            <p className="text-xs text-slate-400 tabular-nums dark:text-slate-500">
                              {formatFileSize(item.file.size, lang)}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                              isUnsupported
                                ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                                : isLocked
                                  ? 'bg-[#2563EB]/10 text-[#2563EB] dark:bg-blue-500/20 dark:text-blue-300'
                                  : 'bg-slate-200/70 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {isLocked && <Lock className="h-2.5 w-2.5" />}
                            .{item.ext || '?'}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeFile(item.id)}
                            aria-label={t('converter.removeFile', { name: item.file.name })}
                            className="rounded-lg p-1 text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}

            {/* Encart bienveillant : FFmpeg requis pour les fichiers Audio / Vidéo déposés */}
            {analysis.lockedEngineFiles.length > 0 && (
              <div
                id="converter-engine-required-banner"
                role="status"
                className="flex flex-col gap-3 rounded-xl border border-[#2563EB]/25 bg-[#2563EB]/[0.05] p-4 sm:flex-row sm:items-center sm:justify-between dark:border-blue-500/30 dark:bg-blue-500/10"
              >
                <div className="flex items-start gap-3">
                  <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]/12 text-[#2563EB] dark:bg-blue-500/20 dark:text-blue-300">
                    <Cpu className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#0F172A] dark:text-white">
                      {IS_STANDALONE
                        ? t('converter.engineStandaloneTitle')
                        : t('converter.engineRequiredTitle')}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {t(
                        IS_STANDALONE
                          ? 'converter.engineStandaloneDesc'
                          : 'converter.engineRequiredDesc',
                        {
                          list: analysis.lockedEngineFiles.map((f) => f.file.name).join(', '),
                        },
                      )}
                    </p>
                  </div>
                </div>
                {IS_STANDALONE ? (
                  <a
                    id="converter-standalone-downloads-btn"
                    href="#downloads"
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('converter.engineStandaloneCta')}</span>
                  </a>
                ) : (
                  <button
                    id="converter-install-ffmpeg-btn"
                    type="button"
                    onClick={onOpenEngines}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                  >
                    <Cpu className="h-3.5 w-3.5" />
                    <span>{t('converter.engineInstallCta')}</span>
                  </button>
                )}
              </div>
            )}

            {/* Alerte : erreur backend / Magic Bytes 400 */}
            {convertError && (
              <div
                id="converter-error-alert"
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                  <p className="text-xs leading-relaxed font-medium">{convertError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setConvertError('')}
                  className="rounded-md p-0.5 text-red-500 hover:bg-red-100 dark:hover:bg-red-500/20"
                  aria-label="Close"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Alerte : extensions non supportées */}
            {analysis.unsupportedFiles.length > 0 && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-200 bg-red-50/90 px-4 py-3 text-sm text-red-800 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600 dark:text-red-400" />
                <div>
                  <p className="font-semibold">{t('converter.unsupportedTitle')}</p>
                  <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                    {t('converter.unsupportedDesc', {
                      list: analysis.unsupportedFiles.map((f) => f.file.name).join(', '),
                    })}
                  </p>
                </div>
              </div>
            )}

            {/* Alerte : mélange de catégories incompatibles */}
            {analysis.hasConflict && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-sm text-amber-900 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                <div>
                  <p className="font-semibold">{t('converter.mixedTitle')}</p>
                  <p className="mt-0.5 text-xs leading-relaxed opacity-90">
                    {t('converter.mixedDesc', {
                      categories: analysis.categories
                        .map((cat) => t(`converter.categories.${cat}`))
                        .join(' + '),
                    })}
                  </p>
                </div>
              </div>
            )}

            {/* Sélecteur intelligent du format de sortie + option "Compresser sans convertir" */}
            {(files.length === 0 ||
              analysis.compatibleOutputs.length > 0 ||
              analysis.canUseSameFormat) && (
              <div>
                <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    {t('converter.targetFormatLabel')}
                  </label>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {files.length === 0
                      ? t('converter.targetFormatHintEmpty')
                      : analysis.compatibleOutputs.length > 0 || analysis.canUseSameFormat
                        ? t('converter.targetFormatHintFiltered', {
                            category: analysis.categories
                              .map((cat) => t(`converter.categories.${cat}`))
                              .join(' & '),
                            count:
                              analysis.compatibleOutputs.length +
                              (analysis.canUseSameFormat ? 1 : 0),
                          })
                        : ''}
                  </span>
                </div>

                {files.length === 0 ? (
                  <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 dark:border-slate-800 dark:bg-slate-950/40">
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {Object.values(formatsData.categories || {}).map((cat) => (
                        <div key={cat.id}>
                          <p className="mb-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                            {t(`converter.categories.${cat.id}`)}
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {cat.outputs.map((fmt) => (
                              <button
                                key={`${cat.id}-${fmt}`}
                                type="button"
                                onClick={() => {
                                  setTargetFormat(fmt);
                                  setActivePresetId(null);
                                }}
                                className={`rounded-lg px-2.5 py-1 font-mono text-xs font-semibold uppercase transition-colors ${
                                  activeTargetFormat === fmt
                                    ? 'bg-[#2563EB] text-white'
                                    : 'bg-white text-slate-600 ring-1 ring-slate-200/90 hover:text-[#0F172A] dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                                }`}
                              >
                                .{fmt}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                    </div>

                    {/* Ruban discret des formats Audio/Vidéo déblocables via FFmpeg */}
                    {lockedCategoriesList.length > 0 && (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/70 pt-3 dark:border-slate-800">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                            <Lock className="h-3 w-3" />
                            <span>{t('converter.lockedRibbonLabel')}</span>
                          </span>
                          {['mp4', 'webm', 'mov', 'gif', 'mp3', 'wav', 'ogg', 'flac'].map((fmt) => (
                            <span
                              key={fmt}
                              className="rounded-md border border-slate-200/80 bg-white/70 px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-slate-400 dark:border-slate-800 dark:bg-slate-900/70 dark:text-slate-500"
                            >
                              .{fmt}
                            </span>
                          ))}
                        </div>
                        <button
                          id="converter-unlock-ffmpeg-link"
                          type="button"
                          onClick={onOpenEngines}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[#2563EB] transition-colors hover:text-[#1D4ED8] dark:text-blue-400 dark:hover:text-blue-300"
                        >
                          <Cpu className="h-3.5 w-3.5" />
                          <span>{t('converter.lockedRibbonAction')}</span>
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                <div className="flex flex-wrap gap-2">
                  {analysis.canUseSameFormat && (
                    <button
                      id="target-format-same"
                      type="button"
                      onClick={() => {
                        setTargetFormat('same');
                        setActivePresetId(null);
                      }}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all duration-150 ${
                        activeTargetFormat === 'same'
                          ? 'bg-[#2563EB] text-white shadow-sm ring-2 ring-[#2563EB]/25'
                          : 'border border-slate-200 bg-white text-[#0F172A] hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:hover:border-slate-600'
                      }`}
                    >
                      <Minimize2 className="h-3.5 w-3.5" />
                      <span>{t('converter.sameFormatButton')}</span>
                    </button>
                  )}

                  {analysis.compatibleOutputs.map((fmt) => {
                    const selected = activeTargetFormat === fmt;
                    return (
                      <button
                        key={fmt}
                        id={`target-format-${fmt}`}
                        type="button"
                        onClick={() => {
                          setTargetFormat(fmt);
                          setActivePresetId(null);
                        }}
                        className={`rounded-xl px-4 py-2 font-mono text-xs font-semibold uppercase transition-all duration-150 ${
                          selected
                            ? 'bg-[#2563EB] text-white shadow-sm ring-2 ring-[#2563EB]/25'
                            : 'border border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:border-slate-600'
                        }`}
                      >
                        .{fmt}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            )}

            {/* Options de conversion : Qualité, Archive ZIP, Fusion PDF conditionnelle */}
            <div className="space-y-4 border-t border-slate-100 pt-5 dark:border-slate-800">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {t('converter.optionsTitle')}
              </h3>

              {/* Curseur Qualité 10-100% */}
              <div className="rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 dark:border-slate-800 dark:bg-slate-950/40">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="converter-quality-slider"
                    className="text-sm font-medium text-[#0F172A] dark:text-slate-100"
                  >
                    {t('converter.qualityLabel')}
                  </label>
                  <span className="rounded-md bg-white px-2.5 py-0.5 font-mono text-xs font-semibold text-[#2563EB] ring-1 ring-slate-200/80 tabular-nums dark:bg-slate-900 dark:text-blue-400 dark:ring-slate-700">
                    {quality}%
                  </span>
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
                  className="sift-range mt-3 w-full bg-slate-200 dark:bg-slate-800"
                />
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500">
                  <span>10%</span>
                  <span className="hidden sm:inline">{t('converter.qualityHint')}</span>
                  <span>100%</span>
                </div>
              </div>

              {/* Toggles asZip & mergePdf (conditionnel) */}
              <div className={`grid gap-3 ${showMergePdf ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
                <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/50 p-4 transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700">
                  <div className="flex items-start gap-2.5">
                    <Archive className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-blue-400" />
                    <div>
                      <p className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
                        {t('converter.asZipLabel')}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {autoZipNotice ? t('converter.asZipAutoNote') : t('converter.asZipHint')}
                      </p>
                    </div>
                  </div>
                  <input
                    id="converter-aszip-toggle"
                    type="checkbox"
                    checked={asZip || autoZipNotice}
                    disabled={autoZipNotice}
                    onChange={(e) => {
                      setAsZip(e.target.checked);
                      setActivePresetId(null);
                    }}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#2563EB] disabled:opacity-60"
                  />
                </label>

                {showMergePdf && (
                  <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-[#2563EB]/35 bg-[#2563EB]/[0.04] p-4 transition-colors hover:border-[#2563EB]/60 dark:border-blue-500/40 dark:bg-blue-500/[0.08]">
                    <div className="flex items-start gap-2.5">
                      <Layers className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-blue-400" />
                      <div>
                        <p className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
                          {t('converter.mergePdfLabel')}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {t('converter.mergePdfHint')}
                        </p>
                      </div>
                    </div>
                    <input
                      id="converter-mergepdf-toggle"
                      type="checkbox"
                      checked={effectiveMergePdf}
                      onChange={(e) => setMergePdf(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#2563EB]"
                    />
                  </label>
                )}
              </div>

              {/* Panneau repliable : Options avancées (fermé par défaut) */}
              <div className="overflow-hidden rounded-xl border border-slate-200/85 bg-slate-50/40 dark:border-slate-800 dark:bg-slate-950/35">
                <button
                  id="advanced-options-toggle"
                  type="button"
                  aria-expanded={advancedOpen}
                  onClick={() => setAdvancedOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-slate-100/70 dark:hover:bg-slate-900/60"
                >
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-slate-500 dark:text-slate-400" />
                    <span className="text-sm font-medium text-[#0F172A] dark:text-slate-100">
                      {t('converter.advancedTitle')}
                    </span>
                    {hasCustomAdvanced && (
                      <span className="rounded-full bg-[#2563EB]/10 px-2 py-0.5 text-[11px] font-semibold text-[#2563EB] dark:bg-blue-500/20 dark:text-blue-300">
                        {t('converter.advancedActive')}
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-slate-400 transition-transform duration-150 ${
                      advancedOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {advancedOpen && (
                  <div className="space-y-4 border-t border-slate-200/70 px-4 py-4 dark:border-slate-800">
                    {/* Redimensionnement proportionnel */}
                    <div>
                      <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                        {t('converter.resizeLabel')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                        {t('converter.resizeHint')}
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="advanced-max-width"
                            className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                          >
                            {t('converter.maxWidthLabel')}
                          </label>
                          <input
                            id="advanced-max-width"
                            type="number"
                            min={1}
                            max={16000}
                            value={maxWidth}
                            onChange={(e) => setMaxWidth(e.target.value)}
                            placeholder="1920"
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-[#0F172A] outline-none placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="advanced-max-height"
                            className="mb-1 block text-[11px] font-medium text-slate-500 dark:text-slate-400"
                          >
                            {t('converter.maxHeightLabel')}
                          </label>
                          <input
                            id="advanced-max-height"
                            type="number"
                            min={1}
                            max={16000}
                            value={maxHeight}
                            onChange={(e) => setMaxHeight(e.target.value)}
                            placeholder="1080"
                            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-[#0F172A] outline-none placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Confidentialité : Strip EXIF / GPS */}
                    <label className="flex cursor-pointer items-start justify-between gap-3 rounded-lg border border-slate-200/80 bg-white px-3.5 py-3 dark:border-slate-800 dark:bg-slate-900/70">
                      <div className="flex items-start gap-2.5">
                        <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[#2563EB] dark:text-blue-400" />
                        <div>
                          <p className="text-xs font-semibold text-[#0F172A] dark:text-slate-100">
                            {t('converter.stripMetadataLabel')}
                          </p>
                          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                            {t('converter.stripMetadataHint')}
                          </p>
                        </div>
                      </div>
                      <input
                        id="advanced-strip-metadata"
                        type="checkbox"
                        checked={stripMetadata}
                        onChange={(e) => setStripMetadata(e.target.checked)}
                        className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#2563EB]"
                      />
                    </label>

                    {/* Renommage par lot */}
                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="advanced-rename-pattern"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300"
                        >
                          <Tag className="h-3.5 w-3.5 text-[#2563EB] dark:text-blue-400" />
                          <span>{t('converter.renameLabel')}</span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          {['{name}', '{date}', '{index}'].map((token) => (
                            <button
                              key={token}
                              id={`insert-token-${token.slice(1, -1)}`}
                              type="button"
                              onClick={() => insertRenameToken(token)}
                              className="rounded-md border border-slate-200 bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-slate-600 transition-colors hover:border-[#2563EB] hover:text-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-blue-400 dark:hover:text-blue-300"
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
                        className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-[#0F172A] outline-none placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:placeholder:text-slate-500"
                      />

                      <p
                        id="advanced-rename-preview"
                        className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400"
                      >
                        {t('converter.renamePreview')}{' '}
                        <span className="font-mono font-semibold text-[#0F172A] dark:text-slate-200">
                          {renamePreviewFilename}
                        </span>
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Bouton principal Convertir */}
            <div className="pt-1">
              <button
                id="converter-submit-btn"
                type="button"
                disabled={!canConvert}
                onClick={handleConvert}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition-all duration-150 hover:bg-[#1D4ED8] hover:shadow-md focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 active:scale-[0.995] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none dark:disabled:bg-slate-800 dark:disabled:text-slate-500"
              >
                {converting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>{t('converter.convertingButton')}</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    <span>
                      {files.length > 1
                        ? t('converter.convertButtonCount', { count: files.length })
                        : t('converter.convertButton')}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Colonne droite : Mes Presets sauvegardés (CRUD SQLite) */}
          <div className="lg:col-span-4">
            <PresetsPanel
              presets={presets}
              loading={presetsLoading}
              activePresetId={activePresetId}
              onApplyPreset={handleApplyPreset}
              onCreateClick={() => {
                setEditingPreset(null);
                setModalOpen(true);
              }}
              onEditClick={(preset) => {
                setEditingPreset(preset);
                setModalOpen(true);
              }}
              onDeletePreset={handleDeletePreset}
            />
          </div>
        </div>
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
    </section>
  );
}
