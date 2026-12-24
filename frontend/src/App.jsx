import { useCallback, useEffect, useRef, useState } from 'react';
import { IS_STANDALONE, api } from './api/client.js';
import AutomationSection from './components/AutomationSection.jsx';
import CommandPalette from './components/CommandPalette.jsx';
import CommunitySection from './components/CommunitySection.jsx';
import ContactsSection from './components/ContactsSection.jsx';
import ConverterSection from './components/ConverterSection.jsx';
import DesktopShell from './components/DesktopShell.jsx';
import DownloadsSection from './components/DownloadsSection.jsx';
import EnginesModal from './components/EnginesModal.jsx';
import Footer from './components/Footer.jsx';
import HeroSection from './components/HeroSection.jsx';
import HistorySection from './components/HistorySection.jsx';
import Navbar from './components/Navbar.jsx';
import PortableShell, { PortableShutdownScreen } from './components/PortableShell.jsx';
import SettingsView from './components/SettingsView.jsx';
import Toast from './components/Toast.jsx';
import { useLanguage } from './context/LanguageContext.jsx';
import { usePreferences } from './context/PreferencesContext.jsx';
import { hasTauriRuntime, isTauriDesktop, notifyNative } from './utils/desktopBridge.js';
import { checkForAppUpdate } from './utils/updateChecker.js';

function detectInitialRuntimeMode() {
  if (isTauriDesktop()) return 'desktop';
  if (IS_STANDALONE) return 'web-standalone';
  return 'standard';
}

const VIEW_SHORTCUT_MAP = {
  1: 'converter',
  2: 'automation',
  3: 'history',
  4: 'settings',
};

