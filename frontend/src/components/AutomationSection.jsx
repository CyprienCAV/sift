import {
  Activity,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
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
  Sparkles,
  Trash2,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FALLBACK_FORMATS, IS_STANDALONE, api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import {
  getContextMenuStatus,
  isTauriDesktop,
  pickFolder,
  setContextMenuEnabled,
} from '../utils/desktopBridge.js';
import ToggleSwitch from './ToggleSwitch.jsx';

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose?.();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className="sift-scroll max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-hover)] bg-[var(--bg-card)] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[var(--text-primary)]">
            {editingWorkflow ? t('automation.workflowModalEdit') : t('automation.workflowModalCreate')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="wf-name"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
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
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label
              htmlFor="wf-desc"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('automation.fieldDesc')}
            </label>
            <input
              id="wf-desc"
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('automation.fieldDescPlaceholder')}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="wf-format"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                {t('automation.fieldFormat')}
              </label>
              <select
                id="wf-format"
                value={targetFormat}
                onChange={(e) => setTargetFormat(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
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
              <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                <label htmlFor="wf-quality">{t('automation.fieldQuality')}</label>
                <span className="font-mono" style={{ color: 'var(--accent)' }}>
                  {quality}%
                </span>
              </div>
              <input
                id="wf-quality"
                type="range"
                min={10}
                max={100}
                step={5}
                value={quality}
                onChange={(e) => setQuality(Number(e.target.value))}
                className="sift-range mt-2 w-full bg-[var(--bg-subtle)]"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="wf-max-w"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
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
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>
            <div>
              <label
                htmlFor="wf-max-h"
                className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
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
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-2">
              <label
                htmlFor="wf-rename"
                className="text-xs font-semibold text-[var(--text-secondary)]"
              >
                {t('automation.fieldRenamePattern')}
              </label>
              <div className="flex gap-1">
                {['{name}', '{date}', '{index}'].map((tok) => (
                  <button
                    key={tok}
                    type="button"
                    onClick={() => insertToken(tok)}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-1.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--accent)]"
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
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2 font-mono text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)]">
              <span>{t('automation.fieldStripMetadata')}</span>
              <ToggleSwitch
                size="sm"
                checked={stripMetadata}
                ariaLabel={t('automation.fieldStripMetadata')}
                onChange={setStripMetadata}
              />
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)]">
              <span>{t('automation.fieldMergePdf')}</span>
              <ToggleSwitch
                size="sm"
                checked={mergePdf}
                ariaLabel={t('automation.fieldMergePdf')}
                onChange={setMergePdf}
              />
            </div>
            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs font-medium text-[var(--text-primary)]">
              <span>{t('automation.fieldAsZip')}</span>
              <ToggleSwitch
                size="sm"
                checked={asZip}
                ariaLabel={t('automation.fieldAsZip')}
                onChange={setAsZip}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-hover)]"
            >
              {t('automation.cancel')}
            </button>
            <button
              id="wf-submit-btn"
              type="submit"
              disabled={saving}
              className="sift-btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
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
      </motion.div>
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget && !saving) onClose?.();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className="sift-scroll max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[var(--border-hover)] bg-[var(--bg-card)] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-3">
          <h3 className="text-base font-bold text-[var(--text-primary)]">
            {editingFolder ? t('automation.watchModalEdit') : t('automation.watchModalCreate')}
          </h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {error && (
            <div
              id="watch-folder-modal-error"
              className="flex items-start gap-2 rounded-xl border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-600 dark:text-red-300"
            >
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label
              htmlFor="watch-name"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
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
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
            />
          </div>

          <div>
            <label
              htmlFor="watch-source-dir"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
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
                className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
              {desktopNative && (
                <button
                  id="watch-browse-source-btn"
                  type="button"
                  onClick={() => handleBrowseFolder(setSourceDir)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-hover)]"
                >
                  <FolderSearch className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>{t('automation.browseFolder')}</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="watch-output-dir"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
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
                className="min-w-0 flex-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
              />
              {desktopNative && (
                <button
                  id="watch-browse-output-btn"
                  type="button"
                  onClick={() => handleBrowseFolder(setOutputDir)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 text-xs font-semibold text-[var(--text-primary)] hover:border-[var(--border-hover)]"
                >
                  <FolderSearch className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
                  <span>{t('automation.browseFolder')}</span>
                </button>
              )}
            </div>
          </div>

          <div>
            <label
              htmlFor="watch-workflow"
              className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('automation.fieldWorkflowLink')}
            </label>
            <select
              id="watch-workflow"
              value={workflowId}
              onChange={(e) => setWorkflowId(e.target.value)}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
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
            <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] p-3.5">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="watch-format"
                    className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                  >
                    {t('automation.fieldFormat')}
                  </label>
                  <select
                    id="watch-format"
                    value={targetFormat}
                    onChange={(e) => setTargetFormat(e.target.value)}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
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
                  <div className="mb-1 flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]">
                    <label htmlFor="watch-quality">{t('automation.fieldQuality')}</label>
                    <span className="font-mono" style={{ color: 'var(--accent)' }}>
                      {quality}%
                    </span>
                  </div>
                  <input
                    id="watch-quality"
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={quality}
                    onChange={(e) => setQuality(Number(e.target.value))}
                    className="sift-range mt-2 w-full bg-[var(--bg-subtle)]"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="watch-rename"
                  className="mb-1 block text-xs font-semibold text-[var(--text-secondary)]"
                >
                  {t('automation.fieldRenamePattern')}
                </label>
                <input
                  id="watch-rename"
                  type="text"
                  value={renamePattern}
                  onChange={(e) => setRenamePattern(e.target.value)}
                  placeholder="{date}_{name}"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-1.5 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                />
              </div>

              <div className="flex items-center justify-between text-xs font-medium text-[var(--text-primary)]">
                <span>{t('automation.fieldStripMetadata')}</span>
                <ToggleSwitch
                  size="sm"
                  checked={stripMetadata}
                  ariaLabel={t('automation.fieldStripMetadata')}
                  onChange={setStripMetadata}
                />
              </div>
            </div>
          )}

          <div className="divide-y divide-[var(--border-subtle)] rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
            <div className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs">
              <div>
                <p className="font-semibold text-[var(--text-primary)]">
                  {t('automation.fieldDeleteSource')}
                </p>
                <p className="text-[11px] text-[var(--text-muted)]">
                  {t('automation.fieldDeleteSourceWarning')}
                </p>
              </div>
              <ToggleSwitch
                size="sm"
                checked={deleteSource}
                ariaLabel={t('automation.fieldDeleteSource')}
                onChange={setDeleteSource}
              />
            </div>

            <div className="flex items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-[var(--text-primary)]">
              <span>{t('automation.fieldEnabled')}</span>
              <ToggleSwitch
                size="sm"
                checked={enabled}
                ariaLabel={t('automation.fieldEnabled')}
                onChange={setEnabled}
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-hover)]"
            >
              {t('automation.cancel')}
            </button>
            <button
              id="watch-folder-submit-btn"
              type="submit"
              disabled={saving}
              className="sift-btn-accent inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold disabled:opacity-60"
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
      </motion.div>
    </div>
  );
}

