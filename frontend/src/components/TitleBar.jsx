import { getCurrentWindow } from '@tauri-apps/api/window';
import { Copy, Minus, PanelBottomClose, Search, Square, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLanguage } from '../context/LanguageContext.jsx';
import { usePreferences } from '../context/PreferencesContext.jsx';
import { hasTauriRuntime, hideToTray, quitApp } from '../utils/desktopBridge.js';
import SiftLogo from './SiftLogo.jsx';

/**
 * Barre de titre Windows sur mesure (Tauri v2 frameless, hauteur 38px).
 * Reflet supérieur anodisé, monogramme animé, déclencheur unique Ctrl K et contrôles fenêtre.
 */
export default function TitleBar({
  activeViewLabel,
  converting = false,
  onOpenCommandPalette,
  onNotify,
}) {
  const { t } = useLanguage();
  const { preferences } = usePreferences();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    if (!hasTauriRuntime()) return undefined;

    let unlisten = null;
    let active = true;
    const win = getCurrentWindow();

    win
      .isMaximized()
      .then((value) => {
        if (active) setMaximized(Boolean(value));
      })
      .catch(() => {});

    win
      .onResized(() => {
        win
          .isMaximized()
          .then((value) => {
            if (active) setMaximized(Boolean(value));
          })
          .catch(() => {});
      })
      .then((fn) => {
        if (active) {
          unlisten = fn;
        } else {
          fn();
        }
      })
      .catch(() => {});

    return () => {
      active = false;
      if (typeof unlisten === 'function') {
        unlisten();
      }
    };
  }, []);

  const handleMinimize = async () => {
    if (!hasTauriRuntime()) return;
    try {
      await getCurrentWindow().minimize();
    } catch {
      // Ignore outside Tauri runtime
    }
  };

  const handleToggleMaximize = async () => {
    if (!hasTauriRuntime()) return;
    try {
      const win = getCurrentWindow();
      await win.toggleMaximize();
      const next = await win.isMaximized();
      setMaximized(Boolean(next));
    } catch {
      // Ignore outside Tauri runtime
    }
  };

  const handleHideToTray = async () => {
    if (!hasTauriRuntime()) {
      onNotify?.({ type: 'info', message: t('titlebar.traySimulated') });
      return;
    }
    try {
      await hideToTray();
    } catch (err) {
      onNotify?.({ type: 'error', message: err.message });
    }
  };

  const handleClose = async () => {
    if (preferences.closeBehavior === 'quit') {
      if (!hasTauriRuntime()) {
        onNotify?.({ type: 'info', message: t('titlebar.quitSimulated') });
        return;
      }
      try {
        await quitApp();
      } catch {
        try {
          await getCurrentWindow().close();
        } catch {
          // Ignore
        }
      }
      return;
    }

    await handleHideToTray();
  };

  return (
    <header
      id="sift-titlebar"
      data-tauri-drag-region
      onDoubleClick={(event) => {
        if (event.target.closest('button')) return;
        handleToggleMaximize();
      }}
      className="sift-inset-highlight relative z-20 flex h-[38px] shrink-0 select-none items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-panel)] pl-3 pr-1"
    >
      {/* Gauche : monogramme transparent + Sift + badge + vue active */}
      <div
        data-tauri-drag-region
        className="flex min-w-0 items-center gap-2 text-xs text-[var(--text-primary)]"
      >
        <SiftLogo size={18} interactive converting={converting} />
        <span data-tauri-drag-region className="text-[13px] font-semibold tracking-tight">
          Sift
        </span>
        <span
          data-tauri-drag-region
          className="hidden rounded-md px-1.5 py-0.5 font-mono text-[10px] font-semibold sm:inline-flex"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
        >
          {t('desktop.badge')}
        </span>
        {activeViewLabel ? (
          <span
            data-tauri-drag-region
            className="hidden items-center gap-1.5 text-[var(--text-muted)] md:inline-flex"
          >
            <span className="opacity-45">/</span>
            <span className="truncate font-medium text-[var(--text-secondary)]">
              {activeViewLabel}
            </span>
          </span>
        ) : null}
      </div>

      {/* Centre : déclencheur unique de la palette de commandes Ctrl+K */}
      <div data-tauri-drag-region className="mx-3 flex flex-1 justify-center">
        <button
          id="titlebar-command-trigger"
          type="button"
          onClick={onOpenCommandPalette}
          className="sift-inset-highlight group flex h-[26px] w-full max-w-[280px] items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-app)] px-2.5 text-[11px] text-[var(--text-secondary)] transition-all hover:border-[var(--border-hover)] hover:text-[var(--text-primary)]"
        >
          <span className="flex min-w-0 items-center gap-1.5 truncate">
            <Search className="h-3 w-3 shrink-0 opacity-75 transition-colors group-hover:opacity-100" />
            <span className="truncate">{t('titlebar.searchPlaceholder')}</span>
          </span>
          <kbd className="shrink-0 rounded border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-1.5 py-0.2 font-mono text-[10px] font-medium text-[var(--text-secondary)]">
            Ctrl K
          </kbd>
        </button>
      </div>

      {/* Droite : contrôles de fenêtre sobres */}
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={handleHideToTray}
          title={t('titlebar.hideToTray')}
          aria-label={t('titlebar.hideToTray')}
          className="inline-flex h-7 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/[0.08]"
        >
          <PanelBottomClose className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleMinimize}
          title={t('titlebar.minimize')}
          aria-label={t('titlebar.minimize')}
          className="inline-flex h-7 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/[0.08]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={handleToggleMaximize}
          title={maximized ? t('titlebar.restore') : t('titlebar.maximize')}
          aria-label={maximized ? t('titlebar.restore') : t('titlebar.maximize')}
          className="inline-flex h-7 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-black/5 hover:text-[var(--text-primary)] dark:hover:bg-white/[0.08]"
        >
          {maximized ? <Copy className="h-3 w-3" /> : <Square className="h-3 w-3" />}
        </button>
        <button
          type="button"
          onClick={handleClose}
          title={
            preferences.closeBehavior === 'quit'
              ? t('titlebar.closeQuit')
              : t('titlebar.closeTray')
          }
          aria-label={t('titlebar.close')}
          className="inline-flex h-7 w-8 items-center justify-center rounded-md text-[var(--text-secondary)] transition-colors hover:bg-red-500 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </header>
  );
}