export default function App() {
  const { t } = useLanguage();
  const { preferences, applyModeDefaults } = usePreferences();
  const [runtimeMode, setRuntimeMode] = useState(detectInitialRuntimeMode);
  const [systemInfo, setSystemInfo] = useState(null);
  const [activeView, setActiveView] = useState('converter');
  const [settingsTab, setSettingsTab] = useState('appearance');
  const [apiOnline, setApiOnline] = useState(true);
  const [portableStopped, setPortableStopped] = useState(false);
  const [portableShuttingDown, setPortableShuttingDown] = useState(false);
  const [portableEjectConfirmOpen, setPortableEjectConfirmOpen] = useState(false);

  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [formatsRefreshKey, setFormatsRefreshKey] = useState(0);
  const [perfRefreshKey, setPerfRefreshKey] = useState(0);
  const [activeWatchCount, setActiveWatchCount] = useState(0);
  const [totalSavedBytes, setTotalSavedBytes] = useState(0);
  const [isConverting, setIsConverting] = useState(false);
  const [workflows, setWorkflows] = useState([]);
  const [pendingWorkflowRunId, setPendingWorkflowRunId] = useState(null);
  const [updateState, setUpdateState] = useState({ checking: false, result: null });

  const [enginesModalOpen, setEnginesModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [ffmpegInstalled, setFfmpegInstalled] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);
  const lastWatchLogIdRef = useRef(null);
  const autoUpdateCheckedRef = useRef(false);

  const isPortableShell = runtimeMode === 'portable';
  const isDesktopShell = runtimeMode === 'desktop' || runtimeMode === 'portable';

  const notify = useCallback((nextToast) => {
    setToast(nextToast);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 4200);
  }, []);

  const openSettingsTab = useCallback((tabId = 'appearance') => {
    setSettingsTab(tabId);
    setActiveView('settings');
  }, []);

  const openUsbSettings = useCallback(() => {
    setSettingsTab('usb');
    setActiveView('settings');
  }, []);

  const refreshSystemInfo = useCallback(async () => {
    try {
      const info = await api.getSystemInfo();
      if (!info) return null;
      setSystemInfo(info);
      if (typeof info.ffmpegInstalled === 'boolean') {
        setFfmpegInstalled(info.ffmpegInstalled);
      }
      if (isTauriDesktop()) {
        setRuntimeMode('desktop');
      } else if (
        info.mode === 'desktop' ||
        info.mode === 'portable' ||
        info.mode === 'web-standalone'
      ) {
        setRuntimeMode(info.mode);
      }
      return info;
    } catch {
      return null;
    }
  }, []);

  const handleCheckUpdates = useCallback(
    async ({ silent = false } = {}) => {
      setUpdateState((prev) => ({ ...prev, checking: true }));
      const currentVersion = systemInfo?.version || '3.0.0';
      const result = await checkForAppUpdate(currentVersion);
      if (silent && result.status === 'offline') {
        setUpdateState((prev) => ({ checking: false, result: prev.result }));
        return result;
      }
      setUpdateState({ checking: false, result });

      if (result.status === 'update_available') {
        notify({
          type: 'info',
          message: t('settings.updatesAvailableTitle', { version: result.latestVersion }),
        });
      } else if (!silent) {
        if (result.status === 'up_to_date') {
          notify({ type: 'success', message: t('settings.updatesUpToDate') });
        } else {
          notify({ type: 'info', message: t('settings.updatesOffline') });
        }
      }
      return result;
    },
    [systemInfo?.version, notify, t],
  );

  const checkHealth = useCallback(async () => {
    try {
      const data = await api.getHealth();
      setApiOnline(data?.status === 'ok');
    } catch {
      setApiOnline(false);
    }
  }, []);

  const handleConversionSuccess = useCallback(() => {
    setHistoryRefreshKey((prev) => prev + 1);
  }, []);

  const handlePortableShutdown = useCallback(() => {
    setPortableEjectConfirmOpen(false);
    setPortableShuttingDown(false);
    setActiveWatchCount(0);
    setApiOnline(false);
    setPortableStopped(true);
  }, []);

  const executePortableShutdown = useCallback(async () => {
    if (portableShuttingDown) return;
    setPortableShuttingDown(true);
    try {
      await api.shutdownPortableServer();
      handlePortableShutdown();
    } catch (err) {
      setPortableShuttingDown(false);
      notify({
        type: 'error',
        message: err?.message || t('portable.shutdownError'),
      });
    }
  }, [portableShuttingDown, handlePortableShutdown, notify, t]);

  const handleRequestPortableEject = useCallback(() => {
    if (portableShuttingDown) return;
    if (isConverting || activeWatchCount > 0) {
      setPortableEjectConfirmOpen(true);
      return;
    }
    executePortableShutdown();
  }, [portableShuttingDown, isConverting, activeWatchCount, executePortableShutdown]);

  const handleEnginesChanged = useCallback(
    (enginesList) => {
      if (Array.isArray(enginesList)) {
        const ffmpeg = enginesList.find((e) => e.id === 'ffmpeg');
        setFfmpegInstalled(Boolean(ffmpeg?.installed));
      }
      setFormatsRefreshKey((prev) => prev + 1);
      if (isPortableShell) {
        refreshSystemInfo();
      }
    },
    [isPortableShell, refreshSystemInfo],
  );

  const handleRunWorkflowFromPalette = useCallback(
    (workflowId) => {
      if (isDesktopShell) {
        setActiveView('automation');
      } else {
        document.getElementById('automation')?.scrollIntoView({ behavior: 'smooth' });
      }
      setPendingWorkflowRunId(workflowId);
    },
    [isDesktopShell],
  );

  // Signature visuelle Portable USB : accent par défaut Ambre au premier lancement
  useEffect(() => {
    if (runtimeMode === 'portable') {
      applyModeDefaults('portable');
    }
  }, [runtimeMode, applyModeDefaults]);

  // Verrouille le scroll global du body uniquement en coquille Desktop / Portable
  useEffect(() => {
    if (!isDesktopShell) return undefined;
    const prevBodyOverflow = document.body.style.overflow;
    const prevHtmlOverflow = document.documentElement.style.overflow;
    document.body.style.overflow = 'hidden';
    document.documentElement.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevBodyOverflow;
      document.documentElement.style.overflow = prevHtmlOverflow;
    };
  }, [isDesktopShell]);

  // Raccourcis clavier globaux Desktop / Portable : Ctrl+K (palette) & Ctrl+1..4 (vues)
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (!(event.ctrlKey || event.metaKey)) return;
      const lower = event.key.toLowerCase();
      if (lower === 'k') {
        event.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }
      if (isDesktopShell && !event.altKey && !event.shiftKey && VIEW_SHORTCUT_MAP[event.key]) {
        event.preventDefault();
        setCommandPaletteOpen(false);
        const nextView = VIEW_SHORTCUT_MAP[event.key];
        if (nextView === 'settings' && isPortableShell) {
          setSettingsTab('usb');
        }
        setActiveView(nextView);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isDesktopShell, isPortableShell]);

  // Vérification automatique discrète des mises à jour au lancement (Desktop uniquement)
  useEffect(() => {
    if (
      runtimeMode !== 'desktop' ||
      !preferences.autoCheckUpdates ||
      autoUpdateCheckedRef.current
    ) {
      return undefined;
    }
    const timer = setTimeout(() => {
      autoUpdateCheckedRef.current = true;
      handleCheckUpdates({ silent: true });
    }, 3200);
    return () => clearTimeout(timer);
  }, [runtimeMode, preferences.autoCheckUpdates, handleCheckUpdates]);

  // Notifications Windows natives pour les Dossiers surveillés actifs (anti-spam regroupé)
  useEffect(() => {
    if (
      runtimeMode !== 'desktop' ||
      !hasTauriRuntime() ||
      activeWatchCount <= 0 ||
      !preferences.nativeNotifications
    ) {
      return undefined;
    }

    let cancelled = false;
    const pollWatchLogs = async () => {
      try {
        const logs = await api.getWatchFolderLogs();
        if (cancelled || !Array.isArray(logs) || logs.length === 0) return;

        const maxId = logs.reduce((acc, row) => Math.max(acc, Number(row.id || 0)), 0);
        if (lastWatchLogIdRef.current === null) {
          lastWatchLogIdRef.current = maxId;
          return;
        }

        const freshSuccess = logs.filter(
          (row) => Number(row.id || 0) > lastWatchLogIdRef.current && row.status === 'success',
        );
        if (maxId > lastWatchLogIdRef.current) {
          lastWatchLogIdRef.current = maxId;
        }

        if (freshSuccess.length === 0) return;

        setHistoryRefreshKey((prev) => prev + 1);
        const latest = freshSuccess[0];
        const title = latest.folder_name ? `Sift · ${latest.folder_name}` : 'Sift';
        const body =
          freshSuccess.length === 1
            ? t('converter.nativeWatchNotifyOne', {
                source: latest.source_file,
                output: latest.output_file || latest.source_file,
              })
            : t('converter.nativeWatchNotifyMany', {
                count: freshSuccess.length,
                latest: latest.output_file || latest.source_file,
              });

        await notifyNative({
          title,
          body,
          onlyWhenBackground: !preferences.notifyAlways,
        });
      } catch {
        // Ignore transient polling errors
      }
    };

    pollWatchLogs();
    const interval = setInterval(pollWatchLogs, 6000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [
    runtimeMode,
    activeWatchCount,
    preferences.nativeNotifications,
    preferences.notifyAlways,
    t,
  ]);

  // Synchronise le mini-widget "Espace économisé" dans le pied de sidebar
  useEffect(() => {
    let cancelled = false;
    api
      .getHistoryStats()
      .then((stats) => {
        if (!cancelled && stats && typeof stats === 'object') {
          setTotalSavedBytes(Math.max(0, Number(stats.totalSavedBytes || 0)));
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [historyRefreshKey]);

  useEffect(() => {
    let cancelled = false;

    api
      .getHealth()
      .then((data) => {
        if (!cancelled) setApiOnline(data?.status === 'ok');
      })
      .catch(() => {
        if (!cancelled) setApiOnline(false);
      });

    api
      .getSystemInfo()
      .then((info) => {
        if (cancelled || !info) return;
        setSystemInfo(info);
        if (typeof info.ffmpegInstalled === 'boolean') {
          setFfmpegInstalled(info.ffmpegInstalled);
        }
        if (isTauriDesktop()) {
          setRuntimeMode('desktop');
        } else if (
          info.mode === 'desktop' ||
          info.mode === 'portable' ||
          info.mode === 'web-standalone'
        ) {
          setRuntimeMode(info.mode);
          if (info.mode === 'portable') {
            setSettingsTab('usb');
          }
        }
      })
      .catch(() => {});

    api
      .getEngines()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) {
          const ffmpeg = list.find((e) => e.id === 'ffmpeg');
          setFfmpegInstalled(Boolean(ffmpeg?.installed));
        }
      })
      .catch(() => {});

    api
      .getWatchFolders()
      .then((folders) => {
        if (!cancelled && Array.isArray(folders)) {
          setActiveWatchCount(folders.filter((f) => Boolean(f.enabled)).length);
        }
      })
      .catch(() => {});

    api
      .getWorkflows()
      .then((wfs) => {
        if (!cancelled && Array.isArray(wfs)) {
          setWorkflows(wfs);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  if (portableStopped) {
    return <PortableShutdownScreen />;
  }

  const workspaceViews = (
    <>
      {activeView === 'converter' && (
        <ConverterSection
          shellMode="desktop"
          apiOnline={apiOnline}
          formatsRefreshKey={formatsRefreshKey}
          onOpenEngines={() => setEnginesModalOpen(true)}
          onRetryHealth={checkHealth}
          onNotify={notify}
          onConversionSuccess={handleConversionSuccess}
          onConvertingChange={setIsConverting}
          onCliFilesFocus={() => setActiveView('converter')}
        />
      )}

      {activeView === 'automation' && (
        <AutomationSection
          shellMode="desktop"
          formatsRefreshKey={formatsRefreshKey}
          perfRefreshKey={perfRefreshKey}
          pendingWorkflowRunId={pendingWorkflowRunId}
          onPendingWorkflowRunHandled={() => setPendingWorkflowRunId(null)}
          onNotify={notify}
          onConversionSuccess={handleConversionSuccess}
          onWatchCountChange={setActiveWatchCount}
          onWorkflowsChange={setWorkflows}
        />
      )}

      {activeView === 'history' && (
        <HistorySection
          shellMode="desktop"
          refreshKey={historyRefreshKey}
          onNotify={notify}
        />
      )}

      {activeView === 'settings' && (
        <SettingsView
          runtimeMode={runtimeMode}
          systemInfo={systemInfo}
          ffmpegInstalled={ffmpegInstalled}
          activeTab={settingsTab}
          onTabChange={setSettingsTab}
          updateState={updateState}
          onCheckUpdates={() => handleCheckUpdates({ silent: false })}
          onOpenEngines={() => setEnginesModalOpen(true)}
          onHistoryCleared={() => setHistoryRefreshKey((prev) => prev + 1)}
          onPerfChanged={() => setPerfRefreshKey((prev) => prev + 1)}
          onRefreshSystemInfo={refreshSystemInfo}
          onRequestPortableEject={handleRequestPortableEject}
          shuttingDownPortable={portableShuttingDown}
          onNotify={notify}
        />
      )}
    </>
  );

  return (
    <>
      {isPortableShell ? (
        <PortableShell
          activeView={activeView}
          onSelectView={setActiveView}
          onOpenUsbSettings={openUsbSettings}
          systemInfo={systemInfo}
          apiOnline={apiOnline}
          activeWatchCount={activeWatchCount}
          converting={isConverting}
          shuttingDown={portableShuttingDown}
          ejectConfirmOpen={portableEjectConfirmOpen}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onRequestEject={handleRequestPortableEject}
          onConfirmEject={executePortableShutdown}
          onCancelEject={() => setPortableEjectConfirmOpen(false)}
        >
          {workspaceViews}
        </PortableShell>
      ) : isDesktopShell ? (
        <DesktopShell
          runtimeMode={runtimeMode}
          activeView={activeView}
          onSelectView={setActiveView}
          apiOnline={apiOnline}
          activeWatchCount={activeWatchCount}
          totalSavedBytes={totalSavedBytes}
          converting={isConverting}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onPortableShutdown={handlePortableShutdown}
          onNotify={notify}
        >
          {workspaceViews}
        </DesktopShell>
      ) : (
        <div className="min-h-screen bg-[var(--bg-app)] text-[var(--text-primary)]">
          <Navbar
            ffmpegInstalled={ffmpegInstalled}
            onOpenEngines={() => setEnginesModalOpen(true)}
          />
          <main>
            <HeroSection />
            <ConverterSection
              shellMode="web"
              apiOnline={apiOnline}
              formatsRefreshKey={formatsRefreshKey}
              onOpenEngines={() => setEnginesModalOpen(true)}
              onRetryHealth={checkHealth}
              onNotify={notify}
              onConversionSuccess={handleConversionSuccess}
            />
            <AutomationSection
              shellMode="web"
              formatsRefreshKey={formatsRefreshKey}
              perfRefreshKey={perfRefreshKey}
              pendingWorkflowRunId={pendingWorkflowRunId}
              onPendingWorkflowRunHandled={() => setPendingWorkflowRunId(null)}
              onNotify={notify}
              onConversionSuccess={handleConversionSuccess}
              onWatchCountChange={setActiveWatchCount}
              onWorkflowsChange={setWorkflows}
            />
            <HistorySection
              shellMode="web"
              refreshKey={historyRefreshKey}
              onNotify={notify}
            />
            <DownloadsSection onNotify={notify} />
            {IS_STANDALONE ? <CommunitySection /> : <ContactsSection onNotify={notify} />}
          </main>
          <Footer />
        </div>
      )}

      <CommandPalette
        isOpen={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        isDesktopShell={isDesktopShell}
        runtimeMode={runtimeMode}
        onSelectView={setActiveView}
        onOpenSettingsTab={openSettingsTab}
        onCheckUpdates={() => handleCheckUpdates({ silent: false })}
        onOpenEngines={() => setEnginesModalOpen(true)}
        onPortableEject={handleRequestPortableEject}
        workflows={workflows}
        onRunWorkflow={handleRunWorkflowFromPalette}
        onPerfChanged={() => setPerfRefreshKey((prev) => prev + 1)}
        onNotify={notify}
      />

      <EnginesModal
        isOpen={enginesModalOpen}
        onClose={() => setEnginesModalOpen(false)}
        onEnginesChanged={handleEnginesChanged}
        onNotify={notify}
      />

      <Toast toast={toast} onClose={() => setToast(null)} />
    </>
  );
}
