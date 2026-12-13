import { useEffect, useState, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { getVersion } from '@tauri-apps/api/app';
import { exit } from '@tauri-apps/plugin-process';
import { Minus, Square, Copy, X } from 'lucide-react';
import CloseAppModal from '../modals/CloseAppModal';
import AppUpdateModal from '../modals/AppUpdateModal';
import { cn } from '../../utils/helpers';

// Windows-style caption button (46x36, like native windows).
const CAPTION = 'inline-flex h-9 w-[46px] items-center justify-center text-ink-dim transition-colors hover:bg-raised hover:text-ink';

export default function TitleBar() {
  const { t } = useTranslation();
  const [isMaximized, setIsMaximized] = useState(false);
  const [appVersion, setAppVersion] = useState('');
  const [isUpdateModalOpen, setIsUpdateModalOpen] = useState(false);
  const [isCloseModalOpen, setIsCloseModalOpen] = useState(false);

  const isTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
  const appWindow = isTauri ? getCurrentWindow() : null;

  useEffect(() => {
    if (!appWindow) return;

    const updateMaximizedStatus = async () => {
      try {
        setIsMaximized(await appWindow.isMaximized());
      } catch (err) {
        console.error('Failed to get window maximize status:', err);
      }
    };

    updateMaximizedStatus();

    let isMounted = true;
    let unlistenResizeFn: (() => void) | null = null;

    appWindow.onResized(() => {
      if (isMounted) updateMaximizedStatus();
    }).then((unsub) => {
      if (isMounted) unlistenResizeFn = unsub;
      else unsub();
    }).catch(err => console.error("Error listening to resize:", err));

    return () => {
      isMounted = false;
      if (unlistenResizeFn) unlistenResizeFn();
    };
  }, [appWindow]);

  useEffect(() => {
    getVersion().then((v) => setAppVersion(v)).catch(() => setAppVersion(''));
  }, []);

  const handleMinimize = useCallback(async () => {
    try {
      if (appWindow) await appWindow.minimize();
    } catch (err) {
      console.error('Failed to minimize window:', err);
    }
  }, [appWindow]);

  const handleMaximizeToggle = useCallback(async () => {
    try {
      if (appWindow) {
        const isMax = await appWindow.isMaximized();
        if (isMax) {
          await appWindow.unmaximize();
          setIsMaximized(false);
        } else {
          await appWindow.maximize();
          setIsMaximized(true);
        }
      }
    } catch (err) {
      console.error('Failed to toggle window maximize:', err);
      try {
        if (appWindow) await appWindow.toggleMaximize();
      } catch (fallbackErr) {
        console.error('Fallback toggleMaximize failed:', fallbackErr);
      }
    }
  }, [appWindow]);

  // Intercept window close requested event safely
  useEffect(() => {
    if (!appWindow) return;
    let isMounted = true;
    let unlistenCloseFn: (() => void) | null = null;

    appWindow.onCloseRequested(async (event) => {
      const remember = localStorage.getItem('rememberCloseAction') === 'true';
      const pref = localStorage.getItem('closeActionPreference');

      if (remember && pref === 'tray') {
        event.preventDefault();
        try {
          await appWindow.hide();
        } catch {
          await appWindow.minimize();
        }
      } else if (remember && pref === 'exit') {
        event.preventDefault();
        try {
          await exit(0);
        } catch (e) {
          console.error("Failed to exit app:", e);
        }
      } else {
        event.preventDefault();
        if (isMounted) setIsCloseModalOpen(true);
      }
    }).then((unsub) => {
      if (isMounted) unlistenCloseFn = unsub;
      else unsub();
    }).catch(err => console.error("Error listening to close request:", err));

    return () => {
      isMounted = false;
      if (unlistenCloseFn) unlistenCloseFn();
    };
  }, [appWindow]);

  const handleClose = useCallback(async () => {
    const remember = localStorage.getItem('rememberCloseAction') === 'true';
    const pref = localStorage.getItem('closeActionPreference');

    if (remember && pref === 'tray') {
      try {
        if (appWindow) await appWindow.hide();
      } catch {
        if (appWindow) await appWindow.minimize();
      }
    } else if (remember && pref === 'exit') {
      try {
        await exit(0);
      } catch {
        if (appWindow) await appWindow.destroy();
      }
    } else {
      setIsCloseModalOpen(true);
    }
  }, [appWindow]);

  return (
    <header
      data-tauri-drag-region
      className="shell flex h-9 w-full shrink-0 select-none items-center justify-between border-b border-line bg-canvas font-ui text-small text-ink"
    >
      <div data-tauri-drag-region className="flex items-center gap-3 pl-3">
        <span data-tauri-drag-region className="font-semibold">ARK Server Manager</span>
        {appVersion && (
          <button
            type="button"
            onClick={() => setIsUpdateModalOpen(true)}
            className="rounded px-1.5 py-0.5 font-code tabular-nums text-ink-dim transition-colors hover:bg-raised hover:text-ink"
            title={t('titleBar.checkUpdatesTooltip', 'Click to check for application updates')}
          >
            v{appVersion}
          </button>
        )}
      </div>

      <div className="flex h-full">
        <button type="button" onClick={handleMinimize} className={CAPTION} aria-label={t('titleBar.minimize', 'Minimize')} title={t('titleBar.minimize', 'Minimize')}>
          <Minus aria-hidden className="size-4" />
        </button>
        <button
          type="button"
          onClick={handleMaximizeToggle}
          className={CAPTION}
          aria-label={isMaximized ? t('titleBar.restoreDown', 'Restore Down') : t('titleBar.maximize', 'Maximize')}
          title={isMaximized ? t('titleBar.restoreDown', 'Restore Down') : t('titleBar.maximize', 'Maximize')}
        >
          {isMaximized ? <Copy aria-hidden className="size-3.5 -scale-x-100" /> : <Square aria-hidden className="size-3.5" />}
        </button>
        <button
          type="button"
          onClick={handleClose}
          className={cn(CAPTION, 'hover:bg-[#C42B1C] hover:text-white')}
          aria-label={t('titleBar.close', 'Close')}
          title={t('titleBar.close', 'Close')}
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>

      <CloseAppModal isOpen={isCloseModalOpen} onClose={() => setIsCloseModalOpen(false)} />
      <AppUpdateModal isOpen={isUpdateModalOpen} onClose={() => setIsUpdateModalOpen(false)} />
    </header>
  );
}
