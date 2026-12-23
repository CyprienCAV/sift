import {
  AlertTriangle,
  Archive,
  CheckCircle2,
  ChevronDown,
  ChevronsLeftRight,
  Cpu,
  Database,
  Download,
  Edit3,
  FileImage,
  FileText,
  Film,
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
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FALLBACK_FORMATS, IS_STANDALONE, api, getApiBaseUrl } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import {
  getPendingCliFiles,
  isTauriDesktop,
  onOpenFiles,
  readCliFile,
} from '../utils/desktopBridge.js';
import CompareSliderModal from './CompareSliderModal.jsx';
import PresetModal from './PresetModal.jsx';
import PresetsPanel from './PresetsPanel.jsx';
import ToggleSwitch from './ToggleSwitch.jsx';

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
  if (quality <= 55) return 'light';
  if (quality <= 80) return 'balanced';
  return 'high';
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

export default function ConverterSection({
  shellMode = 'web',
  apiOnline,
  formatsRefreshKey = 0,
  onOpenEngines,
  onRetryHealth,
  onNotify,
  onConversionSuccess,
  onCliFilesFocus,
}) {
  const isDesktopShell = shellMode === 'desktop';
  const { lang, t } = useLanguage();
  const { preferences, isCompact } = usePreferences();
  const fileInputRef = useRef(null);
  const filesRef = useRef([]);
  const dragCounterRef = useRef(0);

  const [formatsData, setFormatsData] = useState(FALLBACK_FORMATS);
  const [presets, setPresets] = useState([]);
  const [presetsLoading, setPresetsLoading] = useState(true);

  const [files, setFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [windowDragOver, setWindowDragOver] = useState(false);
  const [formatCategoryTab, setFormatCategoryTab] = useState('image');
  const [targetFormat, setTargetFormat] = useState('');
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
  const [convertError, setConvertError] = useState('');
  const [lastResult, setLastResult] = useState(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState(null);

  // Comparateur Avant / Après
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareFileId, setCompareFileId] = useState('');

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

  const activeCategoryTab = useMemo(() => {
    if (categoryList.some((c) => c.id === formatCategoryTab)) {
      return formatCategoryTab;
    }
    return categoryList[0]?.id || 'image';
  }, [categoryList, formatCategoryTab]);

  const activeCategoryOutputs = useMemo(() => {
    const found = categoryList.find((c) => c.id === activeCategoryTab);
    return found ? Array.from(new Set(found.outputs || [])) : [];
  }, [categoryList, activeCategoryTab]);

  const allOutputFormats = useMemo(() => {
    return Array.from(new Set(categoryList.flatMap((cat) => cat.outputs || [])));
  }, [categoryList]);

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
    setLastResult(null);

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
    setLastResult(null);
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

      setLastResult({
        filename,
        size: blob.size,
        count: files.length,
      });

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
  const qualityTier = getQualityTier(quality);

  const renderFormatSelector = (compactMode = false) => {
    if (
      files.length > 0 &&
      analysis.compatibleOutputs.length === 0 &&
      !analysis.canUseSameFormat
    ) {
      return null;
    }

    return (
      <div
        className={
          compactMode
            ? 'shrink-0 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-3.5'
            : ''
        }
      >
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <label className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
            {t('converter.targetFormatLabel')}
          </label>
          <span className="text-[11px] text-[var(--text-muted)]">
            {files.length === 0
              ? t('converter.targetFormatHintEmpty')
              : t('converter.targetFormatHintFiltered', {
                  category: analysis.categories
                    .map((cat) => t(`converter.categories.${cat}`))
                    .join(' & '),
                  count: analysis.compatibleOutputs.length + (analysis.canUseSameFormat ? 1 : 0),
                })}
          </span>
        </div>

        {files.length === 0 ? (
          <div className="space-y-2.5">
            {/* Onglets de catégorie propres — supprime tout doublon visuel sur .PDF */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-1">
              {categoryList.map((cat) => {
                const active = activeCategoryTab === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setFormatCategoryTab(cat.id)}
                    className={`relative rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      active
                        ? 'text-[var(--text-primary)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {active ? (
                      <motion.span
                        layoutId={compactMode ? 'desktop-format-cat-pill' : 'web-format-cat-pill'}
                        transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                        className="absolute inset-0 rounded-lg border border-[var(--border-hover)] bg-[var(--bg-card)] shadow-2xs"
                      />
                    ) : null}
                    <span className="relative z-10">{t(`converter.categories.${cat.id}`)}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {activeCategoryOutputs.map((fmt) => {
                const selected = activeTargetFormat === fmt;
                return (
                  <button
                    key={`${activeCategoryTab}-${fmt}`}
                    type="button"
                    onClick={() => {
                      setTargetFormat(fmt);
                      setActivePresetId(null);
                    }}
                    className={`rounded-lg px-2.5 py-1 font-mono text-xs font-semibold uppercase transition-all ${
                      selected
                        ? 'text-white shadow-xs'
                        : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]'
                    }`}
                    style={selected ? { backgroundColor: 'var(--accent)' } : undefined}
                  >
                    .{fmt}
                  </button>
                );
              })}
            </div>

            {lockedCategoriesList.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)]">
                    <Lock className="h-3 w-3" />
                    <span>{t('converter.lockedRibbonLabel')}</span>
                  </span>
                  {['mp4', 'webm', 'mov', 'gif', 'mp3', 'wav'].map((fmt) => (
                    <span
                      key={fmt}
                      className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase text-[var(--text-muted)]"
                    >
                      .{fmt}
                    </span>
                  ))}
                </div>
                <button
                  id="converter-unlock-ffmpeg-link"
                  type="button"
                  onClick={onOpenEngines}
                  className="inline-flex items-center gap-1 text-xs font-semibold transition-opacity hover:opacity-80"
                  style={{ color: 'var(--accent)' }}
                >
                  <Cpu className="h-3.5 w-3.5" />
                  <span>{t('converter.lockedRibbonAction')}</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {analysis.canUseSameFormat && (
              <button
                id="target-format-same"
                type="button"
                onClick={() => {
                  setTargetFormat('same');
                  setActivePresetId(null);
                }}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all ${
                  activeTargetFormat === 'same'
                    ? 'text-white shadow-sm'
                    : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-primary)] hover:border-[var(--border-hover)]'
                }`}
                style={
                  activeTargetFormat === 'same'
                    ? { backgroundColor: 'var(--accent)' }
                    : undefined
                }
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
                  className={`rounded-xl px-3.5 py-1.5 font-mono text-xs font-semibold uppercase transition-all ${
                    selected
                      ? 'text-white shadow-sm'
                      : 'border border-[var(--border-subtle)] bg-[var(--bg-card)] text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]'
                  }`}
                  style={selected ? { backgroundColor: 'var(--accent)' } : undefined}
                >
                  .{fmt}
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  // =========================================================================
  // VUE DESKTOP STUDIO (1 ÉCRAN 1280×720 SANS SCROLL GLOBAL, 2 PANNEAUX)
  // =========================================================================
  if (isDesktopShell) {
    return (
      <section
        id="converter"
        className={`relative flex h-full min-h-0 w-full flex-col overflow-hidden ${
          isCompact ? 'p-3' : 'p-4'
        }`}
      >
        {/* Input file caché */}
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

        {/* Overlay Drag & Drop plein écran animé */}
        <AnimatePresence>
          {windowDragOver ? (
            <motion.div
              id="desktop-drag-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.15 }}
              onDrop={handleDrop}
              onDragOver={(e) => e.preventDefault()}
              className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-app)]/80 p-8 backdrop-blur-md"
            >
              <motion.div
                initial={{ scale: 0.94, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                exit={{ scale: 0.96, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 28 }}
                className="flex h-full max-h-[420px] w-full max-w-2xl flex-col items-center justify-center rounded-3xl border-2 border-dashed bg-[var(--bg-panel)]/95 p-10 text-center shadow-2xl"
                style={{
                  borderColor: 'var(--accent)',
                  boxShadow: '0 0 0 6px var(--accent-soft), 0 24px 64px rgba(0,0,0,0.45)',
                }}
              >
                <div
                  className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl text-white shadow-lg"
                  style={{ backgroundColor: 'var(--accent)' }}
                >
                  <UploadCloud className="h-8 w-8" />
                </div>
                <p className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
                  {t('converter.dropActive')}
                </p>
                <p className="mt-1.5 text-sm text-[var(--text-secondary)]">
                  {t('converter.dropSubtitle')}
                </p>
              </motion.div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {/* Alerte API hors ligne */}
        {!apiOnline && (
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

        {/* Grille 2 panneaux équilibrés (~62% gauche / ~38% droite) */}
        <div className="grid min-h-0 flex-1 grid-cols-12 gap-3.5 overflow-hidden">
          {/* PANNEAU GAUCHE (~62%) : Dropzone + File d'attente scrollable + Format cible */}
          <div className="col-span-12 flex min-h-0 flex-col gap-3 overflow-hidden lg:col-span-7">
            {/* Zone de dépôt : spacieuse à vide, compacte dès qu'il y a des fichiers */}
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
              className={`group shrink-0 cursor-pointer rounded-2xl border-2 border-dashed transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] ${
                files.length > 0
                  ? 'flex items-center justify-between gap-3 px-4 py-2.5'
                  : 'flex flex-1 flex-col items-center justify-center px-6 py-8 text-center'
              }`}
              style={{
                borderColor: isDragging ? 'var(--accent)' : 'var(--border-hover)',
                backgroundColor: isDragging ? 'var(--accent-soft)' : 'var(--bg-panel)',
              }}
            >
              {files.length > 0 ? (
                <>
                  <div className="flex items-center gap-2.5">
                    <div
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      <UploadCloud className="h-4 w-4" />
                    </div>
                    <div className="text-left">
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {t('converter.addMoreFiles')}
                      </p>
                      <p className="text-[11px] text-[var(--text-muted)]">
                        {t('converter.dropSubtitle')}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-semibold text-[var(--text-primary)]">
                    {t('converter.browseFiles')}
                  </span>
                </>
              ) : (
                <>
                  <div
                    className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl transition-transform group-hover:scale-105"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <UploadCloud className="h-6 w-6" />
                  </div>
                  <p className="text-sm font-semibold text-[var(--text-primary)]">
                    {isDragging ? t('converter.dropActive') : t('converter.dropTitle')}
                  </p>
                  <p className="mt-1 max-w-md text-xs text-[var(--text-muted)]">
                    {t('converter.dropSubtitle')}
                  </p>
                  <span className="mt-4 inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-hover)] bg-[var(--bg-card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] shadow-2xs">
                    {t('converter.browseFiles')}
                  </span>
                </>
              )}
            </div>

            {/* Alertes compactes */}
            {analysis.lockedEngineFiles.length > 0 && (
              <div
                id="converter-engine-required-banner"
                role="status"
                className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-[var(--accent-ring)] px-3.5 py-2.5"
                style={{ backgroundColor: 'var(--accent-soft)' }}
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <Cpu className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                  <p className="truncate text-xs font-medium text-[var(--text-primary)]">
                    {t('converter.engineRequiredTitle')} —{' '}
                    <span className="text-[var(--text-secondary)]">
                      {analysis.lockedEngineFiles.map((f) => f.file.name).join(', ')}
                    </span>
                  </p>
                </div>
                <button
                  id="converter-install-ffmpeg-btn"
                  type="button"
                  onClick={onOpenEngines}
                  className="sift-btn-accent shrink-0 rounded-lg px-3 py-1.5 text-xs font-semibold"
                >
                  {t('converter.engineInstallCta')}
                </button>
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

            {/* File de fichiers scrollable en interne */}
            {files.length > 0 && (
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)]">
                <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
                      {t('converter.queueTitle')}
                    </span>
                    <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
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
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t('converter.clearAll')}</span>
                    </button>
                  </div>
                </div>

                <ul className="sift-scroll flex-1 divide-y divide-[var(--border-subtle)] overflow-y-auto">
                  <AnimatePresence initial={false}>
                    {analysis.enrichedFiles.map((item) => {
                      const isLocked = Boolean(item.requiredEngine);
                      const isUnsupported = !item.category && !isLocked;
                      return (
                        <motion.li
                          key={item.id}
                          initial={{ opacity: 0, x: -8 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: 12, height: 0 }}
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
                </ul>
              </div>
            )}

            {/* Sélecteur de format propre sans doublon */}
            {renderFormatSelector(true)}
          </div>

          {/* PANNEAU DROIT (~38%) : Inspecteur type Figma / HandBrake + Footer fixe */}
          <aside className="col-span-12 flex min-h-0 flex-col overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] lg:col-span-5">
            {/* Corps scrollable de l'inspecteur */}
            <div
              className={`sift-scroll flex-1 overflow-y-auto ${
                isCompact ? 'space-y-3 p-3' : 'space-y-3.5 p-4'
              }`}
            >
              {/* Presets rapides en chips */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-[var(--text-muted)]">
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
                    className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-secondary)] transition-colors hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
                  >
                    <Plus className="h-3 w-3" />
                    <span>{t('converter.savePresetChip')}</span>
                  </button>
                </div>

                {presetsLoading ? (
                  <div className="flex gap-1.5">
                    <div className="h-7 w-24 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
                    <div className="h-7 w-28 animate-pulse rounded-lg bg-[var(--bg-subtle)]" />
                  </div>
                ) : presets.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)]">{t('presets.empty')}</p>
                ) : (
                  <div className="flex flex-wrap gap-1.5">
                    {presets.map((preset) => {
                      const active = activePresetId === preset.id;
                      return (
                        <div
                          key={preset.id}
                          className={`group inline-flex items-center rounded-lg border text-xs transition-colors ${
                            active
                              ? 'border-[var(--accent)]'
                              : 'border-[var(--border-subtle)] bg-[var(--bg-card)] hover:border-[var(--border-hover)]'
                          }`}
                          style={active ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                        >
                          <button
                            type="button"
                            onClick={() => handleApplyPreset(preset)}
                            className="flex items-center gap-1.5 px-2.5 py-1 text-left font-medium text-[var(--text-primary)]"
                          >
                            <span className="max-w-[130px] truncate">{preset.name}</span>
                            <span
                              className="font-mono text-[10px] font-semibold uppercase"
                              style={{ color: 'var(--accent)' }}
                            >
                              {preset.target_format === 'same'
                                ? 'OPT'
                                : `.${preset.target_format}`}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPreset(preset);
                              setModalOpen(true);
                            }}
                            aria-label={t('presets.edit')}
                            className="px-1 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-[var(--text-primary)] group-hover:opacity-100"
                          >
                            <Edit3 className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeletePreset(preset.id)}
                            aria-label={t('presets.delete')}
                            className="pr-1.5 text-[var(--text-muted)] opacity-0 transition-opacity hover:text-red-500 group-hover:opacity-100"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Curseur Qualité / Compression + indicateur estimatif */}
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-3">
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
                    <span
                      className="rounded-md px-2 py-0.5 font-mono text-xs font-bold tabular-nums"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {quality}%
                    </span>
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
                  className="sift-range mt-2.5 w-full bg-[var(--bg-subtle)]"
                />
                <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] text-[var(--text-muted)]">
                  <span>10%</span>
                  <span className="font-sans">{t('converter.qualityEstimateHint')}</span>
                  <span>100%</span>
                </div>
              </div>

              {/* Toggles natifs animés */}
              <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                <div className="flex items-center justify-between gap-3 px-3 py-2.5">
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
                    checked={asZip || autoZipNotice}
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
                      <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Layers className="h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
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

                <div className="flex items-center justify-between gap-3 px-3 py-2.5">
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

              {/* Accordéon animé : Options avancées (Redimensionnement + Renommage) */}
              <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)]">
                <button
                  id="advanced-options-toggle"
                  type="button"
                  aria-expanded={advancedOpen}
                  onClick={() => setAdvancedOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
                >
                  <span className="flex items-center gap-2 text-xs font-semibold text-[var(--text-primary)]">
                    <SlidersHorizontal className="h-3.5 w-3.5 text-[var(--text-muted)]" />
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
                      <div className="space-y-3 p-3">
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

            {/* Footer fixé en bas sans scroll : barre de progression + résultat + gros CTA Convertir */}
            <div className="shrink-0 space-y-2.5 border-t border-[var(--border-subtle)] bg-[var(--bg-card)] p-3.5">
              {/* Barre de progression animée pendant la conversion */}
              <AnimatePresence>
                {converting && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    className="overflow-hidden"
                  >
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-subtle)]">
                      <motion.div
                        className="h-full w-2/5 rounded-full"
                        style={{ backgroundColor: 'var(--accent)' }}
                        animate={{ x: ['-100%', '260%'] }}
                        transition={{ repeat: Infinity, duration: 1.1, ease: 'easeInOut' }}
                      />
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Bandeau résultat rapide */}
              <AnimatePresence>
                {lastResult && !converting && (
                  <motion.div
                    initial={{ opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    className="flex items-center justify-between gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300"
                  >
                    <span className="flex min-w-0 items-center gap-1.5 font-medium">
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate font-mono">{lastResult.filename}</span>
                    </span>
                    {analysis.imageFiles.length > 0 && (
                      <button
                        type="button"
                        onClick={() => openComparator(analysis.imageFiles[0].id)}
                        className="shrink-0 rounded-md bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold hover:bg-emerald-500/25"
                      >
                        {t('converter.compareButton')}
                      </button>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>

              <motion.button
                id="converter-submit-btn"
                type="button"
                disabled={!canConvert}
                whileTap={canConvert ? { scale: 0.985 } : undefined}
                onClick={handleConvert}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                  canConvert
                    ? 'sift-btn-accent'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                }`}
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
      </section>
    );
  }

  // =========================================================================
  // VUE WEB CLASSIQUE / GITHUB PAGES (100 % RÉTROCOMPATIBLE + DESIGN AFFINÉ)
  // =========================================================================
  return (
    <section
      id="converter"
      className="border-b border-[var(--border-subtle)] bg-[var(--bg-app)] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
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
            {t('converter.subtitle')}
          </p>
        </div>

        {!apiOnline && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200">
            <div className="flex items-center gap-2.5">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
              <span>{t('converter.apiOfflineBanner', { url: getApiBaseUrl() || '/api' })}</span>
            </div>
            <button
              type="button"
              onClick={() => {
                onRetryHealth?.();
                loadBackendData();
              }}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-500/15 px-3 py-1.5 text-xs font-semibold hover:bg-amber-500/25"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>{t('converter.retry')}</span>
            </button>
          </div>
        )}

        <div className="mt-8 grid items-start gap-6 lg:grid-cols-12">
          <div className="space-y-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5 shadow-2xs sm:p-7 lg:col-span-8">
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
              className="group flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed px-6 py-10 text-center transition-all duration-150 focus:outline-none focus:ring-2 focus:ring-[var(--accent-ring)]"
              style={{
                borderColor: isDragging ? 'var(--accent)' : 'var(--border-hover)',
                backgroundColor: isDragging ? 'var(--accent-soft)' : 'var(--bg-app)',
              }}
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
                className="mb-3.5 flex h-12 w-12 items-center justify-center rounded-2xl transition-transform group-hover:scale-105"
                style={{
                  backgroundColor: isDragging ? 'var(--accent)' : 'var(--accent-soft)',
                  color: isDragging ? '#FFFFFF' : 'var(--accent)',
                }}
              >
                <UploadCloud className="h-6 w-6" />
              </div>

              <p className="text-sm font-semibold text-[var(--text-primary)] sm:text-base">
                {isDragging ? t('converter.dropActive') : t('converter.dropTitle')}
              </p>
              <p className="mt-1 text-xs text-[var(--text-muted)]">{t('converter.dropSubtitle')}</p>

              <span className="mt-4 inline-flex items-center rounded-lg border border-[var(--border-hover)] bg-[var(--bg-card)] px-3.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] shadow-2xs">
                {t('converter.browseFiles')}
              </span>
            </div>

            {files.length > 0 && (
              <div>
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                      {t('converter.queueTitle')}
                    </h3>
                    <span className="rounded-full bg-[var(--bg-subtle)] px-2 py-0.5 text-xs font-semibold text-[var(--text-secondary)] tabular-nums">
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
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--accent-ring)] px-2.5 py-1 text-xs font-semibold transition-opacity hover:opacity-85"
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
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] transition-colors hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t('converter.clearAll')}</span>
                    </button>
                  </div>
                </div>

                <ul className="sift-scroll max-h-64 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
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
                            <p className="truncate text-sm font-medium text-[var(--text-primary)]">
                              {item.file.name}
                            </p>
                            <p className="font-mono text-xs text-[var(--text-muted)] tabular-nums">
                              {formatFileSize(item.file.size, lang)}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${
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
                            className="rounded-lg p-1 text-[var(--text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10"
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

            {analysis.lockedEngineFiles.length > 0 && (
              <div
                id="converter-engine-required-banner"
                role="status"
                className="flex flex-col gap-3 rounded-xl border border-[var(--accent-ring)] p-4 sm:flex-row sm:items-center sm:justify-between"
                style={{ backgroundColor: 'var(--accent-soft)' }}
              >
                <div className="flex items-start gap-3">
                  <div
                    className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                    style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent)' }}
                  >
                    <Cpu className="h-4 w-4" />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[var(--text-primary)]">
                      {IS_STANDALONE
                        ? t('converter.engineStandaloneTitle')
                        : t('converter.engineRequiredTitle')}
                    </p>
                    <p className="mt-0.5 text-xs leading-relaxed text-[var(--text-secondary)]">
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
                    className="sift-btn-accent inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>{t('converter.engineStandaloneCta')}</span>
                  </a>
                ) : (
                  <button
                    id="converter-install-ffmpeg-btn"
                    type="button"
                    onClick={onOpenEngines}
                    className="sift-btn-accent inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
                  >
                    <Cpu className="h-3.5 w-3.5" />
                    <span>{t('converter.engineInstallCta')}</span>
                  </button>
                )}
              </div>
            )}

            {convertError && (
              <div
                id="converter-error-alert"
                role="alert"
                className="flex items-start justify-between gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-200"
              >
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                  <p className="text-xs font-medium leading-relaxed">{convertError}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setConvertError('')}
                  className="rounded-md p-0.5 text-red-500 hover:bg-red-500/15"
                  aria-label="Close"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {analysis.unsupportedFiles.length > 0 && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-700 dark:text-red-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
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

            {analysis.hasConflict && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-800 dark:text-amber-200"
              >
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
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

            {renderFormatSelector(false)}

            <div className="space-y-4 border-t border-[var(--border-subtle)] pt-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                {t('converter.optionsTitle')}
              </h3>

              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="converter-quality-slider"
                    className="text-sm font-medium text-[var(--text-primary)]"
                  >
                    {t('converter.qualityLabel')}
                  </label>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-[var(--bg-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--text-secondary)]">
                      {t(`converter.qualityTiers.${qualityTier}`)}
                    </span>
                    <span
                      className="rounded-md px-2.5 py-0.5 font-mono text-xs font-semibold tabular-nums"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {quality}%
                    </span>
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
                  className="sift-range mt-3 w-full bg-[var(--bg-subtle)]"
                />
                <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                  <span>10%</span>
                  <span className="hidden sm:inline">{t('converter.qualityHint')}</span>
                  <span>100%</span>
                </div>
              </div>

              <div className={`grid gap-3 ${showMergePdf ? 'sm:grid-cols-2' : 'grid-cols-1'}`}>
                <div className="flex items-start justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-4">
                  <div className="flex items-start gap-2.5">
                    <Archive className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                    <div>
                      <p className="text-sm font-medium text-[var(--text-primary)]">
                        {t('converter.asZipLabel')}
                      </p>
                      <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                        {autoZipNotice ? t('converter.asZipAutoNote') : t('converter.asZipHint')}
                      </p>
                    </div>
                  </div>
                  <ToggleSwitch
                    id="converter-aszip-toggle"
                    checked={asZip || autoZipNotice}
                    disabled={autoZipNotice}
                    ariaLabel={t('converter.asZipLabel')}
                    onChange={(next) => {
                      setAsZip(next);
                      setActivePresetId(null);
                    }}
                  />
                </div>

                {showMergePdf && (
                  <div
                    className="flex items-start justify-between gap-3 rounded-xl border border-[var(--accent-ring)] p-4"
                    style={{ backgroundColor: 'var(--accent-soft)' }}
                  >
                    <div className="flex items-start gap-2.5">
                      <Layers className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                      <div>
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          {t('converter.mergePdfLabel')}
                        </p>
                        <p className="mt-0.5 text-xs text-[var(--text-secondary)]">
                          {t('converter.mergePdfHint')}
                        </p>
                      </div>
                    </div>
                    <ToggleSwitch
                      id="converter-mergepdf-toggle"
                      checked={effectiveMergePdf}
                      ariaLabel={t('converter.mergePdfLabel')}
                      onChange={setMergePdf}
                    />
                  </div>
                )}
              </div>

              <div className="overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
                <button
                  id="advanced-options-toggle"
                  type="button"
                  aria-expanded={advancedOpen}
                  onClick={() => setAdvancedOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-black/[0.03] dark:hover:bg-white/[0.03]"
                >
                  <div className="flex items-center gap-2">
                    <SlidersHorizontal className="h-4 w-4 text-[var(--text-muted)]" />
                    <span className="text-sm font-medium text-[var(--text-primary)]">
                      {t('converter.advancedTitle')}
                    </span>
                    {hasCustomAdvanced && (
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        {t('converter.advancedActive')}
                      </span>
                    )}
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 text-[var(--text-muted)] transition-transform duration-150 ${
                      advancedOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {advancedOpen && (
                  <div className="space-y-4 border-t border-[var(--border-subtle)] px-4 py-4">
                    <div>
                      <p className="text-xs font-semibold text-[var(--text-primary)]">
                        {t('converter.resizeLabel')}
                      </p>
                      <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        {t('converter.resizeHint')}
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-3">
                        <div>
                          <label
                            htmlFor="advanced-max-width"
                            className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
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
                            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor="advanced-max-height"
                            className="mb-1 block text-[11px] font-medium text-[var(--text-muted)]"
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
                            className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-start justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-3">
                      <div className="flex items-start gap-2.5">
                        <Shield className="mt-0.5 h-4 w-4 shrink-0" style={{ color: 'var(--accent)' }} />
                        <div>
                          <p className="text-xs font-semibold text-[var(--text-primary)]">
                            {t('converter.stripMetadataLabel')}
                          </p>
                          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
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

                    <div>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label
                          htmlFor="advanced-rename-pattern"
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]"
                        >
                          <Tag className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                          <span>{t('converter.renameLabel')}</span>
                        </label>
                        <div className="flex items-center gap-1.5">
                          {['{name}', '{date}', '{index}'].map((token) => (
                            <button
                              key={token}
                              id={`insert-token-${token.slice(1, -1)}`}
                              type="button"
                              onClick={() => insertRenameToken(token)}
                              className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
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
                        className="mt-2 w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                      />

                      <p
                        id="advanced-rename-preview"
                        className="mt-1.5 text-[11px] text-[var(--text-muted)]"
                      >
                        {t('converter.renamePreview')}{' '}
                        <span className="font-mono font-semibold text-[var(--text-primary)]">
                          {renamePreviewFilename}
                        </span>
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            <div className="pt-1">
              <motion.button
                id="converter-submit-btn"
                type="button"
                disabled={!canConvert}
                whileTap={canConvert ? { scale: 0.99 } : undefined}
                onClick={handleConvert}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-xl px-6 py-3.5 text-sm font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-45 ${
                  canConvert
                    ? 'sift-btn-accent'
                    : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                }`}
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
              </motion.button>
            </div>
          </div>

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
