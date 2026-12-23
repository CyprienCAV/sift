import { X } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext.jsx';
import ToggleSwitch from './ToggleSwitch.jsx';

export default function PresetModal({
  editingPreset,
  outputFormats,
  onClose,
  onSubmit,
}) {
  const { t } = useLanguage();
  const [name, setName] = useState(editingPreset?.name || '');
  const [targetFormat, setTargetFormat] = useState(
    editingPreset?.target_format || outputFormats[0] || 'jpg',
  );
  const [quality, setQuality] = useState(Number(editingPreset?.quality ?? 80));
  const [asZip, setAsZip] = useState(Boolean(editingPreset?.as_zip));
  const [description, setDescription] = useState(editingPreset?.description || '');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(t('presets.validationName'));
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onSubmit({
        name: name.trim(),
        target_format: targetFormat,
        quality: Number(quality),
        as_zip: asZip ? 1 : 0,
        description: description.trim(),
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Erreur lors de la sauvegarde.');
    } finally {
      setSubmitting(false);
    }
  };

  const qualityFillPct = ((quality - 10) / 90) * 100;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preset-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.16 }}
        className="sift-elevated w-full max-w-md rounded-2xl border border-[var(--border-hover)] bg-[var(--bg-card)] p-6 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
          <h3
            id="preset-modal-title"
            className="text-base font-semibold tracking-tight text-[var(--text-primary)]"
          >
            {editingPreset ? t('presets.modalEditTitle') : t('presets.modalCreateTitle')}
          </h3>
          <button
            id="preset-modal-close"
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/10"
            aria-label={t('presets.cancel')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs font-medium text-red-600 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="preset-name-input"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('presets.nameLabel')}
            </label>
            <input
              id="preset-name-input"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('presets.namePlaceholder')}
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="preset-format-select"
                className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
              >
                {t('presets.formatLabel')}
              </label>
              <select
                id="preset-format-select"
                value={targetFormat}
                onChange={(e) => setTargetFormat(e.target.value)}
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3 py-2.5 font-mono text-sm text-[var(--text-primary)] outline-none transition-colors focus:border-[var(--accent)]"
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
              <label
                htmlFor="preset-quality-input"
                className="mb-1.5 flex items-center justify-between text-xs font-semibold text-[var(--text-secondary)]"
              >
                <span>{t('presets.qualityLabel')}</span>
                <span className="font-mono tabular-nums" style={{ color: 'var(--accent)' }}>
                  {quality}%
                </span>
              </label>
              <div className="flex h-[42px] items-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3">
                <input
                  id="preset-quality-input"
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  style={{
                    background: `linear-gradient(to right, var(--accent) 0%, var(--accent-end) ${qualityFillPct}%, var(--bg-subtle) ${qualityFillPct}%, var(--bg-subtle) 100%)`,
                  }}
                  className="sift-range w-full"
                />
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2.5">
            <span className="text-sm font-medium text-[var(--text-primary)]">
              {t('presets.asZipLabel')}
            </span>
            <ToggleSwitch
              id="preset-aszip-toggle"
              size="sm"
              checked={asZip}
              ariaLabel={t('presets.asZipLabel')}
              onChange={setAsZip}
            />
          </div>

          <div>
            <label
              htmlFor="preset-description-input"
              className="mb-1.5 block text-xs font-semibold text-[var(--text-secondary)]"
            >
              {t('presets.descriptionLabel')}
            </label>
            <textarea
              id="preset-description-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('presets.descriptionPlaceholder')}
              className="w-full resize-none rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-app)] px-3.5 py-2.5 text-sm text-[var(--text-primary)] outline-none transition-colors placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="sift-btn-secondary rounded-xl px-4 py-2 text-sm font-medium"
            >
              {t('presets.cancel')}
            </button>
            <button
              id="preset-modal-submit"
              type="submit"
              disabled={submitting}
              className="sift-btn-accent rounded-xl px-4 py-2 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? t('presets.saving')
                : editingPreset
                  ? t('presets.saveButton')
                  : t('presets.createButton')}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
}
