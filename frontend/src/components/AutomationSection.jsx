import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Cpu,
  Download,
  Edit3,
  FolderOpen,
  FolderSearch,
  FolderSync,
  Gauge,
  Leaf,
  Loader2,
  Monitor,
  MousePointerClick,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Trash2,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FALLBACK_FORMATS, IS_STANDALONE, api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import {
  getContextMenuStatus,
  isTauriDesktop,
  pickFolder,
  setContextMenuEnabled,
} from '../utils/desktopBridge.js';

const PROFILE_KEYS = ['eco', 'normal', 'turbo'];

function ProfileIcon({ id }) {
  if (id === 'eco') return <Leaf className="h-4 w-4 shrink-0" />;
  if (id === 'turbo') return <Zap className="h-4 w-4 shrink-0" />;
  return <Gauge className="h-4 w-4 shrink-0" />;
}

function formatTimestamp(isoString, lang) {
  if (!isoString) return '';
  try {
    const normalized = isoString.includes('T') ? isoString : `${isoString.replace(' ', 'T')}Z`;
    const date = new Date(normalized);
    if (Number.isNaN(date.getTime())) return isoString;
    return date.toLocaleString(lang === 'en' ? 'en-US' : 'fr-FR', {
      day: '2-digit',
      month: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoString;
  }
}

function WorkflowModal({ editingWorkflow, outputFormats, onClose, onSave }) {
  const { t } = useLanguage();
  const [name, setName] = useState(editingWorkflow?.name || '');
  const [description, setDescription] = useState(editingWorkflow?.description || '');
  const [targetFormat, setTargetFormat] = useState(editingWorkflow?.target_format || 'webp');
  const [quality, setQuality] = useState(Number(editingWorkflow?.quality ?? 80));
  const [maxWidth, setMaxWidth] = useState(
    editingWorkflow?.max_width != null ? String(editingWorkflow.max_width) : '',
  );
  const [maxHeight, setMaxHeight] = useState(
    editingWorkflow?.max_height != null ? String(editingWorkflow.max_height) : '',
  );
  const [stripMetadata, setStripMetadata] = useState(
    editingWorkflow ? Boolean(editingWorkflow.strip_metadata) : true,
  );
  const [renamePattern, setRenamePattern] = useState(editingWorkflow?.rename_pattern || '');
  const [mergePdf, setMergePdf] = useState(Boolean(editingWorkflow?.merge_pdf));
  const [asZip, setAsZip] = useState(Boolean(editingWorkflow?.as_zip));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saving, onClose]);

  const insertToken = (token) => {
    setRenamePattern((prev) => {
      if (!prev.trim()) return token;
      const needsSep = !prev.endsWith('_') && !prev.endsWith('-');
      return `${prev}${needsSep ? '_' : ''}${token}`;
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t('presets.validationName'));
      return;
    }
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        description: description.trim(),
        target_format: targetFormat,
        quality: Number(quality),
        max_width: maxWidth.trim() ? Number(maxWidth.trim()) : null,
        max_height: maxHeight.trim() ? Number(maxHeight.trim()) : null,
        strip_metadata: stripMetadata ? 1 : 0,
        rename_pattern: renamePattern.trim(),
        merge_pdf: mergePdf ? 1 : 0,
        as_zip: asZip ? 1 : 0,
      });
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      id="workflow-modal"
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/55 p-4 backdrop-blur-xs dark:bg-black/75"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose?.();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg animate-sift-in overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
            {editingWorkflow ? t('automation.workflowModalEdit') : t('automation.workflowModalCreate')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="wf-name"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('automation.fieldName')}
            </label>
            <input
              id="wf-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('automation.fieldNamePlaceholder')}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="wf-desc"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('automation.fieldDesc')}
            </label>
            <input
              id="wf-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('automation.fieldDescPlaceholder')}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="wf-format"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('automation.fieldFormat')}
              </label>
              <select
                id="wf-format"
                value={targetFormat}
                onChange={(e) => setTargetFormat(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              >
                <option value="same">{t('presets.sameFormatOption')}</option>
                {outputFormats.map((fmt) => (
                  <option key={fmt} value={fmt}>
                    .{fmt.toUpperCase()}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                <label htmlFor="wf-quality">{t('automation.fieldQuality')}</label>
                <span className="font-mono text-[#2563EB] dark:text-blue-400">{quality}%</span>
              </div>
              <input
                id="wf-quality"
                type="range"
                min={10}
                max={100}
                step={5}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="sift-range mt-2 w-full bg-slate-200 dark:bg-slate-800"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="wf-max-w"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('automation.fieldMaxWidth')}
              </label>
              <input
                id="wf-max-w"
                type="number"
                min={1}
                max={16000}
                value={maxWidth}
                onChange={(e) => setMaxWidth(e.target.value)}
                placeholder="1920"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
            <div>
              <label
                htmlFor="wf-max-h"
                className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('automation.fieldMaxHeight')}
              </label>
              <input
                id="wf-max-h"
                type="number"
                min={1}
                max={16000}
                value={maxHeight}
                onChange={(e) => setMaxHeight(e.target.value)}
                placeholder="1080"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="wf-rename"
                className="text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('automation.fieldRenamePattern')}
              </label>
              <div className="flex gap-1">
                {['{name}', '{date}', '{index}'].map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => insertToken(tok)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] text-slate-600 hover:border-[#2563EB] hover:text-[#2563EB] dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
                  >
                    +{tok}
                  </button>
                ))}
              </div>
            </div>
            <input
              id="wf-rename"
              type="text"
              value={renamePattern}
              onChange={(e) => setRenamePattern(e.target.value)}
              placeholder="{date}_{name}_{index}"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-sm text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>{t('automation.fieldStripMetadata')}</span>
              <input
                type="checkbox"
                checked={stripMetadata}
                onChange={(e) => setStripMetadata(e.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>{t('automation.fieldMergePdf')}</span>
              <input
                type="checkbox"
                checked={mergePdf}
                onChange={(e) => setMergePdf(e.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
            </label>
            <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
              <span>{t('automation.fieldAsZip')}</span>
              <input
                type="checkbox"
                checked={asZip}
                onChange={(e) => setAsZip(e.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {t('automation.cancel')}
            </button>
            <button
              id="wf-submit-btn"
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {saving
                  ? t('automation.saving')
                  : editingWorkflow
                    ? t('automation.save')
                    : t('automation.create')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function WatchFolderModal({ editingFolder, workflows, outputFormats, onClose, onSave }) {
  const { t } = useLanguage();
  const desktopNative = isTauriDesktop();
  const [name, setName] = useState(editingFolder?.name || '');
  const [sourceDir, setSourceDir] = useState(editingFolder?.source_dir || '');
  const [outputDir, setOutputDir] = useState(editingFolder?.output_dir || '');
  const [workflowId, setWorkflowId] = useState(
    editingFolder?.workflow_id ? String(editingFolder.workflow_id) : '',
  );
  const [targetFormat, setTargetFormat] = useState(editingFolder?.target_format || 'webp');
  const [quality, setQuality] = useState(Number(editingFolder?.quality ?? 80));
  const [stripMetadata, setStripMetadata] = useState(
    editingFolder ? Boolean(editingFolder.strip_metadata) : true,
  );
  const [renamePattern, setRenamePattern] = useState(editingFolder?.rename_pattern || '');
  const [deleteSource, setDeleteSource] = useState(Boolean(editingFolder?.delete_source));
  const [enabled, setEnabled] = useState(editingFolder ? Boolean(editingFolder.enabled) : true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape' && !saving) onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [saving, onClose]);

  const handleBrowseFolder = async (setter) => {
    try {
      const selected = await pickFolder();
      if (selected) setter(selected);
    } catch (err) {
      setError(err?.message || 'Impossible d’ouvrir le sélecteur de dossier.');
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await onSave({
        name: name.trim(),
        source_dir: sourceDir.trim(),
        output_dir: outputDir.trim(),
        workflow_id: workflowId ? Number(workflowId) : null,
        target_format: targetFormat,
        quality: Number(quality),
        strip_metadata: stripMetadata ? 1 : 0,
        rename_pattern: renamePattern.trim(),
        delete_source: deleteSource ? 1 : 0,
        enabled: enabled ? 1 : 0,
      });
      onClose?.();
    } catch (err) {
      setError(err?.message || 'Erreur lors de la sauvegarde.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      id="watch-folder-modal"
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/55 p-4 backdrop-blur-xs dark:bg-black/75"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose?.();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg animate-sift-in overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[#0F172A] dark:text-white">
            {editingFolder ? t('automation.watchModalEdit') : t('automation.watchModalCreate')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div
              id="watch-folder-modal-error"
              className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="watch-name"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('automation.fieldFolderName')}
            </label>
            <input
              id="watch-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('automation.fieldFolderNamePlaceholder')}
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            />
          </div>

          <div>
            <label
              htmlFor="watch-source-dir"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('automation.fieldSourceDir')}
            </label>
            <div className="flex gap-2">
              <input
                id="watch-source-dir"
                type="text"
                required
                value={sourceDir}
                onChange={(e) => setSourceDir(e.target.value)}
                placeholder={t('automation.fieldSourceDirPlaceholder')}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {desktopNative && (
                <button
                  id="watch-browse-source-btn"
                  type="button"
                  onClick={() => handleBrowseFolder(setSourceDir)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <FolderSearch className="h-3.5 w-3.5 text-[#2563EB] dark:text-blue-400" />
                  <span>{t('automation.browseFolder')}</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="watch-output-dir"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('automation.fieldOutputDir')}
            </label>
            <div className="flex gap-2">
              <input
                id="watch-output-dir"
                type="text"
                required
                value={outputDir}
                onChange={(e) => setOutputDir(e.target.value)}
                placeholder={t('automation.fieldOutputDirPlaceholder')}
                className="min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 font-mono text-xs text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
              />
              {desktopNative && (
                <button
                  id="watch-browse-output-btn"
                  type="button"
                  onClick={() => handleBrowseFolder(setOutputDir)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
                >
                  <FolderSearch className="h-3.5 w-3.5 text-[#2563EB] dark:text-blue-400" />
                  <span>{t('automation.browseFolder')}</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="watch-workflow"
              className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('automation.fieldWorkflowLink')}
            </label>
            <select
              id="watch-workflow"
              value={workflowId}
              onChange={(e) => setWorkflowId(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-950 dark:text-white"
            >
              <option value="">{t('automation.fieldWorkflowNone')}</option>
              {workflows.map((wf) => (
                <option key={wf.id} value={wf.id}>
                  {wf.name} (.{wf.target_format.toUpperCase()})
                </option>
              ))}
            </select>
          </div>

          {!workflowId && (
            <div className="space-y-3 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-950/60">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="watch-format"
                    className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {t('automation.fieldFormat')}
                  </label>
                  <select
                    id="watch-format"
                    value={targetFormat}
                    onChange={(e) => setTargetFormat(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                  >
                    <option value="same">{t('presets.sameFormatOption')}</option>
                    {outputFormats.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        .{fmt.toUpperCase()}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <label htmlFor="watch-quality">{t('automation.fieldQuality')}</label>
                    <span className="font-mono text-[#2563EB] dark:text-blue-400">{quality}%</span>
                  </div>
                  <input
                    id="watch-quality"
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="sift-range mt-2 w-full bg-slate-200 dark:bg-slate-800"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="watch-rename"
                  className="mb-1 block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {t('automation.fieldRenamePattern')}
                </label>
                <input
                  id="watch-rename"
                  type="text"
                  value={renamePattern}
                  onChange={(e) => setRenamePattern(e.target.value)}
                  placeholder="{date}_{name}"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-1.5 font-mono text-xs text-[#0F172A] outline-none focus:border-[#2563EB] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                />
              </div>

              <label className="flex cursor-pointer items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                <span>{t('automation.fieldStripMetadata')}</span>
                <input
                  type="checkbox"
                  checked={stripMetadata}
                  onChange={(e) => setStripMetadata(e.target.checked)}
                  className="h-4 w-4 accent-[#2563EB]"
                />
              </label>
            </div>
          )}

          <div className="space-y-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-950/60">
            <label className="flex cursor-pointer items-start justify-between gap-3 text-xs">
              <div>
                <p className="font-semibold text-slate-700 dark:text-slate-200">
                  {t('automation.fieldDeleteSource')}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {t('automation.fieldDeleteSourceWarning')}
                </p>
              </div>
              <input
                type="checkbox"
                checked={deleteSource}
                onChange={(e) => setDeleteSource(e.target.checked)}
                className="mt-0.5 h-4 w-4 shrink-0 accent-[#2563EB]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>{t('automation.fieldEnabled')}</span>
              <input
                type="checkbox"
                checked={enabled}
                onChange={(e) => setEnabled(e.target.checked)}
                className="h-4 w-4 accent-[#2563EB]"
              />
            </label>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {t('automation.cancel')}
            </button>
            <button
              id="watch-folder-submit-btn"
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>
                {saving
                  ? t('automation.saving')
                  : editingFolder
                    ? t('automation.save')
                    : t('automation.create')}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default function AutomationSection({
  formatsRefreshKey = 0,
  onNotify,
  onConversionSuccess,
}) {
  const { lang, t } = useLanguage();
  const desktopNative = isTauriDesktop();
  const runInputRef = useRef(null);
  const pendingWorkflowRef = useRef(null);

  const [contextMenu, setContextMenu] = useState({
    loading: desktopNative,
    supported: false,
    enabled: false,
    saving: false,
  });

  const [perfConfig, setPerfConfig] = useState({
    performanceProfile: 'normal',
    concurrency: 2,
    ffmpegThreads: 2,
    cpuCount: 4,
  });
  const [savingPerf, setSavingPerf] = useState(false);

  const [formatsData, setFormatsData] = useState(FALLBACK_FORMATS);
  const [workflows, setWorkflows] = useState([]);
  const [watchFolders, setWatchFolders] = useState([]);
  const [watchLogs, setWatchLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [workflowModalOpen, setWorkflowModalOpen] = useState(false);
  const [editingWorkflow, setEditingWorkflow] = useState(null);
  const [confirmDeleteWfId, setConfirmDeleteWfId] = useState(null);
  const [runningWorkflowId, setRunningWorkflowId] = useState(null);

  const [watchModalOpen, setWatchModalOpen] = useState(false);
  const [editingFolder, setEditingFolder] = useState(null);
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState(null);
  const [togglingFolderId, setTogglingFolderId] = useState(null);
  const [confirmClearLogs, setConfirmClearLogs] = useState(false);

  const outputFormats = useMemo(() => {
    const cats = Object.values(formatsData.categories || {});
    return Array.from(new Set(cats.flatMap((cat) => cat.outputs || [])));
  }, [formatsData]);

  useEffect(() => {
    if (!desktopNative) return undefined;
    let cancelled = false;
    getContextMenuStatus()
      .then((status) => {
        if (!cancelled) {
          setContextMenu({
            loading: false,
            supported: Boolean(status?.supported),
            enabled: Boolean(status?.enabled),
            saving: false,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setContextMenu({ loading: false, supported: false, enabled: false, saving: false });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [desktopNative]);

  const handleToggleContextMenu = async () => {
    if (contextMenu.saving || !contextMenu.supported) return;
    const nextEnabled = !contextMenu.enabled;
    setContextMenu((prev) => ({ ...prev, saving: true }));
    try {
      const updated = await setContextMenuEnabled(nextEnabled);
      setContextMenu({
        loading: false,
        supported: Boolean(updated?.supported),
        enabled: Boolean(updated?.enabled),
        saving: false,
      });
      onNotify?.({
        type: 'success',
        message: updated?.enabled
          ? t('automation.contextMenuEnabledToast')
          : t('automation.contextMenuDisabledToast'),
      });
    } catch (err) {
      setContextMenu((prev) => ({ ...prev, saving: false }));
      onNotify?.({ type: 'error', message: err?.message || String(err) });
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.getSystemSettings(),
      api.getWorkflows(),
      api.getWatchFolders(),
      api.getWatchLogs(50),
      api.getFormats(),
    ])
      .then(([settings, wfs, folders, logs, formats]) => {
        if (cancelled) return;
        if (settings?.performanceProfile) setPerfConfig(settings);
        if (Array.isArray(wfs)) setWorkflows(wfs);
        if (Array.isArray(folders)) setWatchFolders(folders);
        if (Array.isArray(logs)) setWatchLogs(logs);
        if (formats?.categories) setFormatsData(formats);
      })
      .catch(() => {
        // Garde les valeurs locales par défaut si l'API est hors ligne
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
      .then((formats) => {
        if (!cancelled && formats?.categories) setFormatsData(formats);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [formatsRefreshKey]);

  const refreshWatchState = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const [folders, logs] = await Promise.all([api.getWatchFolders(), api.getWatchLogs(50)]);
      if (Array.isArray(folders)) setWatchFolders(folders);
      if (Array.isArray(logs)) setWatchLogs(logs);
    } catch {
      // Non bloquant
    } finally {
      setLoadingLogs(false);
    }
  }, []);

  const handleSelectProfile = async (profileId) => {
    if (savingPerf || perfConfig.performanceProfile === profileId) return;
    setSavingPerf(true);
    try {
      const updated = await api.updateSystemSettings({ performanceProfile: profileId });
      setPerfConfig(updated);
      onNotify?.({
        type: 'success',
        message: t('automation.profileSavedToast', {
          profile: t(`automation.profiles.${profileId}.name`),
        }),
      });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setSavingPerf(false);
    }
  };

  const handleSaveWorkflow = async (payload) => {
    if (editingWorkflow) {
      const updated = await api.updateWorkflow(editingWorkflow.id, payload);
      setWorkflows((prev) => prev.map((w) => (w.id === updated.id ? updated : w)));
      onNotify?.({
        type: 'success',
        message: t('automation.workflowUpdatedToast', { name: updated.name }),
      });
    } else {
      const created = await api.createWorkflow(payload);
      setWorkflows((prev) => [created, ...prev]);
      onNotify?.({
        type: 'success',
        message: t('automation.workflowCreatedToast', { name: created.name }),
      });
    }
  };

  const handleDeleteWorkflow = async (id) => {
    try {
      await api.deleteWorkflow(id);
      setWorkflows((prev) => prev.filter((w) => w.id !== id));
      setConfirmDeleteWfId(null);
      onNotify?.({ type: 'success', message: t('automation.workflowDeletedToast') });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    }
  };

  const triggerRunWorkflow = (workflow) => {
    pendingWorkflowRef.current = workflow;
    if (runInputRef.current) {
      runInputRef.current.value = '';
      runInputRef.current.click();
    }
  };

  const handleRunFilesSelected = async (fileList) => {
    const selectedFiles = Array.from(fileList || []);
    const workflow = pendingWorkflowRef.current;
    if (!workflow || selectedFiles.length === 0) return;

    setRunningWorkflowId(workflow.id);
    try {
      const { blob, filename } = await api.runWorkflow(workflow.id, selectedFiles);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);

      onConversionSuccess?.();
      onNotify?.({
        type: 'success',
        message: t('automation.runSuccessToast', { name: workflow.name, filename }),
      });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setRunningWorkflowId(null);
    }
  };

  const handleSaveWatchFolder = async (payload) => {
    if (editingFolder) {
      const updated = await api.updateWatchFolder(editingFolder.id, payload);
      setWatchFolders((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      onNotify?.({
        type: 'success',
        message: t('automation.watchUpdatedToast', { name: updated.name }),
      });
    } else {
      const created = await api.createWatchFolder(payload);
      setWatchFolders((prev) => [created, ...prev]);
      onNotify?.({
        type: 'success',
        message: t('automation.watchCreatedToast', { name: created.name }),
      });
    }
  };

  const handleToggleWatchFolder = async (folder) => {
    setTogglingFolderId(folder.id);
    try {
      const updated = await api.toggleWatchFolder(folder.id);
      setWatchFolders((prev) => prev.map((f) => (f.id === updated.id ? updated : f)));
      onNotify?.({
        type: 'info',
        message: updated.enabled
          ? t('automation.watchToggledOnToast', { name: updated.name })
          : t('automation.watchToggledOffToast', { name: updated.name }),
      });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setTogglingFolderId(null);
    }
  };

  const handleDeleteWatchFolder = async (id) => {
    try {
      await api.deleteWatchFolder(id);
      setWatchFolders((prev) => prev.filter((f) => f.id !== id));
      setConfirmDeleteFolderId(null);
      onNotify?.({ type: 'success', message: t('automation.watchDeletedToast') });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    }
  };

  const handleClearWatchLogs = async () => {
    try {
      await api.clearWatchLogs();
      setWatchLogs([]);
      setConfirmClearLogs(false);
      onNotify?.({ type: 'success', message: t('automation.logsClearedToast') });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    }
  };

  return (
    <section
      id="automation"
      className="border-b border-slate-200/70 bg-white py-20 sm:py-24 dark:border-slate-800/70 dark:bg-[#0B1120]"
    >
      <div className="mx-auto max-w-6xl space-y-10 px-4 sm:px-6 lg:px-8">
        {/* En-tête de section */}
        <div className="max-w-2xl">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2563EB] dark:text-blue-400">
            {t('automation.sectionTag')}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-[#0F172A] sm:text-3xl dark:text-white">
            {t('automation.title')}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
            {t('automation.subtitle')}
          </p>
        </div>

        {/* Input caché partagé pour l'exécution rapide d'un Pipeline */}
        <input
          ref={runInputRef}
          id="workflow-run-file-input"
          type="file"
          multiple
          className="hidden"
          onChange={(e) => handleRunFilesSelected(e.target.files)}
        />

        {/* BLOC 1 : Barre de profil de performance (Éco / Normal / Turbo) */}
        <div
          id="performance-profile-panel"
          className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900/65"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold tracking-tight text-[#0F172A] sm:text-base dark:text-white">
                {t('automation.perfTitle')}
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                {t('automation.perfSubtitle')}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                <Cpu className="h-3.5 w-3.5 text-[#2563EB] dark:text-blue-400" />
                <span>{t('automation.cpuCores', { count: perfConfig.cpuCount })}</span>
              </span>
              <span
                id="perf-active-concurrency"
                className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {t('automation.concurrencyBadge', { count: perfConfig.concurrency })}
              </span>
              <span
                id="perf-active-threads"
                className="rounded-full border border-slate-200 bg-white px-2.5 py-1 font-mono text-[11px] font-semibold text-slate-700 tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                {perfConfig.ffmpegThreads === 0
                  ? t('automation.threadsAuto')
                  : t('automation.threadsBadge', { threads: perfConfig.ffmpegThreads })}
              </span>
            </div>
          </div>

          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {PROFILE_KEYS.map((id) => {
              const active = perfConfig.performanceProfile === id;
              return (
                <button
                  key={id}
                  id={`perf-profile-${id}`}
                  type="button"
                  disabled={savingPerf}
                  onClick={() => handleSelectProfile(id)}
                  className={`flex flex-col items-start rounded-xl border p-4 text-left transition-all duration-150 ${
                    active
                      ? 'border-[#2563EB] bg-white shadow-[0_6px_20px_rgba(37,99,235,0.1)] ring-1 ring-[#2563EB]/25 dark:border-blue-500 dark:bg-slate-900 dark:ring-blue-500/30'
                      : 'border-slate-200/90 bg-white/70 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/50 dark:hover:border-slate-700 dark:hover:bg-slate-900'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-2 text-sm font-semibold ${
                        active
                          ? 'text-[#2563EB] dark:text-blue-400'
                          : 'text-[#0F172A] dark:text-slate-100'
                      }`}
                    >
                      <ProfileIcon id={id} />
                      <span>{t(`automation.profiles.${id}.name`)}</span>
                    </span>
                    {active && (
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-blue-400" />
                    )}
                  </div>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {t(`automation.profiles.${id}.desc`)}
                  </p>
                </button>
              );
            })}
          </div>
        </div>

        {/* BLOC 2 : Pipelines chaînés (Workflows) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold tracking-tight text-[#0F172A] dark:text-white">
                <Workflow className="h-5 w-5 text-[#2563EB] dark:text-blue-400" />
                <span>{t('automation.workflowsTitle')}</span>
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                {t('automation.workflowsSubtitle')}
              </p>
            </div>
            <button
              id="workflow-create-btn"
              type="button"
              onClick={() => {
                setEditingWorkflow(null);
                setWorkflowModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8]"
            >
              <Plus className="h-4 w-4" />
              <span>{t('automation.newWorkflow')}</span>
            </button>
          </div>

          {workflows.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
              {t('automation.emptyWorkflows')}
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {workflows.map((wf) => {
                const steps = [];
                steps.push(
                  wf.target_format === 'same'
                    ? `${t('automation.stepSame')} (${wf.quality}%)`
                    : `.${wf.target_format.toUpperCase()} · ${wf.quality}%`,
                );
                if (wf.max_width || wf.max_height) {
                  steps.push(
                    t('automation.stepResize', {
                      value: wf.max_width && wf.max_height
                        ? `${wf.max_width}×${wf.max_height}`
                        : wf.max_width || wf.max_height,
                    }),
                  );
                }
                if (wf.strip_metadata) steps.push(t('automation.stepNoExif'));
                if (wf.rename_pattern) steps.push(wf.rename_pattern);
                if (wf.merge_pdf) steps.push(t('automation.stepMergePdf'));
                if (wf.as_zip) steps.push(t('automation.stepZip'));

                const isRunning = runningWorkflowId === wf.id;

                return (
                  <article
                    key={wf.id}
                    id={`workflow-card-${wf.id}`}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/75 dark:hover:border-slate-700"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <h4 className="text-sm font-bold text-[#0F172A] dark:text-white">
                          {wf.name}
                        </h4>
                        <span className="rounded-md bg-[#2563EB]/10 px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-[#2563EB] dark:bg-blue-500/15 dark:text-blue-300">
                          {wf.target_format === 'same' ? 'SAME' : `.${wf.target_format}`}
                        </span>
                      </div>

                      {wf.description && (
                        <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                          {wf.description}
                        </p>
                      )}

                      {/* Chaîne visuelle des étapes */}
                      <div className="mt-3.5 flex flex-wrap items-center gap-1.5">
                        {steps.map((step, index) => (
                          <span key={`${wf.id}-step-${index}`} className="inline-flex items-center gap-1.5">
                            <span className="rounded-md border border-slate-200/90 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-300">
                              {step}
                            </span>
                            {index < steps.length - 1 && (
                              <ArrowRight className="h-3 w-3 shrink-0 text-slate-300 dark:text-slate-600" />
                            )}
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3.5 dark:border-slate-800">
                      <button
                        id={`workflow-run-${wf.id}`}
                        type="button"
                        disabled={isRunning}
                        onClick={() => triggerRunWorkflow(wf)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 disabled:opacity-60 dark:bg-blue-600 dark:hover:bg-blue-500"
                      >
                        {isRunning ? (
                          <>
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            <span>{t('automation.runningBatch')}</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3.5 w-3.5" />
                            <span>{t('automation.runBatch')}</span>
                          </>
                        )}
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingWorkflow(wf);
                            setWorkflowModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>{t('automation.edit')}</span>
                        </button>

                        {confirmDeleteWfId === wf.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteWorkflow(wf.id)}
                              className="rounded-lg bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              {t('automation.confirmDelete')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteWfId(null)}
                              className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {t('automation.cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteWfId(wf.id)}
                            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* BLOC DESKTOP ++ : Intégration Windows (clic-droit Explorateur HKCU) */}
        {desktopNative && (
          <div
            id="windows-integration-panel"
            className="rounded-2xl border border-indigo-200/80 bg-indigo-50/45 p-5 sm:p-6 dark:border-indigo-500/25 dark:bg-indigo-950/20"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <Monitor className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-400" />
                  <h3 className="text-sm font-bold tracking-tight text-[#0F172A] sm:text-base dark:text-white">
                    {t('automation.windowsIntegrationTitle')}
                  </h3>
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                  {t('automation.windowsIntegrationSubtitle')}
                </p>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/90 bg-white px-4 py-3.5 dark:border-slate-800 dark:bg-slate-900/90">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#2563EB]/10 text-[#2563EB] dark:bg-blue-500/15 dark:text-blue-400">
                  <MousePointerClick className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#0F172A] sm:text-sm dark:text-white">
                    {t('automation.contextMenuLabel')}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                    {contextMenu.loading || contextMenu.supported
                      ? t('automation.contextMenuHint')
                      : t('automation.contextMenuUnsupported')}
                  </p>
                </div>
              </div>

              <button
                id="windows-context-menu-toggle"
                type="button"
                role="switch"
                aria-checked={contextMenu.enabled}
                disabled={contextMenu.loading || contextMenu.saving || !contextMenu.supported}
                onClick={handleToggleContextMenu}
                className={`inline-flex shrink-0 items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-55 ${
                  contextMenu.enabled
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {contextMenu.loading || contextMenu.saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <span
                    className={`h-2 w-2 rounded-full ${
                      contextMenu.enabled ? 'bg-emerald-500' : 'bg-slate-400 dark:bg-slate-500'
                    }`}
                  />
                )}
                <span>
                  {contextMenu.enabled
                    ? t('automation.contextMenuActive')
                    : t('automation.contextMenuInactive')}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* BLOC 3 : Dossiers surveillés (Watch Folders) + Journal en direct */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h3 className="flex items-center gap-2 text-lg font-bold tracking-tight text-[#0F172A] dark:text-white">
                <FolderSync className="h-5 w-5 text-[#2563EB] dark:text-blue-400" />
                <span>{t('automation.watchTitle')}</span>
              </h3>
              <p className="mt-0.5 text-xs text-slate-500 sm:text-sm dark:text-slate-400">
                {t('automation.watchSubtitle')}
              </p>
            </div>
            {!IS_STANDALONE && (
              <button
                id="watch-folder-create-btn"
                type="button"
                onClick={() => {
                  setEditingFolder(null);
                  setWatchModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#2563EB] px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8]"
              >
                <Plus className="h-4 w-4" />
                <span>{t('automation.newWatchFolder')}</span>
              </button>
            )}
          </div>

          {IS_STANDALONE ? (
            <div
              id="watch-folders-standalone-banner"
              className="flex flex-col gap-4 rounded-2xl border border-[#2563EB]/25 bg-[#2563EB]/[0.04] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6 dark:border-blue-500/30 dark:bg-blue-500/10"
            >
              <div className="flex items-start gap-3.5">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#2563EB] shadow-2xs ring-1 ring-slate-200/90 dark:bg-slate-900 dark:text-blue-400 dark:ring-slate-700">
                  <Monitor className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[#0F172A] dark:text-white">
                    {t('automation.watchStandaloneTitle')}
                  </h4>
                  <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                    {t('automation.watchStandaloneDesc')}
                  </p>
                </div>
              </div>
              <a
                id="watch-standalone-downloads-btn"
                href="#downloads"
                className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8]"
              >
                <Download className="h-4 w-4" />
                <span>{t('automation.watchStandaloneCta')}</span>
              </a>
            </div>
          ) : (
            <>
              {watchFolders.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/60 px-6 py-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-slate-900/40 dark:text-slate-400">
                  {t('automation.emptyWatchFolders')}
                </div>
              ) : (
            <div className="space-y-3">
              {watchFolders.map((folder) => {
                const isActive = Boolean(folder.enabled);
                return (
                  <article
                    key={folder.id}
                    id={`watch-folder-card-${folder.id}`}
                    className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-5 dark:border-slate-800 dark:bg-slate-900/75"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <FolderOpen className="h-4 w-4 shrink-0 text-[#2563EB] dark:text-blue-400" />
                          <h4 className="text-sm font-bold text-[#0F172A] dark:text-white">
                            {folder.name}
                          </h4>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isActive
                                ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                                : 'border border-slate-200 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isActive ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                            {isActive ? t('automation.statusActive') : t('automation.statusPaused')}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums dark:bg-slate-800 dark:text-slate-300">
                            {t('automation.processedCount', { count: folder.processed_count || 0 })}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-slate-600 dark:text-slate-400">
                          <span className="truncate rounded-md bg-slate-100 px-2 py-0.5 dark:bg-slate-950">
                            {folder.source_dir}
                          </span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" />
                          <span className="truncate rounded-md bg-slate-100 px-2 py-0.5 dark:bg-slate-950">
                            {folder.output_dir}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                          <span className="rounded-md border border-slate-200/80 bg-slate-50 px-2 py-0.5 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {folder.workflow_name
                              ? t('automation.linkedPipeline', { name: folder.workflow_name })
                              : t('automation.directFormat', {
                                  format: String(folder.target_format || 'same').toUpperCase(),
                                })}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Shield className="h-3 w-3" />
                            {folder.delete_source
                              ? t('automation.deleteSourceBadge')
                              : t('automation.keepSource')}
                          </span>
                          <span>
                            {folder.last_run_at
                              ? t('automation.lastRun', {
                                  date: formatTimestamp(folder.last_run_at, lang),
                                })
                              : t('automation.neverRun')}
                          </span>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          id={`watch-toggle-${folder.id}`}
                          type="button"
                          disabled={togglingFolderId === folder.id}
                          onClick={() => handleToggleWatchFolder(folder)}
                          className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                            isActive
                              ? 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300'
                              : 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300'
                          }`}
                        >
                          {togglingFolderId === folder.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : isActive ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          <span>{isActive ? t('automation.pause') : t('automation.activate')}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setEditingFolder(folder);
                            setWatchModalOpen(true);
                          }}
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-[#0F172A] dark:hover:bg-slate-800 dark:hover:text-white"
                          aria-label={t('automation.edit')}
                        >
                          <Edit3 className="h-4 w-4" />
                        </button>

                        {confirmDeleteFolderId === folder.id ? (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => handleDeleteWatchFolder(folder.id)}
                              className="rounded-lg bg-red-600 px-2 py-1 text-xs font-semibold text-white hover:bg-red-700"
                            >
                              {t('automation.confirmDelete')}
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteFolderId(null)}
                              className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              {t('automation.cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFolderId(folder.id)}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                            aria-label={t('automation.delete')}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          {/* Journal en direct des conversions automatiques */}
          <div
            id="watch-logs-panel"
            className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-4 sm:p-5 dark:border-slate-800 dark:bg-slate-900/50"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4 text-[#2563EB] dark:text-blue-400" />
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                  {t('automation.logsTitle')}
                </h4>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={refreshWatchState}
                  disabled={loadingLogs}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loadingLogs ? 'animate-spin' : ''}`} />
                  <span>{t('automation.logsRefresh')}</span>
                </button>

                {watchLogs.length > 0 &&
                  (confirmClearLogs ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={handleClearWatchLogs}
                        className="rounded-lg bg-red-600 px-2.5 py-1 text-xs font-semibold text-white hover:bg-red-700"
                      >
                        {t('automation.logsConfirmClear')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmClearLogs(false)}
                        className="rounded-lg px-2 py-1 text-xs text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        {t('automation.cancel')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearLogs(true)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-slate-500 hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t('automation.logsClear')}</span>
                    </button>
                  ))}
              </div>
            </div>

            {watchLogs.length === 0 ? (
              <p className="mt-3 text-xs text-slate-400 dark:text-slate-500">
                {t('automation.logsEmpty')}
              </p>
            ) : (
              <ul className="mt-3 max-h-56 divide-y divide-slate-200/70 overflow-y-auto rounded-xl border border-slate-200/80 bg-white dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-950/60">
                {watchLogs.map((log) => (
                  <li
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          log.status === 'error'
                            ? 'bg-red-100 text-red-700 dark:bg-red-500/20 dark:text-red-300'
                            : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                        }`}
                      >
                        {log.status === 'error'
                          ? t('automation.logError')
                          : t('automation.logSuccess')}
                      </span>
                      <span className="font-semibold text-[#0F172A] dark:text-slate-200">
                        {log.folder_name}
                      </span>
                      <span className="truncate font-mono text-[11px] text-slate-600 dark:text-slate-400">
                        {log.source_file}
                        {log.output_file ? ` → ${log.output_file}` : ''}
                      </span>
                      {log.status === 'error' && log.message && (
                        <span className="text-[11px] text-red-600 dark:text-red-400">
                          {log.message}
                        </span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                      {formatTimestamp(log.created_at, lang)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
            </>
          )}
        </div>
      </div>

      {workflowModalOpen && (
        <WorkflowModal
          key={editingWorkflow ? editingWorkflow.id : 'new-wf'}
          editingWorkflow={editingWorkflow}
          outputFormats={outputFormats}
          onClose={() => setWorkflowModalOpen(false)}
          onSave={handleSaveWorkflow}
        />
      )}

      {watchModalOpen && (
        <WatchFolderModal
          key={editingFolder ? editingFolder.id : 'new-watch'}
          editingFolder={editingFolder}
          workflows={workflows}
          outputFormats={outputFormats}
          onClose={() => setWatchModalOpen(false)}
          onSave={handleSaveWatchFolder}
        />
      )}
    </section>
  );
}
