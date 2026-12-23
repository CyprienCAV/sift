import { CheckCircle2, ShieldCheck, Usb } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api/client.js';
import AutomationSection from './components/AutomationSection.jsx';
import ContactsSection from './components/ContactsSection.jsx';
import ConverterSection from './components/ConverterSection.jsx';
import DownloadsSection from './components/DownloadsSection.jsx';
import EnginesModal from './components/EnginesModal.jsx';
import Footer from './components/Footer.jsx';
import HeroSection from './components/HeroSection.jsx';
import HistorySection from './components/HistorySection.jsx';
import Navbar from './components/Navbar.jsx';
import Toast from './components/Toast.jsx';
import { useLanguage } from './context/LanguageContext.jsx';

export default function App() {
  const { t } = useLanguage();
  const [apiOnline, setApiOnline] = useState(true);
  const [portableStopped, setPortableStopped] = useState(false);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
  const [formatsRefreshKey, setFormatsRefreshKey] = useState(0);
  const [enginesModalOpen, setEnginesModalOpen] = useState(false);
  const [ffmpegInstalled, setFfmpegInstalled] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const notify = useCallback((nextToast) => {
    setToast(nextToast);
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      setToast(null);
    }, 4500);
  }, []);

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
    setApiOnline(false);
    setPortableStopped(true);
  }, []);

  const handleEnginesChanged = useCallback((enginesList) => {
    if (Array.isArray(enginesList)) {
      const ffmpeg = enginesList.find((e) => e.id === 'ffmpeg');
      setFfmpegInstalled(Boolean(ffmpeg?.installed));
    }
    setFormatsRefreshKey((prev) => prev + 1);
  }, []);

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
      .getEngines()
      .then((list) => {
        if (!cancelled && Array.isArray(list)) {
          const ffmpeg = list.find((e) => e.id === 'ffmpeg');
          setFfmpegInstalled(Boolean(ffmpeg?.installed));
        }
      })
      .catch(() => {
        // Ignore if backend is offline
      });

    return () => {
      cancelled = true;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  if (portableStopped) {
    return (
      <div
        id="portable-safe-eject-screen"
        className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-4 py-12 text-[#0F172A] dark:bg-[#0B1120] dark:text-slate-100"
      >
        <div className="w-full max-w-lg animate-sift-in rounded-3xl border border-slate-200/90 bg-white p-8 text-center shadow-[0_16px_48px_rgba(15,23,42,0.08)] dark:border-slate-800 dark:bg-slate-900 dark:shadow-[0_20px_56px_rgba(0,0,0,0.5)]">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-white p-1.5 shadow-sm ring-1 ring-slate-200/90 dark:ring-white/15">
            <img
              src={`${import.meta.env.BASE_URL}logo.png`}
              alt="Sift"
              className="h-full w-full rounded-xl object-contain"
            />
          </div>

          <div className="mx-auto mb-4 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
            <ShieldCheck className="h-3.5 w-3.5" />
            <Usb className="h-3.5 w-3.5" />
            <span>{t('portable.badge')}</span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] dark:text-white">
            {t('portable.stoppedTitle')}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
            {t('portable.stoppedSubtitle')}
          </p>

          <ul className="mt-6 space-y-2.5 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-4 text-left text-xs font-medium text-slate-700 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-300">
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{t('portable.stoppedDbSaved')}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{t('portable.stoppedTempPurged')}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span>{t('portable.stoppedSafeEject')}</span>
            </li>
          </ul>

          <p className="mt-6 text-xs text-slate-400 dark:text-slate-500">
            {t('portable.stoppedCloseTab')}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-[#0F172A] dark:bg-[#0B1120] dark:text-slate-100">
      <Navbar
        apiOnline={apiOnline}
        ffmpegInstalled={ffmpegInstalled}
        onOpenEngines={() => setEnginesModalOpen(true)}
        onPortableShutdown={handlePortableShutdown}
        onNotify={notify}
      />
      <main>
        <HeroSection />
        <ConverterSection
          apiOnline={apiOnline}
          formatsRefreshKey={formatsRefreshKey}
          onOpenEngines={() => setEnginesModalOpen(true)}
          onRetryHealth={checkHealth}
          onNotify={notify}
          onConversionSuccess={handleConversionSuccess}
        />
        <AutomationSection
          formatsRefreshKey={formatsRefreshKey}
          onNotify={notify}
          onConversionSuccess={handleConversionSuccess}
        />
        <HistorySection refreshKey={historyRefreshKey} onNotify={notify} />
        <DownloadsSection />
        <ContactsSection onNotify={notify} />
      </main>
      <Footer />
      <EnginesModal
        isOpen={enginesModalOpen}
        onClose={() => setEnginesModalOpen(false)}
        onEnginesChanged={handleEnginesChanged}
        onNotify={notify}
      />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
