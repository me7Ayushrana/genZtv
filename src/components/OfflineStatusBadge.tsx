import React, { useEffect, useRef, useState } from 'react';
import { WifiOff, Wifi, Download, Check, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const OFFLINE_ITEMS = [
  'Workspaces, layouts, and themes',
  'WordDeck notes & timestamp markers',
  'Local PDFs, CSV, code, video, audio & images',
  'Focus timer, streaks, goals & stats',
  'Manual flashcards & SM-2 review',
  'Full Backup & Restore (.json)',
];

const ONLINE_ITEMS = [
  'YouTube videos & background streams',
  'Ambient YouTube audio',
  'External Website Embeds',
  'AI flashcard generation (/api/flashcards)',
  'Uncached CDN fonts / LaTeX math script',
];

export const OfflineStatusBadge: React.FC = () => {
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [installEvent, setInstallEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return window.matchMedia?.('(display-mode: standalone)')?.matches ?? false;
  });
  const [infoOpen, setInfoOpen] = useState(false);

  const btnRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    const onBeforeInstall = (e: Event) => {
      e.preventDefault();
      setInstallEvent(e as BeforeInstallPromptEvent);
    };
    const onAppInstalled = () => {
      setIsInstalled(true);
      setInstallEvent(null);
    };

    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onAppInstalled);

    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, []);

  useEffect(() => {
    if (!infoOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (panelRef.current?.contains(target) || btnRef.current?.contains(target)) return;
      setInfoOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setInfoOpen(false);
    };
    document.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [infoOpen]);

  const handleInstall = async () => {
    if (!installEvent) return;
    try {
      await installEvent.prompt();
      const choice = await installEvent.userChoice;
      if (choice.outcome === 'accepted') {
        setIsInstalled(true);
      }
    } catch {
      // ignore cancelled prompt
    } finally {
      setInstallEvent(null);
    }
  };

  return (
    <div className="relative flex items-center gap-1.5 flex-shrink-0">
      {!isInstalled && installEvent && (
        <button
          type="button"
          onClick={handleInstall}
          className="h-7 px-2.5 rounded-md bg-aether-text/[0.08] hover:bg-aether-text/[0.14] border border-aether-border/50 text-[11px] font-medium text-aether-text flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
          title="Install genZtv as an app for offline use"
        >
          <Download className="w-3 h-3" aria-hidden="true" />
          <span className="hidden lg:inline">Install</span>
        </button>
      )}

      <button
        ref={btnRef}
        type="button"
        aria-expanded={infoOpen}
        aria-label={isOnline ? 'Connection and offline availability' : 'Offline mode details'}
        onClick={() => setInfoOpen((prev) => !prev)}
        className={`h-7 px-2 rounded-md border text-[11px] font-medium flex items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
          isOnline
            ? 'border-transparent text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]'
            : 'border-amber-500/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/25'
        }`}
        title={isOnline ? 'Online — see what works offline' : 'Offline — local notes & files stay available'}
      >
        {isOnline ? (
          <Wifi className="w-3.5 h-3.5" aria-hidden="true" />
        ) : (
          <>
            <WifiOff className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Offline</span>
          </>
        )}
      </button>

      {infoOpen && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label="Offline and online features"
          className="absolute right-0 top-9 z-[110] w-72 max-w-[90vw] glass-panel bg-aether-surface/95 border border-aether-border/60 rounded-xl p-4 shadow-2xl text-xs space-y-3"
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b border-aether-border/35">
            <div className="flex items-center gap-1.5 font-semibold text-aether-text">
              {isOnline ? (
                <Wifi className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
              ) : (
                <WifiOff className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              )}
              <span>{isOnline ? 'Online' : 'You are offline'}</span>
            </div>
            <button
              type="button"
              onClick={() => setInfoOpen(false)}
              aria-label="Close offline status panel"
              className="p-0.5 rounded text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08]"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-1.5">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
              Works Offline
            </div>
            <ul className="space-y-1 text-[11px] text-aether-text/90">
              {OFFLINE_ITEMS.map((item) => (
                <li key={item} className="flex items-start gap-1.5">
                  <Check className="w-3 h-3 text-emerald-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-1.5 pt-2 border-t border-aether-border/30">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-amber-300">
              Needs Internet
            </div>
            <ul className="space-y-1 text-[11px] text-aether-muted">
              {ONLINE_ITEMS.map((item) => (
                <li key={item} className="flex items-start gap-1.5">
                  <WifiOff className="w-3 h-3 text-amber-400/80 flex-shrink-0 mt-0.5" aria-hidden="true" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
};
