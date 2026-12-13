import {
  Activity,
  Archive,
  ArrowRight,
  Clock,
  Files,
  HardDrive,
  History,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';

const EMPTY_STATS = {
  totalConversions: 0,
  totalFiles: 0,
  totalOriginalBytes: 0,
  totalOutputBytes: 0,
  totalSavedBytes: 0,
};

function formatBytes(bytes, lang) {
  const num = Number(bytes || 0);
  const abs = Math.abs(num);
  const sign = num < 0 ? '-' : '';
  const unitB = lang === 'en' ? 'B' : 'o';
  const unitKB = lang === 'en' ? 'KB' : 'Ko';
  const unitMB = lang === 'en' ? 'MB' : 'Mo';
  const unitGB = lang === 'en' ? 'GB' : 'Go';

  if (abs < 1024) return `${sign}${abs} ${unitB}`;
  if (abs < 1024 * 1024) return `${sign}${(abs / 1024).toFixed(1)} ${unitKB}`;
  if (abs < 1024 * 1024 * 1024) return `${sign}${(abs / (1024 * 1024)).toFixed(2)} ${unitMB}`;
  return `${sign}${(abs / (1024 * 1024 * 1024)).toFixed(2)} ${unitGB}`;
}

function formatDate(rawDate, lang) {
  if (!rawDate) return '';
  const iso = rawDate.includes('T') ? rawDate : `${rawDate.replace(' ', 'T')}Z`;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return rawDate;
  return new Intl.DateTimeFormat(lang === 'en' ? 'en-US' : 'fr-FR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(date);
}

function computeSavedPercent(originalSize, savedBytes) {
  if (!originalSize || originalSize <= 0) return 0;
  return Number(((savedBytes / originalSize) * 100).toFixed(1));
}

export default function HistorySection({ refreshKey, onNotify }) {
  const { lang, t } = useLanguage();

  const [entries, setEntries] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const reloadNow = useCallback(async () => {
    setRefreshing(true);
    try {
      const [historyData, statsData] = await Promise.all([
        api.getHistory(50),
        api.getHistoryStats(),
      ]);
      if (Array.isArray(historyData)) setEntries(historyData);
      if (statsData && typeof statsData === 'object') setStats(statsData);
    } catch {
      // Silencieux si backend hors ligne
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.getHistory(50), api.getHistoryStats()])
      .then(([historyData, statsData]) => {
        if (cancelled) return;
        if (Array.isArray(historyData)) setEntries(historyData);
        if (statsData && typeof statsData === 'object') setStats(statsData);
      })
      .catch(() => {
        // Silencieux si backend hors ligne
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const handleDeleteEntry = async (id) => {
    setDeletingId(id);
    try {
      await api.deleteHistoryEntry(id);
      await reloadNow();
      onNotify?.({ type: 'success', message: t('history.deletedEntryToast') });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    } finally {
      setDeletingId(null);
    }
  };

  const handleClearAll = async () => {
    try {
      await api.clearHistory();
      setEntries([]);
      setStats(EMPTY_STATS);
      setConfirmClearAll(false);
      onNotify?.({ type: 'success', message: t('history.clearedAllToast') });
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    }
  };

  const kpiCards = [
    {
      id: 'kpi-conversions',
      icon: Activity,
      label: t('history.kpiConversions'),
      value: String(stats.totalConversions),
    },
    {
      id: 'kpi-files',
      icon: Files,
      label: t('history.kpiFiles'),
      value: String(stats.totalFiles),
    },
    {
      id: 'kpi-saved',
      icon: HardDrive,
      label: t('history.kpiSavedSpace'),
      value: formatBytes(Math.max(0, stats.totalSavedBytes), lang),
      highlight: stats.totalSavedBytes > 0,
    },
  ];

  return (
    <section
      id="history"
      className="border-b border-slate-200/70 bg-white py-20 sm:py-24 dark:border-slate-800/70 dark:bg-[#0B1120]"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        {/* En-tête de section */}
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[#2563EB] dark:text-blue-400">
              {t('history.sectionTag')}
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-[#0F172A] sm:text-3xl dark:text-white">
              {t('history.title')}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-600 sm:text-base dark:text-slate-400">
              {t('history.subtitle')}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="history-refresh-btn"
              type="button"
              onClick={reloadNow}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>{t('history.refresh')}</span>
            </button>

            {entries.length > 0 &&
              (confirmClearAll ? (
                <div className="flex items-center gap-1.5">
                  <button
                    id="history-confirm-clear-btn"
                    type="button"
                    onClick={handleClearAll}
                    className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700"
                  >
                    {t('history.confirmClear')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                  >
                    {t('history.cancel')}
                  </button>
                </div>
              ) : (
                <button
                  id="history-clear-all-btn"
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-red-500/30 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('history.clearAll')}</span>
                </button>
              ))}
          </div>
        </div>

        {/* 3 Cartes KPI */}
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.id}
                id={card.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200/85 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div>
                  <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {card.label}
                  </p>
                  <p
                    className={`mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums ${
                      card.highlight
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[#0F172A] dark:text-white'
                    }`}
                  >
                    {card.value}
                  </p>
                </div>
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#2563EB] shadow-2xs ring-1 ring-slate-200/80 dark:bg-slate-800 dark:text-blue-400 dark:ring-slate-700">
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            );
          })}
        </div>

        {/* Tableau / Liste des conversions récentes */}
        <div className="mt-6 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_1px_3px_rgba(15,23,42,0.04)] dark:border-slate-800 dark:bg-slate-900/80">
          <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
            <div className="flex items-center gap-2">
              <History className="h-4 w-4 text-[#2563EB] dark:text-blue-400" />
              <h3 className="text-sm font-semibold text-[#0F172A] dark:text-white">
                {t('history.recentTitle')}
              </h3>
            </div>
            <span className="font-mono text-xs text-slate-400 tabular-nums dark:text-slate-500">
              {entries.length}
            </span>
          </div>

          {loading ? (
            <div className="space-y-2.5 p-5">
              {[1, 2, 3].map((i) => (
                <div
                  key={i}
                  className="h-12 animate-pulse rounded-xl bg-slate-50 dark:bg-slate-800/40"
                />
              ))}
            </div>
          ) : entries.length === 0 ? (
            <div className="px-6 py-12 text-center text-sm text-slate-500 dark:text-slate-400">
              {t('history.empty')}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:border-slate-800 dark:bg-slate-950/50 dark:text-slate-400">
                    <th className="px-5 py-3">{t('history.colDate')}</th>
                    <th className="px-4 py-3">{t('history.colFiles')}</th>
                    <th className="px-4 py-3">{t('history.colFormats')}</th>
                    <th className="px-4 py-3">{t('history.colSize')}</th>
                    <th className="px-4 py-3">{t('history.colGain')}</th>
                    <th className="px-4 py-3">{t('history.colExport')}</th>
                    <th className="px-5 py-3 text-right">{t('history.colAction')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {entries.map((entry) => {
                    const sourceList = String(entry.source_formats || '')
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean);
                    const pct = computeSavedPercent(entry.original_size, entry.saved_bytes);
                    const isPositive = entry.saved_bytes > 0;
                    const isNegative = entry.saved_bytes < 0;

                    return (
                      <tr
                        key={entry.id}
                        id={`history-row-${entry.id}`}
                        className="transition-colors hover:bg-slate-50/70 dark:hover:bg-slate-800/35"
                      >
                        <td className="whitespace-nowrap px-5 py-3.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-3.5 w-3.5 opacity-70" />
                            {formatDate(entry.created_at, lang)}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs font-semibold text-[#0F172A] tabular-nums dark:text-slate-100">
                          {entry.file_count === 1
                            ? t('converter.fileCountOne')
                            : t('converter.fileCountMany', { count: entry.file_count })}
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5">
                          <div className="inline-flex items-center gap-1.5">
                            <div className="flex flex-wrap gap-1">
                              {sourceList.map((ext) => (
                                <span
                                  key={ext}
                                  className="rounded-md bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                                >
                                  .{ext}
                                </span>
                              ))}
                            </div>
                            <ArrowRight className="h-3.5 w-3.5 text-slate-400" />
                            <span className="rounded-md bg-[#2563EB]/10 px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-[#2563EB] dark:bg-blue-500/20 dark:text-blue-300">
                              {entry.target_format === 'same'
                                ? t('presets.sameFormatBadge')
                                : `.${entry.target_format}`}
                            </span>
                          </div>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-300">
                          <span>{formatBytes(entry.original_size, lang)}</span>
                          <span className="mx-1.5 text-slate-400">→</span>
                          <span className="font-semibold text-[#0F172A] dark:text-white">
                            {formatBytes(entry.output_size, lang)}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5">
                          <span
                            className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                              isPositive
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300'
                                : isNegative
                                  ? 'bg-amber-100 text-amber-700 dark:bg-amber-500/20 dark:text-amber-300'
                                  : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {isPositive
                              ? `-${pct}%`
                              : isNegative
                                ? `+${Math.abs(pct)}%`
                                : '0%'}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-4 py-3.5">
                          {entry.as_zip ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
                              <Archive className="h-3 w-3 text-[#2563EB] dark:text-blue-400" />
                              ZIP
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400 dark:text-slate-500">
                              {t('presets.singleBadge')}
                            </span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-5 py-3.5 text-right">
                          <button
                            id={`history-delete-${entry.id}`}
                            type="button"
                            disabled={deletingId === entry.id}
                            onClick={() => handleDeleteEntry(entry.id)}
                            aria-label={t('history.deleteEntry')}
                            className="inline-flex items-center rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50 dark:hover:bg-red-500/10 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
