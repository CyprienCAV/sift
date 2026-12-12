import {
  AlertTriangle,
  Archive,
  Database,
  Download,
  FileImage,
  FileText,
  Layers,
  Loader2,
  RefreshCw,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { API_BASE_URL, FALLBACK_FORMATS, api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import PresetModal from './PresetModal.jsx';
import PresetsPanel from './PresetsPanel.jsx';

function getFileExtension(filename) {
  const parts = String(filename || '').split('.');
  if (parts.length < 2) return '';
  return parts.pop().trim().toLowerCase();
}

function formatFileSize(bytes) {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} Ko`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} Mo`;
}

function getCategoryIcon(category) {
  if (category === 'image') return FileImage;
  if (category === 'document') return FileText;
  if (category === 'data') return Database;
  return FileText;
}

export default function ConverterSection({ apiOnline, onRetryHealth, onNotify }) {
  const { t } = useLanguage();
  const fileInputRef = useRef(null);

  const [formatsData, setFormatsData] = useState(FALLBACK_FORMATS);
  const [presets, setPresets] = useState([]);
  const [presetsLoading, setPresetsLoading] = useState(true);

  const [files, setFiles] = useState([]);
  const [isDragging, setIsDragging] = useState(false);
  const [targetFormat, setTargetFormat] = useState('');
  const [quality, setQuality] = useState(80);
  const [asZip, setAsZip] = useState(false);
  const [mergePdf, setMergePdf] = useState(false);
  const [activePresetId, setActivePresetId] = useState(null);
  const [converting, setConverting] = useState(false);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingPreset, setEditingPreset] = useState(null);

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

  const allOutputFormats = useMemo(() => {
    const categories = Object.values(formatsData.categories || {});
    return Array.from(new Set(categories.flatMap((cat) => cat.outputs || [])));
  }, [formatsData]);

  const allAcceptedInputs = useMemo(() => {
    return Object.keys(formatsData.conversions || {})
      .map((ext) => `.${ext}`)
      .join(',');
  }, [formatsData]);

  const getCategoryForExt = useCallback(
    (ext) => {
      for (const cat of Object.values(formatsData.categories || {})) {
        if (cat.inputs?.includes(ext)) return cat.id;
      }
      return null;
    },
    [formatsData],
  );

  // Analyse intelligente des fichiers déposés : détection d'extensions inconnues, conflits de catégories et intersection des sorties
  const analysis = useMemo(() => {
    if (files.length === 0) {
      return {
        enrichedFiles: [],
        unsupportedFiles: [],
        categories: [],
        compatibleOutputs: [],
        hasConflict: false,
        allImages: false,
      };
    }

    const enrichedFiles = files.map((item) => {
      const ext = getFileExtension(item.file.name);
      const category = getCategoryForExt(ext);
      const outputs = formatsData.conversions?.[ext] ?? [];
      return {
        ...item,
        ext,
        category,
        outputs,
      };
    });

    const unsupportedFiles = enrichedFiles.filter((f) => !f.category);
    const categories = Array.from(
      new Set(enrichedFiles.map((f) => f.category).filter(Boolean)),
    );

    if (unsupportedFiles.length > 0) {
      return {
        enrichedFiles,
        unsupportedFiles,
        categories,
        compatibleOutputs: [],
        hasConflict: false,
        allImages: false,
      };
    }

    let intersection = [...enrichedFiles[0].outputs];
    for (let i = 1; i < enrichedFiles.length; i += 1) {
      const nextSet = new Set(enrichedFiles[i].outputs);
      intersection = intersection.filter((fmt) => nextSet.has(fmt));
    }

    const hasConflict = intersection.length === 0;
    const allImages = categories.length === 1 && categories[0] === 'image';

    return {
      enrichedFiles,
      unsupportedFiles,
      categories,
      compatibleOutputs: intersection,
      hasConflict,
      allImages,
    };
  }, [files, formatsData, getCategoryForExt]);

  // Format cible effectif dérivé automatiquement selon les fichiers déposés
  const activeTargetFormat = useMemo(() => {
    if (files.length === 0) return targetFormat;
    if (analysis.compatibleOutputs.length === 0) return '';
    if (analysis.compatibleOutputs.includes(targetFormat)) return targetFormat;
    const firstExt = analysis.enrichedFiles[0]?.ext;
    return (
      analysis.compatibleOutputs.find((fmt) => fmt !== firstExt) ||
      analysis.compatibleOutputs[0]
    );
  }, [files.length, analysis.compatibleOutputs, analysis.enrichedFiles, targetFormat]);

  const showMergePdf = analysis.allImages && activeTargetFormat === 'pdf' && files.length > 0;
  const effectiveMergePdf = showMergePdf && mergePdf;

  const addFiles = (fileList) => {
    const incoming = Array.from(fileList || []);
    if (incoming.length === 0) return;

    setFiles((prev) => {
      const next = [...prev];
      for (const file of incoming) {
        const key = `${file.name}-${file.size}-${file.lastModified}`;
        const alreadyExists = next.some((item) => item.id === key);
        if (!alreadyExists && next.length < 50) {
          next.push({ id: key, file });
        }
      }
      return next;
    });
  };

  const removeFile = (id) => {
    setFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const clearFiles = () => {
    setFiles([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    addFiles(e.dataTransfer.files);
  };

  const handleApplyPreset = (preset) => {
    setActivePresetId(preset.id);
    setQuality(Number(preset.quality ?? 80));
    setAsZip(Boolean(preset.as_zip));

    if (files.length === 0 || analysis.compatibleOutputs.includes(preset.target_format)) {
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
          format: preset.target_format.toUpperCase(),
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
      analysis.unsupportedFiles.length > 0 ||
      analysis.hasConflict
    ) {
      return;
    }

    setConverting(true);
    try {
      const { blob, filename } = await api.convertFiles({
        files: files.map((item) => item.file),
        targetFormat: activeTargetFormat,
        quality,
        asZip,
        mergePdf: effectiveMergePdf,
      });

      const downloadUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);

      onNotify?.({
        type: 'success',
        message: t('converter.successDownload', { filename }),
      });
    } catch (err) {
      onNotify?.({
        type: 'error',
        message: err.message || t('converter.errorGeneric'),
      });
    } finally {
      setConverting(false);
    }
  };

  const canConvert =
    files.length > 0 &&
    Boolean(activeTargetFormat) &&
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
              <span>{t('converter.apiOfflineBanner', { url: API_BASE_URL })}</span>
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

            {/* Liste des fichiers sélectionnés */}
            {files.length > 0 && (
              <div>
                <div className="mb-2.5 flex items-center justify-between">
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

                <ul className="max-h-60 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200/90 bg-slate-50/40 dark:divide-slate-800/80 dark:border-slate-800 dark:bg-slate-950/40">
                  {analysis.enrichedFiles.map((item) => {
                    const Icon = getCategoryIcon(item.category);
                    const isUnsupported = !item.category;
                    return (
                      <li
                        key={item.id}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="flex min-w-0 items-center gap-3">
                          <div
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                              isUnsupported
                                ? 'bg-red-100 text-red-600 dark:bg-red-500/15 dark:text-red-400'
                                : 'bg-white text-slate-600 ring-1 ring-slate-200/80 dark:bg-slate-900 dark:text-slate-300 dark:ring-slate-700'
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                          </div>
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium text-[#0F172A] dark:text-slate-100">
                              {item.file.name}
                            </p>
                            <p className="text-xs text-slate-400 tabular-nums dark:text-slate-500">
                              {formatFileSize(item.file.size)}
                            </p>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-2">
                          <span
                            className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                              isUnsupported
                                ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                                : 'bg-slate-200/70 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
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

            {/* Sélecteur intelligent du format de sortie */}
            <div>
              <div className="mb-2 flex flex-wrap items-baseline justify-between gap-2">
                <label className="text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('converter.targetFormatLabel')}
                </label>
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {files.length === 0
                    ? t('converter.targetFormatHintEmpty')
                    : analysis.compatibleOutputs.length > 0
                      ? t('converter.targetFormatHintFiltered', {
                          category: analysis.categories
                            .map((cat) => t(`converter.categories.${cat}`))
                            .join(' & '),
                          count: analysis.compatibleOutputs.length,
                        })
                      : ''}
                </span>
              </div>

              {files.length === 0 ? (
                <div className="grid gap-3 rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-950/40">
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
              ) : (
                <div className="flex flex-wrap gap-2">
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
    </section>
  );
}
