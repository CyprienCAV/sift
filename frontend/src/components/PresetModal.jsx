import { X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext.jsx';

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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-xs dark:bg-black/65"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preset-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md animate-sift-in rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        <div className="flex items-center justify-between border-b border-slate-100 pb-4 dark:border-slate-800">
          <h3
            id="preset-modal-title"
            className="text-base font-semibold tracking-tight text-[#0F172A] dark:text-white"
          >
            {editingPreset ? t('presets.modalEditTitle') : t('presets.modalCreateTitle')}
          </h3>
          <button
            id="preset-modal-close"
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            aria-label={t('presets.cancel')}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="preset-name-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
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
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition-colors placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="preset-format-select"
                className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                {t('presets.formatLabel')}
              </label>
              <select
                id="preset-format-select"
                value={targetFormat}
                onChange={(e) => setTargetFormat(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-[#0F172A] outline-none transition-colors focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white"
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
                className="mb-1.5 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-300"
              >
                <span>{t('presets.qualityLabel')}</span>
                <span className="font-mono text-[#2563EB] tabular-nums dark:text-blue-400">
                  {quality}%
                </span>
              </label>
              <div className="flex h-[42px] items-center rounded-xl border border-slate-200 bg-slate-50/70 px-3 dark:border-slate-700 dark:bg-slate-950">
                <input
                  id="preset-quality-input"
                  type="range"
                  min={10}
                  max={100}
                  step={5}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="sift-range w-full bg-slate-200 dark:bg-slate-800"
                />
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-200/90 bg-slate-50/60 px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950/60">
            <span className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {t('presets.asZipLabel')}
            </span>
            <input
              id="preset-aszip-checkbox"
              type="checkbox"
              checked={asZip}
              onChange={(e) => setAsZip(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 accent-[#2563EB]"
            />
          </label>

          <div>
            <label
              htmlFor="preset-description-input"
              className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300"
            >
              {t('presets.descriptionLabel')}
            </label>
            <textarea
              id="preset-description-input"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={t('presets.descriptionPlaceholder')}
              className="w-full resize-none rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-[#0F172A] outline-none transition-colors placeholder:text-slate-400 focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 dark:border-slate-700 dark:bg-slate-950 dark:text-white dark:placeholder:text-slate-500"
            />
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
            >
              {t('presets.cancel')}
            </button>
            <button
              id="preset-modal-submit"
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-[#2563EB] px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting
                ? t('presets.saving')
                : editingPreset
                  ? t('presets.saveButton')
                  : t('presets.createButton')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
