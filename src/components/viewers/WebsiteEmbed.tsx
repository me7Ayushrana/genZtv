import React, { useState, useEffect, useRef } from 'react';
import type { Tile } from '../../types';
import { useWorkspaceStore } from '../../store/useWorkspace';
import {
  Globe,
  RefreshCw,
  AlertCircle,
  ExternalLink,
  ArrowRight,
  X,
  Loader2,
  PanelRightOpen,
  ShieldAlert,
} from 'lucide-react';
import { getDomainName, normalizeWebsiteUrl, isKnownEmbedBlockedUrl } from '../../utils/urlHelper';

interface WebsiteEmbedProps {
  tile: Tile;
}

const QUICK_EMBED_SITES = [
  { label: 'Wikipedia', url: 'https://en.wikipedia.org' },
  { label: 'Excalidraw', url: 'https://excalidraw.com' },
  { label: 'Desmos', url: 'https://www.desmos.com/calculator' },
  { label: 'MDN Docs', url: 'https://developer.mozilla.org' },
];

export const WebsiteEmbed: React.FC<WebsiteEmbedProps> = ({ tile }) => {
  const { updateTile } = useWorkspaceStore();
  const [urlInput, setUrlInput] = useState(tile.contentUrl || '');
  const [isLoaded, setIsLoaded] = useState(!!tile.contentUrl);
  const [iframeKey, setIframeKey] = useState(0);
  const [isLoadingFrame, setIsLoadingFrame] = useState(
    !!tile.contentUrl && !isKnownEmbedBlockedUrl(tile.contentUrl)
  );
  const [errorMsg, setErrorMsg] = useState('');
  const [showBlockedHint, setShowBlockedHint] = useState(false);
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [forceIframe, setForceIframe] = useState(false);
  const loadTimeoutRef = useRef<number | null>(null);

  const isKnownBlocked =
    Boolean(tile.contentUrl) && isKnownEmbedBlockedUrl(tile.contentUrl) && !forceIframe;

  // Sync local state if tile contentUrl changes externally (e.g., workspace switch)
  useEffect(() => {
    setUrlInput(tile.contentUrl || '');
    setIsLoaded(!!tile.contentUrl);
    setForceIframe(false);
    setShowBlockedHint(false);
    setIsLoadingFrame(!!tile.contentUrl && !isKnownEmbedBlockedUrl(tile.contentUrl));
    setErrorMsg('');
  }, [tile.id, tile.contentUrl]);

  // Clear loading spinner if iframe never fires onLoad (e.g., blocked by X-Frame-Options)
  useEffect(() => {
    if (!isLoaded || !isLoadingFrame || isKnownBlocked) return;
    if (loadTimeoutRef.current) window.clearTimeout(loadTimeoutRef.current);
    loadTimeoutRef.current = window.setTimeout(() => {
      setIsLoadingFrame(false);
      setShowBlockedHint(true);
    }, 8000);
    return () => {
      if (loadTimeoutRef.current) window.clearTimeout(loadTimeoutRef.current);
    };
  }, [isLoaded, isLoadingFrame, isKnownBlocked, iframeKey, tile.contentUrl]);

  const applyUrl = (raw: string) => {
    const targetUrl = normalizeWebsiteUrl(raw);
    if (!targetUrl) {
      setErrorMsg('Please enter a valid http/https website URL (e.g. wikipedia.org).');
      return;
    }

    const blocked = isKnownEmbedBlockedUrl(targetUrl);
    setErrorMsg('');
    setShowBlockedHint(false);
    setForceIframe(false);
    setIsLoadingFrame(!blocked);
    setIsEditingUrl(false);
    setUrlInput(targetUrl);
    setIframeKey((prev) => prev + 1);
    updateTile(tile.id, { contentUrl: targetUrl, title: getDomainName(targetUrl) });
    setIsLoaded(true);
  };

  const handleLoadUrl = (e: React.FormEvent) => {
    e.preventDefault();
    applyUrl(urlInput);
  };

  const handleOpenPopup = (url: string) => {
    const width = Math.min(1100, Math.round(window.screen.availWidth * 0.65));
    const height = Math.min(820, Math.round(window.screen.availHeight * 0.85));
    const left = Math.max(0, window.screen.availWidth - width - 24);
    const top = Math.max(0, Math.round((window.screen.availHeight - height) / 2));
    window.open(
      url,
      `genztv-site-${tile.id}`,
      `popup=yes,width=${width},height=${height},left=${left},top=${top},noopener,noreferrer`
    );
  };

  const handleReload = () => {
    setShowBlockedHint(false);
    if (isKnownBlocked) return;
    setIsLoadingFrame(true);
    setIframeKey((prev) => prev + 1);
  };

  const handleFrameLoad = () => {
    if (loadTimeoutRef.current) window.clearTimeout(loadTimeoutRef.current);
    setIsLoadingFrame(false);
  };

  const resetViewer = () => {
    if (loadTimeoutRef.current) window.clearTimeout(loadTimeoutRef.current);
    setErrorMsg('');
    setShowBlockedHint(false);
    setIsLoadingFrame(false);
    setIsEditingUrl(false);
    setForceIframe(false);
    updateTile(tile.id, { contentUrl: '' });
    setIsLoaded(false);
  };

  if (!isLoaded) {
    return (
      <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-aether-surface/40 text-center overflow-y-auto">
        <Globe className="w-8 h-8 text-aether-primary mb-3 stroke-1" />
        
        <form onSubmit={handleLoadUrl} className="w-full max-w-xs flex flex-col gap-2">
          <input
            type="text"
            placeholder="Paste URL (e.g. wikipedia.org, excalidraw.com)..."
            value={urlInput}
            onChange={(e) => {
              setUrlInput(e.target.value);
              if (errorMsg) setErrorMsg('');
            }}
            className="w-full px-3 py-1.5 text-xs rounded bg-black/40 border border-aether-border/30 text-aether-text focus:outline-none focus:border-aether-primary placeholder-aether-muted"
          />
          {errorMsg && (
            <p className="text-[10px] text-red-400 text-left">{errorMsg}</p>
          )}
          <button
            type="submit"
            className="w-full py-1.5 text-xs font-semibold rounded bg-aether-primary text-black hover:bg-aether-primary-hover transition-colors"
          >
            Embed Website
          </button>
        </form>

        <div className="mt-3 flex flex-wrap justify-center gap-1.5 max-w-xs">
          {QUICK_EMBED_SITES.map((site) => (
            <button
              key={site.url}
              type="button"
              onClick={() => applyUrl(site.url)}
              className="px-2 py-0.5 text-[10px] rounded bg-white/5 hover:bg-white/10 border border-aether-border/20 text-aether-muted hover:text-aether-text transition-colors"
            >
              {site.label}
            </button>
          ))}
        </div>

        <div className="mt-4 max-w-[270px] flex gap-1.5 p-2.5 rounded bg-yellow-500/5 border border-yellow-500/20 text-[10px] text-yellow-500/85 text-left leading-normal">
          <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
          <span>
            YouTube, Vimeo, Loom, CodePen, and Spotify links auto-convert to official embeds. Sites like GitHub, Google, ChatGPT, and Notion block iframes via browser security headers — genZtv offers a floating popup window for those.
          </span>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full h-full flex flex-col bg-aether-surface select-none relative">
      {/* Control / Address Bar */}
      <div className="px-2 py-1.5 bg-black/30 border-b border-aether-border/10 flex items-center gap-2 text-[10px] text-aether-muted z-10">
        {isEditingUrl ? (
          <form onSubmit={handleLoadUrl} className="flex-1 flex items-center gap-1 min-w-0">
            <input
              type="text"
              value={urlInput}
              onChange={(e) => {
                setUrlInput(e.target.value);
                if (errorMsg) setErrorMsg('');
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setUrlInput(tile.contentUrl || '');
                  setErrorMsg('');
                  setIsEditingUrl(false);
                }
              }}
              placeholder="https://example.com"
              className="flex-1 min-w-0 px-2 py-0.5 text-[11px] rounded bg-black/50 border border-aether-primary/50 text-aether-text focus:outline-none focus:border-aether-primary"
              autoFocus
            />
            <button
              type="submit"
              className="p-1 rounded bg-aether-primary text-black hover:bg-aether-primary-hover transition-colors flex-shrink-0"
              title="Go"
            >
              <ArrowRight className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => {
                setUrlInput(tile.contentUrl || '');
                setErrorMsg('');
                setIsEditingUrl(false);
              }}
              className="p-1 rounded hover:bg-white/10 hover:text-aether-text transition-colors flex-shrink-0"
              title="Cancel"
            >
              <X className="w-3 h-3" />
            </button>
          </form>
        ) : (
          <button
            type="button"
            onClick={() => setIsEditingUrl(true)}
            className="flex-1 min-w-0 text-left px-2 py-0.5 rounded bg-black/25 hover:bg-black/40 border border-transparent hover:border-aether-border/20 text-aether-text/80 truncate transition-colors"
            title={`${tile.contentUrl} — click to edit URL`}
          >
            {tile.contentUrl}
          </button>
        )}

        <div className="flex items-center gap-1 flex-shrink-0">
          {!isKnownBlocked && (
            <button
              onClick={handleReload}
              className="flex items-center gap-1 hover:text-aether-primary transition-colors py-0.5 px-1.5 rounded hover:bg-white/5"
              title="Reload Embed"
            >
              <RefreshCw className={`w-3 h-3 ${isLoadingFrame ? 'animate-spin' : ''}`} />
            </button>
          )}
          <button
            type="button"
            onClick={() => handleOpenPopup(tile.contentUrl)}
            className="flex items-center gap-1 hover:text-aether-primary transition-colors py-0.5 px-1.5 rounded hover:bg-white/5"
            title="Open in floating popup window"
          >
            <PanelRightOpen className="w-3 h-3" />
          </button>
          <a
            href={tile.contentUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1 hover:text-aether-primary transition-colors py-0.5 px-1.5 rounded hover:bg-white/5"
            title="Open website in new tab"
          >
            <ExternalLink className="w-3 h-3" />
          </a>
          <button
            onClick={resetViewer}
            className="hover:text-aether-primary transition-colors py-0.5 px-1.5 rounded hover:bg-white/5"
            title="Clear URL"
          >
            Replace
          </button>
        </div>
      </div>

      {/* Validation error strip */}
      {errorMsg && (
        <div className="px-3 py-1 bg-red-500/15 border-b border-red-500/25 text-[10px] text-red-300 flex items-center justify-between gap-2">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="hover:text-white">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Optional hint if iframe timed out / may be blocked */}
      {showBlockedHint && !isKnownBlocked && (
        <div className="px-3 py-1.5 bg-yellow-500/10 border-b border-yellow-500/25 text-[10px] text-yellow-200 flex items-center justify-between gap-2">
          <span className="truncate">
            Blank or refused to connect? This site likely blocks embedding (`X-Frame-Options` / CSP).
          </span>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => handleOpenPopup(tile.contentUrl)}
              className="underline font-semibold hover:text-white flex items-center gap-0.5"
            >
              Popup
            </button>
            <a
              href={tile.contentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold hover:text-white flex items-center gap-0.5"
            >
              Tab <ExternalLink className="w-2.5 h-2.5" />
            </a>
            <button onClick={() => setShowBlockedHint(false)} className="hover:text-white">
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Known blocked site fallback card vs iframe */}
      {isKnownBlocked ? (
        <div className="flex-1 min-h-0 flex flex-col items-center justify-center p-6 text-center bg-black/25 gap-4 overflow-y-auto">
          <div className="w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
            <ShieldAlert className="w-6 h-6 text-amber-400" />
          </div>
          <div className="max-w-sm space-y-1.5">
            <h3 className="text-sm font-bold text-aether-text">
              {tile.title} blocks iframe embedding
            </h3>
            <p className="text-[11px] text-aether-muted leading-relaxed">
              This website sends browser security headers (<code className="font-mono text-aether-text/80">X-Frame-Options</code> / <code className="font-mono text-aether-text/80">CSP frame-ancestors</code>) that prevent any web app from displaying it inside an iframe.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => handleOpenPopup(tile.contentUrl)}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-aether-primary text-black hover:bg-aether-primary-hover transition-colors flex items-center gap-1.5"
            >
              <PanelRightOpen className="w-3.5 h-3.5" /> Open Floating Window
            </button>
            <a
              href={tile.contentUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-white/5 hover:bg-white/10 border border-aether-border/30 text-aether-text transition-colors flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" /> Open in New Tab
            </a>
          </div>

          <button
            type="button"
            onClick={() => {
              setForceIframe(true);
              setIsLoadingFrame(true);
              setShowBlockedHint(false);
              setIframeKey((prev) => prev + 1);
            }}
            className="text-[10px] text-aether-muted underline hover:text-aether-text transition-colors"
          >
            Try loading in iframe anyway
          </button>
        </div>
      ) : (
        <div className="flex-1 min-h-0 relative bg-white">
          {isLoadingFrame && (
            <div className="absolute inset-0 flex items-center justify-center bg-aether-surface/80 text-aether-muted text-xs gap-2 z-10 pointer-events-none">
              <Loader2 className="w-4 h-4 animate-spin text-aether-primary" />
              <span>Loading {tile.title}...</span>
            </div>
          )}
          <iframe
            key={`${tile.id}-${iframeKey}`}
            src={tile.contentUrl}
            title={tile.title}
            onLoad={handleFrameLoad}
            className="w-full h-full border-none"
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads allow-modals allow-presentation"
            allow="fullscreen; clipboard-read; clipboard-write; autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
      )}
    </div>
  );
};
