import {
  Activity,
  Archive,
  ArrowRight,
  Clock,
  Download,
  Files,
  HardDrive,
  History,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { IS_STANDALONE, api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';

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

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function exportHistoryAsJson(rows) {
  const payload = JSON.stringify(rows, null, 2);
  downloadBlob(
    new Blob([payload], { type: 'application/json;charset=utf-8' }),
    `sift-history-${new Date().toISOString().slice(0, 10)}.json`,
  );
}

function exportHistoryAsCsv(rows) {
  const headers = [
    'id',
    'created_at',
    'file_count',
    'source_formats',
    'target_format',
    'original_size',
    'output_size',
    'saved_bytes',
    'as_zip',
  ];
  const escape = (val) => {
    const str = String(val ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    headers.join(','),
    ...rows.map((row) => headers.map((h) => escape(row[h])).join(',')),
  ];
  downloadBlob(
    new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8' }),
    `sift-history-${new Date().toISOString().slice(0, 10)}.csv`,
  );
}

function AnimatedKpiValue({ numericValue, format }) {
  const target = Number(numericValue || 0);
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    if (target <= 0) return undefined;
    let frame = 0;
    const totalFrames = 20;
    let rafId = 0;
    const step = () => {
      frame += 1;
      const eased = 1 - Math.pow(1 - frame / totalFrames, 3);
      setDisplay(Math.round(target * eased));
      if (frame < totalFrames) {
        rafId = requestAnimationFrame(step);
      } else {
        setDisplay(target);
      }
    };
    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [target]);

  const shown = target <= 0 ? 0 : display;
  return <>{format ? format(shown) : String(shown)}</>;
}

export default function HistorySection({ shellMode = 'web', refreshKey, onNotify }) {
  const isDesktopShell = shellMode === 'desktop';
  const { lang, t } = useLanguage();
  const { isCompact } = usePreferences();

  const [entries, setEntries] = useState([]);
  const [stats, setStats] = useState(EMPTY_STATS);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [exportFilter, setExportFilter] = useState('all'); // 'all' | 'zip' | 'single'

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
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return entries.filter((entry) => {
      if (exportFilter === 'zip' && !entry.as_zip) return false;
      if (exportFilter === 'single' && entry.as_zip) return false;
      if (!q) return true;
      const hay = [
        entry.source_formats,
        entry.target_format,
        formatDate(entry.created_at, lang),
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [entries, exportFilter, searchQuery, lang]);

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
      numericValue: stats.totalConversions,
      format: (v) => String(v),
    },
    {
      id: 'kpi-files',
      icon: Files,
      label: t('history.kpiFiles'),
      numericValue: stats.totalFiles,
      format: (v) => String(v),
    },
    {
      id: 'kpi-saved',
      icon: HardDrive,
      label: t('history.kpiSavedSpace'),
      numericValue: Math.max(0, stats.totalSavedBytes),
      format: (v) => formatBytes(v, lang),
      highlight: stats.totalSavedBytes > 0,
    },
  ];

  const renderTableCard = (desktopFill = false) => (
    <div
      className={`sift-elevated overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] ${
        desktopFill ? 'flex min-h-0 flex-1 flex-col' : 'mt-6'
      }`}
    >
      {/* Barre de recherche + filtres + export CSV/JSON */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2.5 border-b border-[var(--border-subtle)] px-4 py-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          <div className="relative min-w-[180px] max-w-xs flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
            <input
              id="history-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t('history.searchPlaceholder')}
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] py-1.5 pr-3 pl-8 text-xs text-[var(--text-primary)] outline-none placeholder:text-[var(--text-muted)] focus:border-[var(--accent)]"
            />
          </div>

          <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] p-0.5 text-[11px]">
            {[
              { id: 'all', label: t('history.filterAll') },
              { id: 'zip', label: 'ZIP' },
              { id: 'single', label: t('presets.singleBadge') },
            ].map((f) => {
              const active = exportFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setExportFilter(f.id)}
                  className={`rounded-md px-2 py-1 font-medium transition-colors ${
                    active
                      ? 'bg-[var(--bg-card)] text-[var(--text-primary)] shadow-2xs'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {f.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {entries.length > 0 && (
            <>
              <button
                id="history-export-csv"
                type="button"
                onClick={() => {
                  exportHistoryAsCsv(filteredEntries);
                  onNotify?.({ type: 'info', message: t('history.exportedCsvToast') });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
              >
                <Download className="h-3 w-3" />
                <span>CSV</span>
              </button>
              <button
                id="history-export-json"
                type="button"
                onClick={() => {
                  exportHistoryAsJson(filteredEntries);
                  onNotify?.({ type: 'info', message: t('history.exportedJsonToast') });
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2.5 py-1.5 font-mono text-[11px] font-semibold text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
              >
                <Download className="h-3 w-3" />
                <span>JSON</span>
              </button>
            </>
          )}
          <span className="ml-1 font-mono text-xs text-[var(--text-muted)] tabular-nums">
            {filteredEntries.length}
          </span>
        </div>
      </div>

      {loading ? (
        <div className="space-y-2.5 p-5">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-11 animate-pulse rounded-xl bg-[var(--bg-subtle)]" />
          ))}
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center px-6 py-12 text-center text-sm text-[var(--text-muted)]">
          <History className="mb-2.5 h-6 w-6 opacity-40" />
          <p>{entries.length === 0 ? t('history.empty') : t('history.noSearchResults')}</p>
          {entries.length === 0 && !desktopFill && (
            <a
              href="#converter"
              className="sift-btn-secondary mt-4 inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
            >
              <span>{t('history.emptyCta')}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      ) : (
        <div className={`sift-scroll overflow-auto ${desktopFill ? 'min-h-0 flex-1' : ''}`}>
          <table className="w-full min-w-[660px] border-collapse text-left text-sm">
            <thead className="sticky top-0 z-10 bg-[var(--bg-panel)]">
              <tr className="border-b border-[var(--border-subtle)] text-[11px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
                <th className="px-4 py-2.5">{t('history.colDate')}</th>
                <th className="px-4 py-2.5">{t('history.colFiles')}</th>
                <th className="px-4 py-2.5">{t('history.colFormats')}</th>
                <th className="px-4 py-2.5">{t('history.colSize')}</th>
                <th className="px-4 py-2.5">{t('history.colGain')}</th>
                <th className="px-4 py-2.5">{t('history.colExport')}</th>
                <th className="px-4 py-2.5 text-right">{t('history.colAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {filteredEntries.map((entry) => {
                const sourceList = String(entry.source_formats || '')
                  .split(',')
                  .map((s) => s.trim())
                  .filter(Boolean);
                const pct = computeSavedPercent(entry.original_size, entry.saved_bytes);
                const isPositive = entry.saved_bytes > 0;
                const isNegative = entry.saved_bytes < 0;
                const cellPy = isCompact ? 'py-2' : 'py-3';

                return (
                  <tr
                    key={entry.id}
                    id={`history-row-${entry.id}`}
                    className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.025]"
                  >
                    <td
                      className={`whitespace-nowrap px-4 ${cellPy} text-xs text-[var(--text-muted)] tabular-nums`}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 opacity-70" />
                        {formatDate(entry.created_at, lang)}
                      </span>
                    </td>

                    <td
                      className={`whitespace-nowrap px-4 ${cellPy} font-mono text-xs font-semibold text-[var(--text-primary)] tabular-nums`}
                    >
                      {entry.file_count === 1
                        ? t('converter.fileCountOne')
                        : t('converter.fileCountMany', { count: entry.file_count })}
                    </td>

                    <td className={`whitespace-nowrap px-4 ${cellPy}`}>
                      <div className="inline-flex items-center gap-1.5">
                        <div className="flex flex-wrap gap-1">
                          {sourceList.map((ext) => (
                            <span
                              key={ext}
                              className="rounded-md bg-[var(--bg-subtle)] px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase text-[var(--text-secondary)]"
                            >
                              .{ext}
                            </span>
                          ))}
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                        <span
                          className="rounded-md px-1.5 py-0.5 font-mono text-[11px] font-semibold uppercase"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          {entry.target_format === 'same'
                            ? t('presets.sameFormatBadge')
                            : `.${entry.target_format}`}
                        </span>
                      </div>
                    </td>

                    <td
                      className={`whitespace-nowrap px-4 ${cellPy} font-mono text-xs text-[var(--text-secondary)] tabular-nums`}
                    >
                      <span>{formatBytes(entry.original_size, lang)}</span>
                      <span className="mx-1.5 text-[var(--text-muted)]">→</span>
                      <span className="font-semibold text-[var(--text-primary)]">
                        {formatBytes(entry.output_size, lang)}
                      </span>
                    </td>

                    <td className={`whitespace-nowrap px-4 ${cellPy}`}>
                      <span
                        className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${
                          isPositive
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                            : isNegative
                              ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                              : 'bg-[var(--bg-subtle)] text-[var(--text-muted)]'
                        }`}
                      >
                        {isPositive ? `-${pct}%` : isNegative ? `+${Math.abs(pct)}%` : '0%'}
                      </span>
                    </td>

                    <td className={`whitespace-nowrap px-4 ${cellPy}`}>
                      {entry.as_zip ? (
                        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2 py-0.5 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                          <Archive className="h-3 w-3" style={{ color: 'var(--accent)' }} />
                          ZIP
                        </span>
                      ) : (
                        <span className="text-xs text-[var(--text-muted)]">
                          {t('presets.singleBadge')}
                        </span>
                      )}
                    </td>

                    <td className={`whitespace-nowrap px-4 ${cellPy} text-right`}>
                      <button
                        id={`history-delete-${entry.id}`}
                        type="button"
                        disabled={deletingId === entry.id}
                        onClick={() => handleDeleteEntry(entry.id)}
                        aria-label={t('history.deleteEntry')}
                        className="inline-flex items-center rounded-lg p-1.5 text-[var(--text-muted)] transition-colors hover:bg-red-500/10 hover:text-red-500 disabled:opacity-50"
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
  );

  // =========================================================================
  // VUE DESKTOP PLEIN ÉCRAN (KPIs compacts animés + table scrollable interne)
  // =========================================================================
  if (isDesktopShell) {
    return (
      <section
        id="history"
        className={`flex h-full min-h-0 w-full flex-col gap-3.5 overflow-hidden ${
          isCompact ? 'p-3' : 'p-5'
        }`}
      >
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold tracking-tight text-[var(--text-primary)]">
              {t('shell.nav.history')}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">{t('history.subtitle')}</p>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="history-refresh-btn"
              type="button"
              onClick={reloadNow}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:text-[var(--text-primary)] disabled:opacity-60"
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
                    className="rounded-xl bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    {t('history.confirmClear')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)]"
                  >
                    {t('history.cancel')}
                  </button>
                </div>
              ) : (
                <button
                  id="history-clear-all-btn"
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-1.5 text-xs font-semibold text-[var(--text-secondary)] hover:border-red-500/35 hover:bg-red-500/10 hover:text-red-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('history.clearAll')}</span>
                </button>
              ))}
          </div>
        </div>

        {/* 3 Cartes KPI compactes animées */}
        <div className="grid shrink-0 gap-3 sm:grid-cols-3">
          {kpiCards.map((card, idx) => {
            const Icon = card.icon;
            return (
              <motion.div
                key={card.id}
                id={card.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.05, duration: 0.22 }}
                className={`sift-elevated flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] ${
                  isCompact ? 'p-3.5' : 'p-4'
                }`}
              >
                <div>
                  <p className="text-[11px] font-medium text-[var(--text-secondary)]">
                    {card.label}
                  </p>
                  <p
                    className={`mt-1 font-mono text-xl font-bold tracking-tight tabular-nums ${
                      card.highlight
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    <AnimatedKpiValue numericValue={card.numericValue} format={card.format} />
                  </p>
                </div>
                <div
                  className="sift-inset-highlight flex h-9 w-9 items-center justify-center rounded-xl"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Icon className="h-4 w-4" />
                </div>
              </motion.div>
            );
          })}
        </div>

        {renderTableCard(true)}
      </section>
    );
  }

  // =========================================================================
  // VUE WEB CLASSIQUE
  // =========================================================================
  return (
    <section
      id="history"
      className="border-b border-[var(--border-subtle)] bg-[var(--bg-app)] py-20 sm:py-24"
    >
      <div className="mx-auto max-w-6xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <p
              className="text-xs font-semibold uppercase tracking-[0.16em]"
              style={{ color: 'var(--accent)' }}
            >
              {t('history.sectionTag')}
            </p>
            <h2 className="mt-2 text-2xl font-bold tracking-[-0.025em] text-[var(--text-primary)] sm:text-3xl">
              {t('history.title')}
            </h2>
            <p className="mt-2.5 text-sm leading-relaxed text-[var(--text-secondary)] sm:text-base">
              {IS_STANDALONE ? t('history.subtitleStandalone') : t('history.subtitle')}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              id="history-refresh-btn"
              type="button"
              onClick={reloadNow}
              disabled={refreshing}
              className="sift-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold disabled:opacity-60"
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
                    className="rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-700"
                  >
                    {t('history.confirmClear')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmClearAll(false)}
                    className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)]"
                  >
                    {t('history.cancel')}
                  </button>
                </div>
              ) : (
                <button
                  id="history-clear-all-btn"
                  type="button"
                  onClick={() => setConfirmClearAll(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-3.5 py-2 text-xs font-semibold text-[var(--text-secondary)] hover:border-red-500/35 hover:bg-red-500/10 hover:text-red-500"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>{t('history.clearAll')}</span>
                </button>
              ))}
          </div>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <div
                key={card.id}
                id={card.id}
                className="sift-elevated flex items-center justify-between rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-panel)] p-5"
              >
                <div>
                  <p className="text-xs font-medium text-[var(--text-muted)]">{card.label}</p>
                  <p
                    className={`mt-1.5 font-mono text-2xl font-bold tracking-tight tabular-nums ${
                      card.highlight
                        ? 'text-emerald-600 dark:text-emerald-400'
                        : 'text-[var(--text-primary)]'
                    }`}
                  >
                    <AnimatedKpiValue numericValue={card.numericValue} format={card.format} />
                  </p>
                </div>
                <div
                  className="flex h-11 w-11 items-center justify-center rounded-xl"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Icon className="h-5 w-5" />
                </div>
              </div>
            );
          })}
        </div>

        {renderTableCard(false)}
      </div>
    </section>
  );
}