export default function AutomationSection({
  shellMode = 'web',
  formatsRefreshKey = 0,
  perfRefreshKey = 0,
  pendingWorkflowRunId = null,
  onPendingWorkflowRunHandled,
  onNotify,
  onConversionSuccess,
  onWatchCountChange,
  onWorkflowsChange,
}) {
  const isDesktopShell = shellMode === 'desktop';
  const { lang, t } = useLanguage();
  const { isCompact } = usePreferences();
  const desktopNative = isTauriDesktop();
  const runInputRef = useRef(null);
  const pendingWorkflowRef = useRef(null);

  const [activeSubTab, setActiveSubTab] = useState('pipelines');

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
    const activeCount = watchFolders.filter((f) => Boolean(f.enabled)).length;
    onWatchCountChange?.(activeCount);
  }, [watchFolders, onWatchCountChange]);

  useEffect(() => {
    onWorkflowsChange?.(workflows);
  }, [workflows, onWorkflowsChange]);

  useEffect(() => {
    if (!desktopNative || isDesktopShell) return undefined;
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
  }, [desktopNative, isDesktopShell]);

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
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [perfRefreshKey]);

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

  const triggerRunWorkflow = useCallback((workflow) => {
    pendingWorkflowRef.current = workflow;
    if (runInputRef.current) {
      runInputRef.current.value = '';
      runInputRef.current.click();
    }
  }, []);

  // Permet à la Command Palette Ctrl+K de lancer un Pipeline directement
  useEffect(() => {
    if (!pendingWorkflowRunId || workflows.length === 0) return;
    const match = workflows.find((w) => w.id === pendingWorkflowRunId);
    onPendingWorkflowRunHandled?.();
    if (match) {
      triggerRunWorkflow(match);
    }
  }, [pendingWorkflowRunId, workflows, triggerRunWorkflow, onPendingWorkflowRunHandled]);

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

  const renderPerformanceBlock = () => (
    <div
      id="performance-profile-panel"
      className="sift-elevated rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold tracking-tight text-[var(--text-primary)] sm:text-base">
            {t('automation.perfTitle')}
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)]">
            {IS_STANDALONE ? t('automation.perfSubtitleStandalone') : t('automation.perfSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="sift-inset-highlight inline-flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-medium text-[var(--text-secondary)] tabular-nums">
            <Cpu className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            <span>{t('automation.cpuCores', { count: perfConfig.cpuCount })}</span>
          </span>
          <span
            id="perf-active-concurrency"
            className="sift-inset-highlight rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--text-primary)] tabular-nums"
          >
            {IS_STANDALONE
              ? t('automation.tasksBadgeStandalone', { count: perfConfig.concurrency })
              : t('automation.concurrencyBadge', { count: perfConfig.concurrency })}
          </span>
          <span
            id="perf-active-threads"
            className="sift-inset-highlight rounded-full border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-mono text-[11px] font-semibold text-[var(--text-primary)] tabular-nums"
          >
            {IS_STANDALONE
              ? t('automation.browserParallelBadge')
              : perfConfig.ffmpegThreads === 0
                ? t('automation.threadsAuto')
                : t('automation.threadsBadge', { threads: perfConfig.ffmpegThreads })}
          </span>
        </div>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        {PROFILE_KEYS.map((id, idx) => {
          const active = perfConfig.performanceProfile === id;
          return (
            <motion.button
              key={id}
              id={`perf-profile-${id}`}
              type="button"
              disabled={savingPerf}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.04, duration: 0.18 }}
              whileTap={{ scale: 0.985 }}
              onClick={() => handleSelectProfile(id)}
              className={`sift-inset-highlight flex flex-col items-start rounded-xl border p-4 text-left transition-all ${
                active
                  ? 'border-[var(--accent)] bg-[var(--bg-card)] shadow-sm'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-app)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-card)]'
              }`}
              style={active ? { boxShadow: '0 0 0 1px var(--accent-ring)' } : undefined}
            >
              <div className="flex w-full items-center justify-between gap-2">
                <span
                  className="inline-flex items-center gap-2 text-sm font-semibold"
                  style={{ color: active ? 'var(--accent)' : 'var(--text-primary)' }}
                >
                  <ProfileIcon id={id} />
                  <span>{t(`automation.profiles.${id}.name`)}</span>
                </span>
                {active && (
                  <CheckCircle2
                    className="h-4 w-4 shrink-0"
                    style={{ color: 'var(--accent)' }}
                  />
                )}
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                {IS_STANDALONE
                  ? t(`automation.profilesStandalone.${id}.desc`)
                  : t(`automation.profiles.${id}.desc`)}
              </p>
            </motion.button>
          );
        })}
      </div>
    </div>
  );

  const renderWorkflowsBlock = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg">
            <Workflow className="h-5 w-5" style={{ color: 'var(--accent)' }} />
            <span>{t('automation.workflowsTitle')}</span>
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)] sm:text-sm">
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
          className="sift-btn-accent inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
        >
          <Plus className="h-4 w-4" />
          <span>{t('automation.newWorkflow')}</span>
        </button>
      </div>

      {workflows.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--border-hover)] bg-[var(--bg-panel)] px-6 py-10 text-center text-sm text-[var(--text-muted)]">
          {t('automation.emptyWorkflows')}
        </div>
      ) : (
        <div className="grid gap-3.5 md:grid-cols-2">
          {workflows.map((wf, idx) => {
            const steps = [];
            steps.push(
              wf.target_format === 'same'
                ? `${t('automation.stepSame')} (${wf.quality}%)`
                : `.${wf.target_format.toUpperCase()} · ${wf.quality}%`,
            );
            if (wf.max_width || wf.max_height) {
              steps.push(
                t('automation.stepResize', {
                  value:
                    wf.max_width && wf.max_height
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
              <motion.article
                key={wf.id}
                id={`workflow-card-${wf.id}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05, duration: 0.2 }}
                className="sift-elevated flex flex-col justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 transition-colors hover:border-[var(--border-hover)] sm:p-5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-bold text-[var(--text-primary)]">{wf.name}</h4>
                    <span
                      className="rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      {wf.target_format === 'same' ? 'SAME' : `.${wf.target_format}`}
                    </span>
                  </div>

                  {wf.description && (
                    <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
                      {wf.description}
                    </p>
                  )}

                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    {steps.map((step, index) => (
                      <span
                        key={`${wf.id}-step-${index}`}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap"
                      >
                        {index > 0 && (
                          <ChevronRight
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)] opacity-65"
                          />
                        )}
                        <span className="sift-inset-highlight rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-0.5 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                          {step}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3.5">
                  <button
                    id={`workflow-run-${wf.id}`}
                    type="button"
                    disabled={isRunning}
                    onClick={() => triggerRunWorkflow(wf)}
                    className="sift-btn-accent inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold disabled:opacity-60"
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
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10"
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
                          className="rounded-lg px-2 py-1 text-xs text-[var(--text-muted)]"
                        >
                          {t('automation.cancel')}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteWfId(wf.id)}
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );

  const renderWatchFoldersBlock = () => (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold tracking-tight text-[var(--text-primary)] sm:text-lg">
            <FolderSync className="h-5 w-5" style={{ color: 'var(--accent)' }} />
            <span>{t('automation.watchTitle')}</span>
          </h3>
          <p className="mt-0.5 text-xs text-[var(--text-muted)] sm:text-sm">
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
            className="sift-btn-accent inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold"
          >
            <Plus className="h-4 w-4" />
            <span>{t('automation.newWatchFolder')}</span>
          </button>
        )}
      </div>

      {IS_STANDALONE ? (
        <div
          id="watch-folders-standalone-banner"
          className="sift-elevated relative overflow-hidden rounded-2xl border border-[var(--border-hover)] bg-[var(--bg-card)] p-5 sm:p-6"
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 right-0 h-56 w-56 rounded-full opacity-35 blur-3xl"
            style={{ backgroundColor: 'var(--accent-soft)' }}
          />
          <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
            <div className="max-w-xl space-y-3">
              <div className="flex items-start gap-3">
                <div
                  className="sift-inset-highlight flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[var(--accent-ring)]"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Monitor className="h-5 w-5" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-[var(--text-primary)] sm:text-base">
                    {t('automation.watchStandaloneTitle')}
                  </h4>
                  <p className="mt-1 text-xs leading-relaxed text-[var(--text-secondary)]">
                    {t('automation.watchStandaloneDesc')}
                  </p>
                </div>
              </div>

              {/* Mini aperçu visuel d'un dossier entrant -> converti automatiquement */}
              <div className="flex flex-wrap items-center gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]/90 px-3.5 py-2.5 text-xs">
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 font-mono text-[11px] font-medium text-[var(--text-secondary)]">
                  <FolderOpen className="h-3.5 w-3.5 text-amber-500" />
                  <span>{t('automation.watchFlowIn')}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>{t('automation.watchFlowAuto')}</span>
                  </span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <ChevronRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>{t('automation.watchFlowOut')}</span>
                  </span>
                </span>
              </div>
            </div>

            <a
              id="watch-standalone-downloads-btn"
              href="#downloads"
              className="sift-btn-accent inline-flex shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold"
            >
              <Download className="h-4 w-4" />
              <span>{t('automation.watchStandaloneCta')}</span>
            </a>
          </div>
        </div>
      ) : (
        <>
          {watchFolders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border-hover)] bg-[var(--bg-panel)] px-6 py-10 text-center text-sm text-[var(--text-muted)]">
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
                    className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 transition-colors hover:border-[var(--border-hover)] sm:p-5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <FolderOpen
                            className="h-4 w-4 shrink-0"
                            style={{ color: 'var(--accent)' }}
                          />
                          <h4 className="text-sm font-bold text-[var(--text-primary)]">
                            {folder.name}
                          </h4>
                          <span
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                              isActive
                                ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-300'
                                : 'border border-[var(--border-subtle)] bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                            }`}
                          >
                            <span
                              className={`h-1.5 w-1.5 rounded-full ${
                                isActive ? 'bg-emerald-500' : 'bg-slate-400'
                              }`}
                            />
                            {isActive ? t('automation.statusActive') : t('automation.statusPaused')}
                          </span>
                          <span className="rounded-full bg-[var(--bg-subtle)] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums">
                            {t('automation.processedCount', { count: folder.processed_count || 0 })}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] text-[var(--text-secondary)]">
                          <span className="truncate rounded-md bg-[var(--bg-app)] px-2 py-0.5">
                            {folder.source_dir}
                          </span>
                          <ArrowRight className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                          <span className="truncate rounded-md bg-[var(--bg-app)] px-2 py-0.5">
                            {folder.output_dir}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-[var(--text-muted)]">
                          <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-0.5 font-medium text-[var(--text-secondary)]">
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
                              ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 hover:bg-amber-500/20 dark:text-amber-300'
                              : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/20 dark:text-emerald-300'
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
                          className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10"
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
                              className="rounded-lg px-2 py-1 text-xs text-[var(--text-muted)]"
                            >
                              {t('automation.cancel')}
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFolderId(folder.id)}
                            className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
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

          {/* Journal en direct */}
          <div
            id="watch-logs-panel"
            className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Activity className="h-4 w-4" style={{ color: 'var(--accent)' }} />
                <h4 className="text-xs font-bold uppercase tracking-wider text-[var(--text-secondary)]">
                  {t('automation.logsTitle')}
                </h4>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={refreshWatchState}
                  disabled={loadingLogs}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-hover)]"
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
                        className="rounded-lg px-2 py-1 text-xs text-[var(--text-muted)]"
                      >
                        {t('automation.cancel')}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmClearLogs(true)}
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-medium text-[var(--text-muted)] hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t('automation.logsClear')}</span>
                    </button>
                  ))}
              </div>
            </div>

            {watchLogs.length === 0 ? (
              <p className="mt-3 text-xs text-[var(--text-muted)]">{t('automation.logsEmpty')}</p>
            ) : (
              <ul className="sift-scroll mt-3 max-h-56 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)]">
                {watchLogs.map((log) => (
                  <li
                    key={log.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2 text-xs"
                  >
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                          log.status === 'error'
                            ? 'bg-red-500/15 text-red-500'
                            : 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        }`}
                      >
                        {log.status === 'error'
                          ? t('automation.logError')
                          : t('automation.logSuccess')}
                      </span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {log.folder_name}
                      </span>
                      <span className="truncate font-mono text-[11px] text-[var(--text-secondary)]">
                        {log.source_file}
                        {log.output_file ? ` → ${log.output_file}` : ''}
                      </span>
                      {log.status === 'error' && log.message && (
                        <span className="text-[11px] text-red-500">({log.message})</span>
                      )}
                    </div>
                    <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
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
  );

  // =========================================================================
  // VUE DESKTOP : SOUS-ONGLETS ANIMÉS (Pipelines · Dossiers surveillés · Performance)
  // =========================================================================
  if (isDesktopShell) {
    const subTabs = [
      { id: 'pipelines', label: t('automation.tabs.pipelines'), icon: Workflow, count: workflows.length },
      {
        id: 'watch',
        label: t('automation.tabs.watch'),
        icon: FolderSync,
        count: watchFolders.filter((f) => Boolean(f.enabled)).length,
      },
      { id: 'performance', label: t('automation.tabs.performance'), icon: Gauge, count: null },
    ];

    return (
      <section
        id="automation"
        className={`flex h-full min-h-0 w-full flex-col overflow-hidden ${
          isCompact ? 'p-3' : 'p-5'
        }`}
      >
        <input
          ref={runInputRef}
          id="workflow-run-file-input"
          type="file"
          multiple
          className="hidden"
          onChange={(e) => handleRunFilesSelected(e.target.files)}
        />

        {/* Barre d'en-tête + sous-onglets animés via layoutId */}
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-3.5">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              {t('shell.nav.automation')}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">{t('automation.subtitle')}</p>
          </div>

          <div
            role="tablist"
            className="sift-inset-highlight flex items-center gap-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-1"
          >
            {subTabs.map((tab) => {
              const Icon = tab.icon;
              const active = activeSubTab === tab.id;
              return (
                <button
                  key={tab.id}
                  id={`automation-tab-${tab.id}`}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setActiveSubTab(tab.id)}
                  className={`relative inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'text-[var(--text-primary)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="automation-subtab-pill"
                      transition={{ type: 'spring', stiffness: 520, damping: 36 }}
                      className="sift-inset-highlight absolute inset-0 rounded-lg bg-[var(--bg-card)] shadow-sm"
                    />
                  )}
                  <Icon
                    className="relative z-10 h-3.5 w-3.5"
                    style={active ? { color: 'var(--accent)' } : undefined}
                  />
                  <span className="relative z-10">{tab.label}</span>
                  {tab.count ? (
                    <span className="relative z-10 rounded-full bg-[var(--bg-app)] px-1.5 font-mono text-[10px] text-[var(--text-secondary)]">
                      {tab.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>

        {/* Contenu scrollable en interne */}
        <div className="sift-scroll mt-4 min-h-0 flex-1 overflow-y-auto pr-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeSubTab}
              initial={{ opacity: 0, y: 7, filter: 'blur(2px)' }}
              animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
              exit={{ opacity: 0, y: -4, filter: 'blur(2px)' }}
              transition={{ duration: 0.16 }}
            >
              {activeSubTab === 'pipelines' && renderWorkflowsBlock()}
              {activeSubTab === 'watch' && renderWatchFoldersBlock()}
              {activeSubTab === 'performance' && renderPerformanceBlock()}
            </motion.div>
          </AnimatePresence>
        </div>

        {workflowModalOpen && (
          <WorkflowModal
            key={editingWorkflow ? editingWorkflow.id : 'new-workflow'}
            editingWorkflow={editingWorkflow}
            outputFormats={outputFormats}
            onClose={() => setWorkflowModalOpen(false)}
            onSave={handleSaveWorkflow}
          />
        )}

        {watchModalOpen && (
          <WatchFolderModal
            key={editingFolder ? editingFolder.id : 'new-watch-folder'}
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

  // =========================================================================
  // VUE WEB CLASSIQUE / GITHUB PAGES
  // =========================================================================
  return (
    <section
      id="automation"
      className="border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl space-y-10 px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <p
            className="text-xs font-semibold uppercase tracking-[0.16em]"
            style={{ color: 'var(--accent)' }}
          >
            {t('automation.sectionTag')}
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-3xl">
            {t('automation.title')}
          </h2>
          <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
            {IS_STANDALONE ? t('automation.subtitleStandalone') : t('automation.subtitle')}
          </p>
        </div>

        <input
          ref={runInputRef}
          id="workflow-run-file-input"
          type="file"
          multiple
          className="hidden"
          onChange={(e) => handleRunFilesSelected(e.target.files)}
        />

        {renderPerformanceBlock()}
        {renderWorkflowsBlock()}

        {desktopNative && (
          <div
            id="windows-integration-panel"
            className="rounded-2xl border border-[var(--accent-ring)] p-5 sm:p-6"
            style={{ backgroundColor: 'var(--accent-soft)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-4 py-3.5">
              <div className="flex items-start gap-3">
                <div
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <MousePointerClick className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-semibold text-[var(--text-primary)] sm:text-sm">
                    {t('automation.contextMenuLabel')}
                  </p>
                  <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                    {contextMenu.loading || contextMenu.supported
                      ? t('automation.contextMenuHint')
                      : t('automation.contextMenuUnsupported')}
                  </p>
                </div>
              </div>
              <ToggleSwitch
                id="windows-context-menu-toggle"
                checked={contextMenu.enabled}
                disabled={contextMenu.loading || contextMenu.saving || !contextMenu.supported}
                ariaLabel={t('automation.contextMenuLabel')}
                onChange={handleToggleContextMenu}
              />
            </div>
          </div>
        )}

        {renderWatchFoldersBlock()}
      </div>

      {workflowModalOpen && (
        <WorkflowModal
          key={editingWorkflow ? editingWorkflow.id : 'new-workflow'}
          editingWorkflow={editingWorkflow}
          outputFormats={outputFormats}
          onClose={() => setWorkflowModalOpen(false)}
          onSave={handleSaveWorkflow}
        />
      )}

      {watchModalOpen && (
        <WatchFolderModal
          key={editingFolder ? editingFolder.id : 'new-watch-folder'}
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
