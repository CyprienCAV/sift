import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api/client.js';
import ContactsSection from './components/ContactsSection.jsx';
import ConverterSection from './components/ConverterSection.jsx';
import DownloadsSection from './components/DownloadsSection.jsx';
import Footer from './components/Footer.jsx';
import HeroSection from './components/HeroSection.jsx';
import HistorySection from './components/HistorySection.jsx';
import Navbar from './components/Navbar.jsx';
import Toast from './components/Toast.jsx';

export default function App() {
  const [apiOnline, setApiOnline] = useState(true);
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0);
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

    return () => {
      cancelled = true;
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  return (
    <div className="min-h-screen bg-white text-[#0F172A] dark:bg-[#0B1120] dark:text-slate-100">
      <Navbar apiOnline={apiOnline} />
      <main>
        <HeroSection />
        <ConverterSection
          apiOnline={apiOnline}
          onRetryHealth={checkHealth}
          onNotify={notify}
          onConversionSuccess={handleConversionSuccess}
        />
        <HistorySection refreshKey={historyRefreshKey} onNotify={notify} />
        <DownloadsSection />
        <ContactsSection onNotify={notify} />
      </main>
      <Footer />
      <Toast toast={toast} onClose={() => setToast(null)} />
    </div>
  );
}
