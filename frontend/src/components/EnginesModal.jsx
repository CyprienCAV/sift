import {
  AlertCircle,
  ArrowDown,
  CheckCircle2,
  Cpu,
  Download,
  Film,
  HardDrive,
  Loader2,
  Lock,
  Monitor,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { IS_STANDALONE, api } from '../api/client.js';
import { useLanguage } from '../context/LanguageContext.jsx';

const DISPLAY_FORMATS = ['mp4', 'webm', 'mov', 'gif', 'mp3', 'wav', 'ogg', 'flac', 'm4a'];

function formatDiskSize(bytes, lang) {
  if (!Number.isFinite(bytes) || bytes <= 0) return null;
  const unitKB = lang === 'en' ? 'KB' : 'Ko';
  const unitMB = lang === 'en' ? 'MB' : 'Mo';
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} ${unitKB}`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} ${unitMB}`;
}

export default function EnginesModal({ isOpen, onClose, onEnginesChanged, onNotify }) {
  const { lang, t } = useLanguage();
  const [engines, setEngines] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [confirmUninstallId, setConfirmUninstallId] = useState(null);
  const [uninstallingId, setUninstallingId] = useState(null);
  const [startingInstallId, setStartingInstallId] = useState(null);

  const prevBusyRef = useRef(false);

  const fetchEngines = useCallback(async () => {
    const list = await api.getEngines();
    return Array.isArray(list) ? list : [];
  }, []);

  // Chargement à l'ouverture de la modale
  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;

    fetchEngines()
      .then((list) => {
        if (cancelled) return;
        setEngines(list);
        setLoadError('');
        const isBusy = list.some((e) => e.status === 'downloading' || e.status === 'extracting');
        prevBusyRef.current = isBusy;
      })
      .catch((err) => {
        if (!cancelled) {
          setLoadError(err?.message || t('engines.loadError'));
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, fetchEngines, t]);

  // Fermeture au clavier (Échap)
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const hasActiveJob = engines.some((e) => e.status === 'downloading' || e.status === 'extracting');

  // Polling toutes les 800 ms pendant un téléchargement / une extraction
  useEffect(() => {
    if (!isOpen || !hasActiveJob) return undefined;
    let cancelled = false;

    const timer = setInterval(() => {
      fetchEngines()
        .then((list) => {
          if (cancelled) return;
          setEngines(list);

          const stillBusy = list.some(
            (e) => e.status === 'downloading' || e.status === 'extracting',
          );
          if (prevBusyRef.current && !stillBusy) {
            prevBusyRef.current = false;
            onEnginesChanged?.(list);

            const ffmpeg = list.find((e) => e.id === 'ffmpeg');
            if (ffmpeg?.installed) {
              onNotify?.({
                type: 'success',
                message: t('engines.installedToast'),
              });
            } else if (ffmpeg?.status === 'error' && ffmpeg.error) {
              onNotify?.({
                type: 'error',
                message: ffmpeg.error,
              });
            }
          }
        })
        .catch(() => {
          // Ignore transient poll errors
        });
    }, 800);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [isOpen, hasActiveJob, fetchEngines, onEnginesChanged, onNotify, t]);

  const handleInstall = async (engineId) => {
    setStartingInstallId(engineId);
    setConfirmUninstallId(null);
    try {
      const res = await api.installEngine(engineId);
      prevBusyRef.current = true;
      if (res?.engine) {
        setEngines((prev) =>
          prev.length > 0
            ? prev.map((item) => (item.id === engineId ? res.engine : item))
            : [res.engine],
        );
      } else {
        const list = await fetchEngines();
        setEngines(list);
      }
    } catch (err) {
      onNotify?.({
        type: 'error',
        message: err?.message || t('engines.installError'),
      });
    } finally {
      setStartingInstallId(null);
    }
  };

  const handleUninstall = async (engineId) => {
    setUninstallingId(engineId);
    try {
      const res = await api.uninstallEngine(engineId);
      setConfirmUninstallId(null);
      const nextList = engines.map((item) =>
        item.id === engineId && res?.engine ? res.engine : item,
      );
      setEngines(nextList);
      onEnginesChanged?.(nextList);
      onNotify?.({
        type: 'success',
        message: t('engines.uninstalledToast'),
      });
    } catch (err) {
      onNotify?.({
        type: 'error',
        message: err?.message || t('engines.uninstallError'),
      });
    } finally {
      setUninstallingId(null);
    }
  };

  if (!isOpen) return null;

  const ffmpeg = engines.find((e) => e.id === 'ffmpeg') || {
    id: 'ffmpeg',
    name: 'FFmpeg',
    installed: false,
    source: 'none',
    version: null,
    sizeBytes: null,
    status: 'idle',
    progress: 0,
    error: null,
    unlockedFormats: DISPLAY_FORMATS,
    canUninstall: false,
  };

  const isBusy = ffmpeg.status === 'downloading' || ffmpeg.status === 'extracting';
  const isBrowserOnly = IS_STANDALONE || Boolean(ffmpeg.browserUnsupported);
  const diskSize = formatDiskSize(ffmpeg.sizeBytes, lang);
  const visibleFormats = DISPLAY_FORMATS.filter(
    (fmt) => !ffmpeg.unlockedFormats || ffmpeg.unlockedFormats.includes(fmt),
  );

  const handleGoToDownloads = () => {
    onClose?.();
    setTimeout(() => {
      document.getElementById('downloads')?.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
      });
    }, 60);
  };

  return (
    <div
      id="engines-modal"
      role="dialog"
      aria-modal="true"
      aria-labelledby="engines-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/55 p-4 backdrop-blur-xs dark:bg-black/75"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose?.();
        }
      }}
    >
      <div className="w-full max-w-xl animate-sift-in overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900">
        {/* En-tête */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200/80 px-6 py-5 dark:border-slate-800">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2563EB]/[0.08] text-[#2563EB] ring-1 ring-[#2563EB]/20 dark:bg-blue-500/15 dark:text-blue-400 dark:ring-blue-500/30">
              <Cpu className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="engines-modal-title"
                className="text-base font-bold tracking-tight text-[#0F172A] dark:text-white"
              >
                {t('engines.modalTitle')}
              </h2>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                {t('engines.modalSubtitle')}
              </p>
            </div>
          </div>

          <button
            id="engines-modal-close"
            type="button"
            onClick={onClose}
            aria-label={t('engines.close')}
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Corps */}
        <div className="space-y-4 px-6 py-5">
          {loadError && (
            <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{loadError}</span>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2.5 py-10 text-sm text-slate-500 dark:text-slate-400">
              <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" />
              <span>{t('engines.loading')}</span>
            </div>
          ) : (
            <article
              id="engine-card-ffmpeg"
              className="rounded-2xl border border-slate-200/90 bg-slate-50/60 p-5 dark:border-slate-800 dark:bg-slate-950/50"
            >
              {/* En-tête carte FFmpeg */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white text-[#2563EB] shadow-2xs ring-1 ring-slate-200/90 dark:bg-slate-900 dark:text-blue-400 dark:ring-slate-700">
                    <Film className="h-5 w-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-sm font-bold text-[#0F172A] dark:text-white">
                      {t('engines.ffmpegTitle')}
                    </h3>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {t('engines.ffmpegSubtitle')}
                    </p>
                  </div>
                </div>

                {/* Badge statut */}
                <span
                  id="engine-ffmpeg-status-badge"
                  className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${
                    isBusy
                      ? 'border border-[#2563EB]/30 bg-[#2563EB]/10 text-[#2563EB] dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300'
                      : ffmpeg.installed
                        ? 'border border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300'
                        : isBrowserOnly
                          ? 'border border-indigo-200 bg-indigo-50 text-indigo-700 dark:border-indigo-500/30 dark:bg-indigo-500/15 dark:text-indigo-300'
                          : ffmpeg.status === 'error'
                            ? 'border border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300'
                            : 'border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400'
                  }`}
                >
                  {isBusy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : ffmpeg.installed ? (
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  ) : isBrowserOnly ? (
                    <Monitor className="h-3.5 w-3.5" />
                  ) : ffmpeg.status === 'error' ? (
                    <AlertCircle className="h-3.5 w-3.5" />
                  ) : (
                    <Lock className="h-3 w-3" />
                  )}
                  <span>
                    {isBusy
                      ? ffmpeg.status === 'extracting'
                        ? t('engines.statusExtracting')
                        : t('engines.statusDownloading')
                      : ffmpeg.installed
                        ? t('engines.statusActive')
                        : isBrowserOnly
                          ? t('engines.statusDesktopOnly')
                          : ffmpeg.status === 'error'
                            ? t('engines.statusError')
                            : t('engines.statusNotInstalled')}
                  </span>
                </span>
              </div>

              {/* Métadonnées techniques quand installé */}
              {ffmpeg.installed && (
                <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-200/70 pt-3.5 text-xs dark:border-slate-800">
                  <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                    {ffmpeg.source === 'portable' ? (
                      <Usb className="h-3.5 w-3.5 text-[#2563EB] dark:text-blue-400" />
                    ) : (
                      <Monitor className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                    )}
                    <span>
                      {t('engines.sourceLabel')}{' '}
                      <strong>
                        {ffmpeg.source === 'portable'
                          ? t('engines.sourcePortable')
                          : t('engines.sourceSystem')}
                      </strong>
                    </span>
                  </span>

                  {ffmpeg.version && (
                    <span className="inline-flex items-center rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      v{ffmpeg.version}
                    </span>
                  )}

                  {diskSize && (
                    <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-white px-2.5 py-1 font-mono text-[11px] font-medium text-slate-600 tabular-nums dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300">
                      <HardDrive className="h-3 w-3 text-slate-400" />
                      <span>{diskSize}</span>
                    </span>
                  )}
                </div>
              )}

              {/* Formats débloqués */}
              <div className="mt-4">
                <p className="mb-2 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                  {t('engines.unlockedFormatsLabel')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {visibleFormats.map((fmt) => (
                    <span
                      key={fmt}
                      className={`rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold uppercase ${
                        ffmpeg.installed
                          ? 'border border-[#2563EB]/25 bg-[#2563EB]/[0.07] text-[#2563EB] dark:border-blue-500/30 dark:bg-blue-500/15 dark:text-blue-300'
                          : 'border border-slate-200/90 bg-white text-slate-500 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-400'
                      }`}
                    >
                      {fmt}
                    </span>
                  ))}
                </div>
              </div>

              {/* Encart explicatif en mode Web autonome (GitHub Pages) */}
              {isBrowserOnly && (
                <div
                  id="engine-standalone-notice"
                  className="mt-4 rounded-xl border border-[#2563EB]/20 bg-[#2563EB]/[0.05] p-3.5 text-xs leading-relaxed text-slate-700 dark:border-blue-500/30 dark:bg-blue-500/10 dark:text-slate-200"
                >
                  {t('engines.standaloneNote')}
                </div>
              )}

              {/* Barre de progression temps réel */}
              {isBusy && (
                <div id="engine-ffmpeg-progress" className="mt-4 space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-medium">
                    <span className="text-slate-600 dark:text-slate-300">
                      {ffmpeg.status === 'extracting'
                        ? t('engines.extractingHint')
                        : t('engines.downloadingHint')}
                    </span>
                    <span className="font-mono font-semibold text-[#2563EB] tabular-nums dark:text-blue-400">
                      {ffmpeg.progress}%
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-[#2563EB] transition-all duration-300"
                      style={{ width: `${Math.max(4, Math.min(100, ffmpeg.progress || 0))}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Erreur d'installation éventuelle */}
              {ffmpeg.status === 'error' && ffmpeg.error && (
                <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50/90 px-3 py-2.5 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
                  <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  <span className="leading-relaxed">{ffmpeg.error}</span>
                </div>
              )}

              {/* Actions */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/70 pt-4 dark:border-slate-800">
                {isBrowserOnly ? (
                  <button
                    id="engine-standalone-downloads-btn"
                    type="button"
                    onClick={handleGoToDownloads}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                  >
                    <Download className="h-4 w-4" />
                    <span>{t('engines.standaloneCta')}</span>
                    <ArrowDown className="h-3.5 w-3.5 opacity-80" />
                  </button>
                ) : !ffmpeg.installed ? (
                  <button
                    id="engine-install-ffmpeg-btn"
                    type="button"
                    disabled={isBusy || startingInstallId === 'ffmpeg'}
                    onClick={() => handleInstall('ffmpeg')}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2563EB] px-4 py-2.5 text-xs font-semibold text-white shadow-xs transition-all hover:bg-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40 disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {isBusy || startingInstallId === 'ffmpeg' ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>{t('engines.installingButton')}</span>
                      </>
                    ) : (
                      <>
                        <Download className="h-4 w-4" />
                        <span>{t('engines.installButton')}</span>
                      </>
                    )}
                  </button>
                ) : ffmpeg.canUninstall ? (
                  confirmUninstallId === 'ffmpeg' ? (
                    <div className="flex items-center gap-2">
                      <button
                        id="engine-confirm-uninstall-btn"
                        type="button"
                        disabled={uninstallingId === 'ffmpeg'}
                        onClick={() => handleUninstall('ffmpeg')}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors hover:bg-red-700 disabled:opacity-60"
                      >
                        {uninstallingId === 'ffmpeg' ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Trash2 className="h-3.5 w-3.5" />
                        )}
                        <span>{t('engines.confirmUninstall')}</span>
                      </button>
                      <button
                        type="button"
                        disabled={uninstallingId === 'ffmpeg'}
                        onClick={() => setConfirmUninstallId(null)}
                        className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                      >
                        {t('engines.cancel')}
                      </button>
                    </div>
                  ) : (
                    <button
                      id="engine-uninstall-ffmpeg-btn"
                      type="button"
                      onClick={() => setConfirmUninstallId('ffmpeg')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50/70 px-3.5 py-2 text-xs font-semibold text-red-700 transition-colors hover:bg-red-100 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300 dark:hover:bg-red-500/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      <span>{t('engines.uninstallButton')}</span>
                    </button>
                  )
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {t('engines.systemReadonlyNote')}
                  </p>
                )}

                {!isBrowserOnly && (
                  <span className="text-[11px] text-slate-400 dark:text-slate-500">
                    {t('engines.storageHint')}
                  </span>
                )}
              </div>
            </article>
          )}
        </div>
      </div>
    </div>
  );
}
