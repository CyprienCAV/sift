import { Bookmark, Check, FileArchive, Pencil, Plus, Sliders, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useLanguage } from '../context/LanguageContext.jsx';

export default function PresetsPanel({
  presets,
  loading,
  activePresetId,
  onApplyPreset,
  onCreateClick,
  onEditClick,
  onDeletePreset,
}) {
  const { t } = useLanguage();
  const [confirmingId, setConfirmingId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);

  const handleDelete = async (id) => {
    setDeletingId(id);
    try {
      await onDeletePreset(id);
    } finally {
      setDeletingId(null);
      setConfirmingId(null);
    }
  };

  return (
    <aside className="flex flex-col rounded-2xl border border-slate-200/90 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 dark:border-slate-800 dark:bg-slate-900/80">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Bookmark className="h-4 w-4 text-[#2563EB] dark:text-blue-400" />
            <h3 className="text-base font-semibold tracking-tight text-[#0F172A] dark:text-white">
              {t('presets.title')}
            </h3>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {t('presets.subtitle')}
          </p>
        </div>

        <button
          id="presets-new-btn"
          type="button"
          onClick={onCreateClick}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0F172A] px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-800 dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8]"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{t('presets.newButton')}</span>
        </button>
      </div>

      <div className="mt-5 flex-1 space-y-2.5">
        {loading ? (
          <div className="space-y-2.5">
            {[1, 2].map((i) => (
              <div
                key={i}
                className="h-24 animate-pulse rounded-xl border border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-800/40"
              />
            ))}
          </div>
        ) : presets.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            {t('presets.empty')}
          </div>
        ) : (
          presets.map((preset) => {
            const isActive = activePresetId === preset.id;
            const isConfirming = confirmingId === preset.id;

            return (
              <div
                key={preset.id}
                className={`group rounded-xl border transition-all duration-150 ${
                  isActive
                    ? 'border-[#2563EB] bg-[#2563EB]/[0.04] dark:border-blue-500 dark:bg-blue-500/[0.08]'
                    : 'border-slate-200/85 bg-slate-50/50 hover:border-slate-300 hover:bg-white dark:border-slate-800 dark:bg-slate-950/40 dark:hover:border-slate-700 dark:hover:bg-slate-900'
                }`}
              >
                <button
                  id={`preset-apply-${preset.id}`}
                  type="button"
                  onClick={() => onApplyPreset(preset)}
                  className="w-full px-4 pt-3.5 pb-2.5 text-left focus:outline-none"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-sm font-semibold text-[#0F172A] dark:text-white">
                      {preset.name}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-white px-2 py-0.5 font-mono text-[11px] font-semibold uppercase text-[#2563EB] ring-1 ring-slate-200/90 dark:bg-slate-900 dark:text-blue-400 dark:ring-slate-700">
                      {isActive && <Check className="h-3 w-3" />}
                      {preset.target_format === 'same'
                        ? t('presets.sameFormatBadge')
                        : `.${preset.target_format}`}
                    </span>
                  </div>

                  {preset.description && (
                    <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {preset.description}
                    </p>
                  )}

                  <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100/90 px-2 py-0.5 tabular-nums dark:bg-slate-800/80">
                      <Sliders className="h-3 w-3" />
                      {t('presets.qualityBadge', { value: preset.quality })}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-md bg-slate-100/90 px-2 py-0.5 dark:bg-slate-800/80">
                      <FileArchive className="h-3 w-3" />
                      {preset.as_zip ? t('presets.zipBadge') : t('presets.singleBadge')}
                    </span>
                  </div>
                </button>

                <div className="flex items-center justify-end gap-1 border-t border-slate-200/60 px-3 py-2 dark:border-slate-800/80">
                  <button
                    id={`preset-edit-${preset.id}`}
                    type="button"
                    onClick={() => onEditClick(preset)}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-[#0F172A] dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-white"
                  >
                    <Pencil className="h-3 w-3" />
                    <span>{t('presets.editAction')}</span>
                  </button>

                  {isConfirming ? (
                    <div className="flex items-center gap-1">
                      <button
                        id={`preset-confirm-delete-${preset.id}`}
                        type="button"
                        disabled={deletingId === preset.id}
                        onClick={() => handleDelete(preset.id)}
                        className="rounded-lg bg-red-600 px-2 py-1 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
                      >
                        {t('presets.confirmDelete')}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmingId(null)}
                        className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800"
                      >
                        {t('presets.cancel')}
                      </button>
                    </div>
                  ) : (
                    <button
                      id={`preset-delete-${preset.id}`}
                      type="button"
                      onClick={() => setConfirmingId(preset.id)}
                      className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-slate-500 transition-colors hover:bg-red-50 hover:text-red-600 dark:text-slate-400 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" />
                      <span>{t('presets.deleteAction')}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
}
