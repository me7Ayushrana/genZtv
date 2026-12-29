import React, { useState, useEffect, useRef, useMemo } from 'react';
import type { Tile, WebsiteTab } from '../../types';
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
  ShieldCheck,
  Plus,
  Focus,
  Square,
  ChevronDown,
  ChevronUp,
  Copy,
  Check,
  Download,
} from 'lucide-react';
import {
  getDomainName,
  normalizeWebsiteUrl,
  isKnownEmbedBlockedUrl,
  isJsFrameBustingUrl,
} from '../../utils/urlHelper';
import { suppressDistractionFor } from '../../utils/focusSuppress';
import { isSafariBrowser, getExtensionsPageUrl, RECOMMENDED_BROWSERS } from '../../utils/browserHelper';
import {
  type ExtensionState,
  getExtensionState,
  subscribeExtensionState,
  pingExtension,
  isDomainApproved,
  ensureDomainRule,
  requestDomainApproval,
  revokeDomainApproval,
  normalizeHostDomain,
} from '../../utils/extensionBridge';

interface WebsiteEmbedProps {
  tile: Tile;
}

const QUICK_EMBED_SITES = [
  { label: 'Wikipedia', url: 'https://en.wikipedia.org' },
  { label: 'Excalidraw', url: 'https://excalidraw.com' },
  { label: 'Desmos', url: 'https://www.desmos.com/calculator' },
  { label: 'MDN Docs', url: 'https://developer.mozilla.org' },
];

const createTabId = () => `wtab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;

export const WebsiteEmbed: React.FC<WebsiteEmbedProps> = ({ tile }) => {
  const { updateTile, updateTileSettings } = useWorkspaceStore();

  // Derive tabs from persisted settings (backward-compatible with legacy single contentUrl)
  const tabs: WebsiteTab[] = useMemo(() => {
    if (Array.isArray(tile.settings.websiteTabs)) {
      return tile.settings.websiteTabs;
    }
    if (tile.contentUrl) {
      return [
        {
          id: `legacy-${tile.id}`,
          url: tile.contentUrl,
          title: tile.title || getDomainName(tile.contentUrl),
          mode: 'auto',
        },
      ];
    }
    return [];
  }, [tile.settings.websiteTabs, tile.contentUrl, tile.id, tile.title]);

  const activeTab: WebsiteTab | null = useMemo(() => {
    if (tabs.length === 0) return null;
    const found = tabs.find((t) => t.id === tile.settings.activeWebsiteTabId);
    return found || tabs[0];
  }, [tabs, tile.settings.activeWebsiteTabId]);

  const [isAddingTab, setIsAddingTab] = useState(false);
  const [urlInput, setUrlInput] = useState(activeTab?.url || '');
  const [newTabUrlInput, setNewTabUrlInput] = useState('');
  const [isEditingUrl, setIsEditingUrl] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [reloadKeys, setReloadKeys] = useState<Record<string, number>>({});
  const [loadingMap, setLoadingMap] = useState<Record<string, boolean>>({});
  const [hintMap, setHintMap] = useState<Record<string, boolean>>({});
  const [forceIframeMap, setForceIframeMap] = useState<Record<string, boolean>>({});
  const [popupOpenMap, setPopupOpenMap] = useState<Record<string, boolean>>({});
  const [popupBlockedMap, setPopupBlockedMap] = useState<Record<string, boolean>>({});
  const [popupNoticeMap, setPopupNoticeMap] = useState<Record<string, string>>({});
  const [extState, setExtState] = useState<ExtensionState>(() => getExtensionState());
  const [ruleReadyMap, setRuleReadyMap] = useState<Record<string, boolean>>({});
  const [extStatusMap, setExtStatusMap] = useState<Record<string, string>>({});
  const [approvingDomain, setApprovingDomain] = useState<string | null>(null);
  const [showExtGuide, setShowExtGuide] = useState(false);
  const [copiedExtUrl, setCopiedExtUrl] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState<string>('');
  const [isDownloadingZip, setIsDownloadingZip] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const popupRefs = useRef<Record<string, Window>>({});
  const timeoutRefs = useRef<Record<string, number>>({});

  // Subscribe to and detect the optional genZtv Chrome extension
  useEffect(() => {
    const unsubscribe = subscribeExtensionState(setExtState);
    pingExtension();
    return unsubscribe;
  }, []);

  // Automatically activate tab-scoped DNR session rule before loading approved blocked sites in iframe
  useEffect(() => {
    if (!extState.installed) return;
    let cancelled = false;

    for (const tab of tabs) {
      if (!isKnownEmbedBlockedUrl(tab.url)) continue;
      if (isJsFrameBustingUrl(tab.url)) continue;
      if (!isDomainApproved(extState, tab.url)) continue;
      if (ruleReadyMap[tab.id]) continue;

      ensureDomainRule(tab.url).then((res) => {
        if (cancelled) return;
        if (res?.ok && res.approved) {
          setRuleReadyMap((prev) => ({ ...prev, [tab.id]: true }));
          startLoadTimer(tab.id);
        } else if (res?.needsPopupApproval) {
          setExtStatusMap((prev) => ({
            ...prev,
            [tab.id]: `Click the genZtv Frame Helper extension icon in Chrome to approve ${normalizeHostDomain(tab.url)}.`,
          }));
        }
      });
    }

    return () => {
      cancelled = true;
    };
  }, [extState, tabs, ruleReadyMap]);

  // Sync URL bar input when active tab changes
  useEffect(() => {
    setUrlInput(activeTab?.url || '');
    setIsEditingUrl(false);
    setErrorMsg('');
  }, [activeTab?.id, activeTab?.url]);

  // Poll open popup handles so UI updates automatically when a user closes a popup window
  useEffect(() => {
    const openIds = Object.keys(popupOpenMap).filter((id) => popupOpenMap[id]);
    if (openIds.length === 0) return;

    const interval = window.setInterval(() => {
      let changed = false;
      const updates: Record<string, boolean> = {};
      for (const id of openIds) {
        const win = popupRefs.current[id];
        if (!win) {
          updates[id] = false;
          changed = true;
          continue;
        }
        try {
          if (win.closed) {
            delete popupRefs.current[id];
            updates[id] = false;
            changed = true;
          }
        } catch {
          // Handle severed by COOP
          delete popupRefs.current[id];
          updates[id] = false;
          changed = true;
        }
      }
      if (changed) {
        setPopupOpenMap((prev) => ({ ...prev, ...updates }));
      }
    }, 1000);

    return () => window.clearInterval(interval);
  }, [popupOpenMap]);

  // Cleanup any pending load timers on unmount
  useEffect(() => {
    const timers = timeoutRefs.current;
    return () => {
      Object.values(timers).forEach((id) => window.clearTimeout(id));
    };
  }, []);

  const persistTabs = (nextTabs: WebsiteTab[], nextActiveId: string | undefined) => {
    const nextActive = nextTabs.find((t) => t.id === nextActiveId) || nextTabs[0] || null;
    updateTileSettings(tile.id, {
      websiteTabs: nextTabs,
      activeWebsiteTabId: nextActive?.id,
    });
    updateTile(tile.id, {
      contentUrl: nextActive?.url || '',
      title: nextActive ? nextActive.title : 'Website Embed',
    });
  };

  const startLoadTimer = (tabId: string) => {
    if (timeoutRefs.current[tabId]) {
      window.clearTimeout(timeoutRefs.current[tabId]);
    }
    setLoadingMap((prev) => ({ ...prev, [tabId]: true }));
    setHintMap((prev) => ({ ...prev, [tabId]: false }));
    timeoutRefs.current[tabId] = window.setTimeout(() => {
      setLoadingMap((prev) => ({ ...prev, [tabId]: false }));
      setHintMap((prev) => ({ ...prev, [tabId]: true }));
    }, 8000);
  };

  const handleFrameLoad = (tabId: string) => {
    if (timeoutRefs.current[tabId]) {
      window.clearTimeout(timeoutRefs.current[tabId]);
      delete timeoutRefs.current[tabId];
    }
    setLoadingMap((prev) => ({ ...prev, [tabId]: false }));
  };

  const addNewTab = (rawUrl: string) => {
    const targetUrl = normalizeWebsiteUrl(rawUrl);
    if (!targetUrl) {
      setErrorMsg('Please enter a valid http/https website URL (e.g. wikipedia.org).');
      return;
    }

    const newTab: WebsiteTab = {
      id: createTabId(),
      url: targetUrl,
      title: getDomainName(targetUrl),
      mode: 'auto',
    };

    const nextTabs = [...tabs, newTab];
    setErrorMsg('');
    setNewTabUrlInput('');
    setIsAddingTab(false);
    setForceIframeMap((prev) => ({ ...prev, [newTab.id]: false }));
    if (!isKnownEmbedBlockedUrl(targetUrl)) {
      startLoadTimer(newTab.id);
    }
    persistTabs(nextTabs, newTab.id);
  };

  const updateActiveTabUrl = (rawUrl: string) => {
    if (!activeTab) {
      addNewTab(rawUrl);
      return;
    }

    const targetUrl = normalizeWebsiteUrl(rawUrl);
    if (!targetUrl) {
      setErrorMsg('Please enter a valid http/https website URL (e.g. wikipedia.org).');
      return;
    }

    const nextTabs = tabs.map((t) =>
      t.id === activeTab.id
        ? { ...t, url: targetUrl, title: getDomainName(targetUrl), mode: 'auto' as const }
        : t
    );

    setErrorMsg('');
    setIsEditingUrl(false);
    setForceIframeMap((prev) => ({ ...prev, [activeTab.id]: false }));
    setReloadKeys((prev) => ({ ...prev, [activeTab.id]: (prev[activeTab.id] || 0) + 1 }));
    if (!isKnownEmbedBlockedUrl(targetUrl)) {
      startLoadTimer(activeTab.id);
    } else {
      setLoadingMap((prev) => ({ ...prev, [activeTab.id]: false }));
      setHintMap((prev) => ({ ...prev, [activeTab.id]: false }));
    }
    persistTabs(nextTabs, activeTab.id);
  };

  const handleSelectTab = (tab: WebsiteTab) => {
    setIsAddingTab(false);
    setErrorMsg('');
    setIsEditingUrl(false);
    persistTabs(tabs, tab.id);
  };

  const closePopupForTab = (tabId: string) => {
    suppressDistractionFor(2500);
    const win = popupRefs.current[tabId];
    if (win) {
      try {
        if (!win.closed) win.close();
      } catch {
        // cross-origin / COOP may block close
      }
      delete popupRefs.current[tabId];
    }
    setPopupOpenMap((prev) => ({ ...prev, [tabId]: false }));
    setPopupNoticeMap((prev) => {
      const next = { ...prev };
      delete next[tabId];
      return next;
    });
  };

  const focusPopupForTab = (tab: WebsiteTab) => {
    suppressDistractionFor(4000);
    const win = popupRefs.current[tab.id];
    if (!win) {
      setPopupOpenMap((prev) => ({ ...prev, [tab.id]: false }));
      handleOpenOverTile(tab);
      return;
    }
    try {
      if (win.closed) {
        delete popupRefs.current[tab.id];
        setPopupOpenMap((prev) => ({ ...prev, [tab.id]: false }));
        handleOpenOverTile(tab);
        return;
      }
      win.focus();
    } catch {
      setPopupNoticeMap((prev) => ({
        ...prev,
        [tab.id]: 'This site isolates its popup window (COOP), so Focus/Close may be unavailable.',
      }));
    }
  };

  const handleCloseTab = (tabId: string) => {
    if (timeoutRefs.current[tabId]) {
      window.clearTimeout(timeoutRefs.current[tabId]);
      delete timeoutRefs.current[tabId];
    }
    closePopupForTab(tabId);

    const idx = tabs.findIndex((t) => t.id === tabId);
    const nextTabs = tabs.filter((t) => t.id !== tabId);

    setLoadingMap((prev) => {
      const next = { ...prev };
      delete next[tabId];
      return next;
    });
    setHintMap((prev) => {
      const next = { ...prev };
      delete next[tabId];
      return next;
    });
    setForceIframeMap((prev) => {
      const next = { ...prev };
      delete next[tabId];
      return next;
    });
    setPopupBlockedMap((prev) => {
      const next = { ...prev };
      delete next[tabId];
      return next;
    });

    if (nextTabs.length === 0) {
      setIsAddingTab(false);
      setNewTabUrlInput('');
      setUrlInput('');
      persistTabs([], undefined);
      return;
    }

    const nextActiveId =
      activeTab?.id === tabId
        ? nextTabs[Math.min(idx, nextTabs.length - 1)].id
        : activeTab?.id;
    persistTabs(nextTabs, nextActiveId);
  };

  const handleReload = () => {
    if (!activeTab) return;
    const isBlocked =
      isKnownEmbedBlockedUrl(activeTab.url) && !forceIframeMap[activeTab.id];
    if (isBlocked) return;
    setReloadKeys((prev) => ({ ...prev, [activeTab.id]: (prev[activeTab.id] || 0) + 1 }));
    startLoadTimer(activeTab.id);
  };

  // Opens a popup positioned & sized directly over this WebsiteEmbed tile.
  // Sets popup.opener = null after checking the window reference (so popup blocking
  // is detected and Focus/Close controls remain usable when allowed by the site).
  const handleOpenOverTile = (tab: WebsiteTab) => {
    suppressDistractionFor(4000);
    setPopupBlockedMap((prev) => ({ ...prev, [tab.id]: false }));
    setPopupNoticeMap((prev) => {
      const next = { ...prev };
      delete next[tab.id];
      return next;
    });

    // Compute tile bounds in screen coordinates
    const rect = containerRef.current?.getBoundingClientRect();
    let width = Math.min(1100, Math.round(window.screen.availWidth * 0.65));
    let height = Math.min(820, Math.round(window.screen.availHeight * 0.85));
    let left = Math.max(0, window.screen.availWidth - width - 24);
    let top = Math.max(0, Math.round((window.screen.availHeight - height) / 2));

    if (rect && rect.width > 0 && rect.height > 0) {
      const chromeHeight = Math.max(0, window.outerHeight - window.innerHeight);
      const borderX = Math.max(0, Math.round((window.outerWidth - window.innerWidth) / 2));
      width = Math.max(360, Math.round(rect.width));
      height = Math.max(300, Math.round(rect.height));
      left = Math.max(0, Math.round(window.screenX + borderX + rect.left));
      top = Math.max(0, Math.round(window.screenY + chromeHeight + rect.top));
    }

    const windowName = `genztvPopup_${tile.id}_${tab.id}`.replace(/[^a-zA-Z0-9_]/g, '_');
    const features = [
      'popup=yes',
      `width=${width}`,
      `height=${height}`,
      `left=${left}`,
      `top=${top}`,
      'menubar=no',
      'toolbar=no',
      'status=no',
      'resizable=yes',
      'scrollbars=yes',
      'location=yes',
    ].join(',');

    const popup = window.open(tab.url, windowName, features);

    if (!popup) {
      setPopupBlockedMap((prev) => ({ ...prev, [tab.id]: true }));
      setPopupOpenMap((prev) => ({ ...prev, [tab.id]: false }));
      return;
    }

    try {
      popup.opener = null;
    } catch {
      // ignore if browser restricts assignment
    }

    popupRefs.current[tab.id] = popup;
    setPopupOpenMap((prev) => ({ ...prev, [tab.id]: true }));

    // Re-enforce size & position after opening (helps Chrome/Edge/Brave honor popup bounds)
    try {
      popup.resizeTo(width, height);
      popup.moveTo(left, top);
    } catch {
      // ignore if browser ignores moveTo/resizeTo on cross-origin or fullscreen
    }

    // Warn cleanly if browser is in fullscreen (macOS forces popups into tabs in fullscreen)
    const isBrowserFullscreen =
      Boolean(document.fullscreenElement) ||
      (Math.abs(window.outerWidth - window.screen.width) <= 2 &&
        Math.abs(window.outerHeight - window.screen.height) <= 2);
    if (isBrowserFullscreen) {
      setPopupNoticeMap((prev) => ({
        ...prev,
        [tab.id]:
          'If your browser opened a tab instead of a floating window, exit fullscreen — macOS/some browsers force popups into tabs during fullscreen.',
      }));
    }

    persistTabs(
      tabs.map((t) => (t.id === tab.id ? { ...t, mode: 'popup' as const } : t)),
      tab.id
    );

    try {
      popup.focus();
    } catch {
      // ignore
    }
  };

  const handleApproveAndEmbed = async (tab: WebsiteTab) => {
    suppressDistractionFor(8000);
    const domain = normalizeHostDomain(tab.url);
    setApprovingDomain(domain);
    setExtStatusMap((prev) => {
      const next = { ...prev };
      delete next[tab.id];
      return next;
    });

    const res = await requestDomainApproval(tab.url);
    setApprovingDomain(null);

    if (res.ok && res.approved) {
      setRuleReadyMap((prev) => ({ ...prev, [tab.id]: true }));
      setReloadKeys((prev) => ({ ...prev, [tab.id]: (prev[tab.id] || 0) + 1 }));
      startLoadTimer(tab.id);
      return;
    }

    setExtStatusMap((prev) => ({
      ...prev,
      [tab.id]: res.needsPopupApproval
        ? `Click the genZtv Frame Helper icon in Chrome toolbar and approve "${domain}".`
        : res.error || `Could not approve "${domain}".`,
    }));
  };

  const handleRevokeDomain = async (tab: WebsiteTab) => {
    suppressDistractionFor(4000);
    const res = await revokeDomainApproval(tab.url);
    if (res.ok) {
      setRuleReadyMap((prev) => {
        const next = { ...prev };
        delete next[tab.id];
        return next;
      });
      setLoadingMap((prev) => ({ ...prev, [tab.id]: false }));
      setHintMap((prev) => ({ ...prev, [tab.id]: false }));
    }
  };

  // Always prompt the user where to save the extension ZIP (via File System Access API
  // on Chrome/Edge/Brave, with clean fallback download for other browsers).
  const handleDownloadExtensionZip = async () => {
    suppressDistractionFor(8000);
    setDownloadStatus('');
    setIsDownloadingZip(true);

    const zipUrl = '/downloads/genztv-frame-helper.zip';
    const fileName = 'genztv-frame-helper.zip';

    try {
      const win = window as unknown as {
        showSaveFilePicker?: (options?: Record<string, unknown>) => Promise<{
          name?: string;
          createWritable: () => Promise<{
            write: (data: Blob) => Promise<void>;
            close: () => Promise<void>;
          }>;
        }>;
      };

      if (typeof win.showSaveFilePicker === 'function') {
        const handle = await win.showSaveFilePicker({
          suggestedName: fileName,
          types: [
            {
              description: 'ZIP archive',
              accept: { 'application/zip': ['.zip'] },
            },
          ],
        });
        const response = await fetch(zipUrl);
        if (!response.ok) {
          throw new Error('Could not fetch extension package from server.');
        }
        const blob = await response.blob();
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        setDownloadStatus(`Saved "${handle.name || fileName}" — unzip it first, then follow Step 2.`);
      } else {
        // Fallback for browsers without showSaveFilePicker
        const link = document.createElement('a');
        link.href = zipUrl;
        link.download = fileName;
        document.body.appendChild(link);
        link.click();
        link.remove();
        setDownloadStatus('Downloaded — unzip the file from Downloads, then follow Step 2.');
      }
    } catch (err: unknown) {
      if (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError') {
        // User cancelled the Save dialog — no error message needed
      } else {
        const message = err instanceof Error ? err.message : 'Download failed. Please try again.';
        setDownloadStatus(`Error: ${message}`);
      }
    } finally {
      setIsDownloadingZip(false);
    }
  };

  // Initial empty state (or adding a new tab)
  const renderNewTabView = (showCancel: boolean) => (
    <div className="w-full h-full flex flex-col items-center justify-center p-6 bg-aether-surface/40 text-center overflow-y-auto">
      <Globe className="w-8 h-8 text-aether-primary mb-3 stroke-1" />
      <p className="text-xs font-semibold text-aether-text mb-3">
        {showCancel ? 'Open a new site tab' : 'Embed a website'}
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          addNewTab(newTabUrlInput);
        }}
        className="w-full max-w-xs flex flex-col gap-2"
      >
        <input
          type="text"
          placeholder="Paste URL (e.g. wikipedia.org, github.com)..."
          value={newTabUrlInput}
          onChange={(e) => {
            setNewTabUrlInput(e.target.value);
            if (errorMsg) setErrorMsg('');
          }}
          className="w-full px-3 py-1.5 text-xs rounded bg-black/40 border border-aether-border/30 text-aether-text focus:outline-none focus:border-aether-primary placeholder-aether-muted"
          autoFocus={showCancel}
        />
        {errorMsg && (
          <p className="text-[10px] text-red-400 text-left">{errorMsg}</p>
        )}
        <div className="flex gap-2">
          <button
            type="submit"
            className="flex-1 py-1.5 text-xs font-semibold rounded bg-aether-primary text-white hover:bg-aether-primary-hover transition-colors"
          >
            Open Tab
          </button>
          {showCancel && (
            <button
              type="button"
              onClick={() => {
                setIsAddingTab(false);
                setNewTabUrlInput('');
                setErrorMsg('');
              }}
              className="px-3 py-1.5 text-xs font-medium rounded bg-white/5 hover:bg-white/10 border border-aether-border/20 text-aether-muted hover:text-aether-text transition-colors"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <div className="mt-3 flex flex-wrap justify-center gap-1.5 max-w-xs">
        {QUICK_EMBED_SITES.map((site) => (
          <button
            key={site.url}
            type="button"
            onClick={() => addNewTab(site.url)}
            className="px-2 py-0.5 text-[10px] rounded bg-white/5 hover:bg-white/10 border border-aether-border/20 text-aether-muted hover:text-aether-text transition-colors"
          >
            {site.label}
          </button>
        ))}
      </div>

      <div className="mt-4 max-w-[270px] flex gap-1.5 p-2.5 rounded bg-yellow-500/5 border border-yellow-500/20 text-[10px] text-yellow-500/85 text-left leading-normal">
        <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
        <span>
          YouTube, Vimeo, Loom, CodePen, and Spotify links auto-convert to official embeds. Blocked sites (GitHub, Google, ChatGPT, Notion) offer an instant floating window or extension support.
        </span>
      </div>
    </div>
  );

  if (tabs.length === 0) {
    return renderNewTabView(false);
  }

  const activeIsKnownBlocked =
    Boolean(activeTab) && isKnownEmbedBlockedUrl(activeTab!.url);
  const activeIsJsFrameBusted =
    Boolean(activeTab) && isJsFrameBustingUrl(activeTab!.url);
  const activeIsApprovedByExt =
    Boolean(activeTab) && isDomainApproved(extState, activeTab!.url);
  const activeShouldUseIframe =
    Boolean(activeTab) &&
    (!activeIsKnownBlocked ||
      Boolean(forceIframeMap[activeTab!.id]) ||
      (!activeIsJsFrameBusted &&
        activeIsApprovedByExt &&
        Boolean(ruleReadyMap[activeTab!.id])));
  const activeShowBlockedCard = Boolean(activeTab) && !activeShouldUseIframe;

  return (
    <div
      ref={containerRef}
      className="w-full h-full flex flex-col bg-aether-surface select-none relative overflow-hidden"
    >
      {/* Inner Site Tabs Bar */}
      <div className="h-8 flex-shrink-0 px-1.5 bg-black/50 border-b border-aether-border/15 flex items-center gap-1 overflow-x-auto scrollbar-thin">
        {tabs.map((tab) => {
          const isSelected = !isAddingTab && activeTab?.id === tab.id;
          const hasOpenPopup = !!popupOpenMap[tab.id];
          return (
            <div
              key={tab.id}
              role="tab"
              aria-selected={isSelected}
              onClick={() => handleSelectTab(tab)}
              title={hasOpenPopup ? `${tab.url} (popup open)` : tab.url}
              className={`group flex items-center gap-1.5 pl-2 pr-1 py-1 rounded text-[10px] cursor-pointer transition-all flex-shrink-0 max-w-[170px] border ${
                isSelected
                  ? 'bg-aether-primary/20 border-aether-primary/40 text-aether-primary font-semibold'
                  : 'bg-white/5 border-transparent text-aether-muted hover:text-aether-text hover:bg-white/10'
              }`}
            >
              {hasOpenPopup ? (
                <PanelRightOpen className="w-3 h-3 flex-shrink-0 text-amber-400" />
              ) : (
                <Globe className="w-3 h-3 flex-shrink-0" />
              )}
              <span className="truncate">{tab.title}</span>
              {hasOpenPopup && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    focusPopupForTab(tab);
                  }}
                  title="Focus popup window"
                  className="p-0.5 rounded hover:bg-white/15 text-amber-400 flex-shrink-0"
                >
                  <Focus className="w-2.5 h-2.5" />
                </button>
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  handleCloseTab(tab.id);
                }}
                title={`Close ${tab.title}`}
                className="p-0.5 rounded hover:bg-white/15 hover:text-red-400 transition-colors flex-shrink-0"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          );
        })}

        <button
          type="button"
          onClick={() => {
            setIsAddingTab(true);
            setNewTabUrlInput('');
            setErrorMsg('');
          }}
          title="Open a new site tab"
          className={`p-1 rounded flex-shrink-0 transition-colors ${
            isAddingTab
              ? 'bg-aether-primary text-white'
              : 'text-aether-muted hover:text-aether-primary hover:bg-white/10'
          }`}
        >
          <Plus className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Address Bar (hidden while adding a brand new tab) */}
      {!isAddingTab && activeTab && (
        <div className="px-2 py-1.5 bg-black/30 border-b border-aether-border/10 flex items-center gap-2 text-[10px] text-aether-muted z-10 flex-shrink-0">
          {isEditingUrl ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateActiveTabUrl(urlInput);
              }}
              className="flex-1 flex items-center gap-1 min-w-0"
            >
              <input
                type="text"
                value={urlInput}
                onChange={(e) => {
                  setUrlInput(e.target.value);
                  if (errorMsg) setErrorMsg('');
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setUrlInput(activeTab.url);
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
                className="p-1 rounded bg-aether-primary text-white hover:bg-aether-primary-hover transition-colors flex-shrink-0"
                title="Go"
              >
                <ArrowRight className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setUrlInput(activeTab.url);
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
              title={`${activeTab.url} — click to edit URL`}
            >
              {activeTab.url}
            </button>
          )}

          <div className="flex items-center gap-1 flex-shrink-0">
            {activeIsKnownBlocked && activeIsApprovedByExt && (
              <button
                type="button"
                onClick={() => handleRevokeDomain(activeTab)}
                className="flex items-center gap-1 text-emerald-400 hover:text-amber-300 transition-colors py-0.5 px-1.5 rounded hover:bg-white/5"
                title={`Extension rule active for ${normalizeHostDomain(activeTab.url)} (click to revoke)`}
              >
                <ShieldCheck className="w-3 h-3" />
              </button>
            )}
            {!activeShowBlockedCard && (
              <button
                onClick={handleReload}
                className="flex items-center gap-1 hover:text-aether-primary transition-colors py-0.5 px-1.5 rounded hover:bg-white/5"
                title="Reload tab"
              >
                <RefreshCw
                  className={`w-3 h-3 ${loadingMap[activeTab.id] ? 'animate-spin' : ''}`}
                />
              </button>
            )}
            <button
              type="button"
              onClick={() => handleOpenOverTile(activeTab)}
              className="flex items-center gap-1 hover:text-aether-primary transition-colors py-0.5 px-1.5 rounded hover:bg-white/5"
              title="Open over tile in popup window"
            >
              <PanelRightOpen className="w-3 h-3" />
            </button>
            <a
              href={activeTab.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => suppressDistractionFor(4000)}
              className="flex items-center gap-1 hover:text-aether-primary transition-colors py-0.5 px-1.5 rounded hover:bg-white/5"
              title="Open website in new tab"
            >
              <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      )}

      {/* Validation error strip */}
      {!isAddingTab && errorMsg && (
        <div className="px-3 py-1 bg-red-500/15 border-b border-red-500/25 text-[10px] text-red-300 flex items-center justify-between gap-2 flex-shrink-0">
          <span>{errorMsg}</span>
          <button onClick={() => setErrorMsg('')} className="hover:text-white">
            <X className="w-3 h-3" />
          </button>
        </div>
      )}

      {/* Timeout / login fallback hint for active iframe tab */}
      {!isAddingTab && activeTab && hintMap[activeTab.id] && activeShouldUseIframe && (
        <div className="px-3 py-1.5 bg-yellow-500/10 border-b border-yellow-500/25 text-[10px] text-yellow-200 flex items-center justify-between gap-2 flex-shrink-0">
          <span className="truncate">
            Still blank or cannot log in? Open over this tile or in a new tab.
          </span>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={() => handleOpenOverTile(activeTab)}
              className="underline font-semibold hover:text-white"
            >
              Open over Tile
            </button>
            <a
              href={activeTab.url}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => suppressDistractionFor(4000)}
              className="underline font-semibold hover:text-white flex items-center gap-0.5"
            >
              Tab <ExternalLink className="w-2.5 h-2.5" />
            </a>
            <button
              onClick={() => setHintMap((prev) => ({ ...prev, [activeTab.id]: false }))}
              className="hover:text-white"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content Area: keep all tabs mounted so switching preserves state */}
      <div className="flex-1 min-h-0 relative overflow-hidden">
        {isAddingTab && (
          <div className="absolute inset-0 z-20 bg-aether-surface">
            {renderNewTabView(true)}
          </div>
        )}

        {tabs.map((tab) => {
          const isSelected = !isAddingTab && activeTab?.id === tab.id;
          const isKnownBlockedTab = isKnownEmbedBlockedUrl(tab.url);
          const isJsFrameBusted = isJsFrameBustingUrl(tab.url);
          const isApprovedByExt = isDomainApproved(extState, tab.url);
          const isPreparingExtRule =
            isKnownBlockedTab && !isJsFrameBusted && isApprovedByExt && !ruleReadyMap[tab.id];
          const isBlocked =
            isKnownBlockedTab &&
            !forceIframeMap[tab.id] &&
            (isJsFrameBusted || !(isApprovedByExt && ruleReadyMap[tab.id]));
          const isLoading = !!loadingMap[tab.id] || isPreparingExtRule;
          const hostDomain = normalizeHostDomain(tab.url);

          return (
            <div
              key={tab.id}
              className={
                isSelected
                  ? 'w-full h-full relative'
                  : 'invisible pointer-events-none absolute inset-0 overflow-hidden'
              }
            >
              {isBlocked ? (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-black/25 gap-4 overflow-y-auto">
                  <div className={`w-12 h-12 rounded-full border flex items-center justify-center ${
                    popupOpenMap[tab.id]
                      ? 'bg-emerald-500/15 border-emerald-500/30'
                      : extState.installed
                      ? 'bg-aether-primary/15 border-aether-primary/30'
                      : 'bg-amber-500/15 border-amber-500/30'
                  }`}>
                    {popupOpenMap[tab.id] ? (
                      <PanelRightOpen className="w-6 h-6 text-emerald-400" />
                    ) : extState.installed ? (
                      <ShieldCheck className="w-6 h-6 text-aether-primary" />
                    ) : (
                      <ShieldAlert className="w-6 h-6 text-amber-400" />
                    )}
                  </div>
                  <div className="max-w-sm space-y-1.5">
                    <h3 className="text-sm font-bold text-aether-text">
                      {popupOpenMap[tab.id]
                        ? `${tab.title} is open over this tile`
                        : isJsFrameBusted
                        ? `${tab.title} can't run inside an iframe`
                        : isPreparingExtRule
                        ? `Enabling frame rule for ${hostDomain}...`
                        : extState.installed
                        ? `Approve ${hostDomain} to embed inside this tile`
                        : `${tab.title} blocks iframe embedding`}
                    </h3>
                    <p className="text-[11px] text-aether-muted leading-relaxed">
                      {popupOpenMap[tab.id] ? (
                        'Use the controls below to focus or close the popup window. Actions here do not count as focus distractions.'
                      ) : isJsFrameBusted ? (
                        <>
                          <strong className="text-aether-text/90">{hostDomain}</strong> blocks embedded views inside its own JavaScript — even with <strong className="text-aether-text/90">genZtv Frame Helper</strong> enabled, it won&apos;t run inside an iframe. Open it over this tile in a floating window (keeps your login) or in a new tab.
                        </>
                      ) : extState.installed ? (
                        <>
                          <strong>genZtv Frame Helper</strong> is detected. Approving <code className="font-mono text-aether-text/80">{hostDomain}</code> applies a tab-scoped session rule only on genZtv tabs and removes it when the tab closes.
                        </>
                      ) : (
                        <>
                          This website sends browser security headers (<code className="font-mono text-aether-text/80">X-Frame-Options</code> / <code className="font-mono text-aether-text/80">CSP frame-ancestors</code>). Open it over this tile in a popup window — or install the optional <code className="font-mono text-aether-text/80">/extension</code> helper to embed approved domains.
                        </>
                      )}
                    </p>
                  </div>

                  {extStatusMap[tab.id] && (
                    <div className="max-w-sm w-full px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200">
                      {extStatusMap[tab.id]}
                    </div>
                  )}

                  {popupBlockedMap[tab.id] && (
                    <div className="max-w-sm w-full px-3 py-2 rounded-lg bg-red-500/10 border border-red-500/25 text-[11px] text-red-300">
                      Popup was blocked by your browser. Allow popups for genZtv or click <strong>Open in New Tab</strong> below.
                    </div>
                  )}

                  {popupNoticeMap[tab.id] && (
                    <div className="max-w-sm w-full px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200">
                      {popupNoticeMap[tab.id]}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-center gap-2">
                    {popupOpenMap[tab.id] ? (
                      <>
                        <button
                          type="button"
                          onClick={() => focusPopupForTab(tab)}
                          className="px-4 py-2 text-xs font-bold rounded-lg bg-aether-primary text-white hover:bg-aether-primary-hover transition-colors flex items-center gap-1.5"
                        >
                          <Focus className="w-3.5 h-3.5" /> Focus Window
                        </button>
                        <button
                          type="button"
                          onClick={() => closePopupForTab(tab.id)}
                          className="px-4 py-2 text-xs font-semibold rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 transition-colors flex items-center gap-1.5"
                        >
                          <Square className="w-3 h-3 fill-current" /> Close Window
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenOverTile(tab)}
                          className="px-3 py-2 text-xs font-semibold rounded-lg bg-white/5 hover:bg-white/10 border border-aether-border/30 text-aether-text transition-colors flex items-center gap-1.5"
                        >
                          <PanelRightOpen className="w-3.5 h-3.5" /> Re-align
                        </button>
                      </>
                    ) : !isJsFrameBusted && extState.installed && !isApprovedByExt ? (
                      <>
                        <button
                          type="button"
                          disabled={approvingDomain === hostDomain}
                          onClick={() => handleApproveAndEmbed(tab)}
                          className="px-4 py-2 text-xs font-bold rounded-lg bg-aether-primary text-white hover:bg-aether-primary-hover disabled:opacity-60 transition-colors flex items-center gap-1.5"
                        >
                          {approvingDomain === hostDomain ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <ShieldCheck className="w-3.5 h-3.5" />
                          )}
                          Approve &amp; Embed
                        </button>
                        <button
                          type="button"
                          onClick={() => handleOpenOverTile(tab)}
                          className="px-3 py-2 text-xs font-semibold rounded-lg bg-white/5 hover:bg-white/10 border border-aether-border/30 text-aether-text transition-colors flex items-center gap-1.5"
                        >
                          <PanelRightOpen className="w-3.5 h-3.5" /> Open over Tile
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleOpenOverTile(tab)}
                        className="px-4 py-2 text-xs font-bold rounded-lg bg-aether-primary text-white hover:bg-aether-primary-hover transition-colors flex items-center gap-1.5"
                      >
                        <PanelRightOpen className="w-3.5 h-3.5" /> Open over Tile
                      </button>
                    )}
                    <a
                      href={tab.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => suppressDistractionFor(4000)}
                      className="px-4 py-2 text-xs font-semibold rounded-lg bg-white/5 hover:bg-white/10 border border-aether-border/30 text-aether-text transition-colors flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" /> Open in New Tab
                    </a>
                  </div>

                  {!extState.installed && (
                    <div className="w-full max-w-sm flex flex-col items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setShowExtGuide((prev) => !prev)}
                        className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-aether-border/20 text-[11px] font-medium text-aether-text flex items-center gap-1.5 transition-colors"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-aether-primary" />
                        <span>How to embed {hostDomain} inside this tile</span>
                        {showExtGuide ? (
                          <ChevronUp className="w-3.5 h-3.5 text-aether-muted" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5 text-aether-muted" />
                        )}
                      </button>

                      {showExtGuide && (() => {
                        if (isSafariBrowser()) {
                          return (
                            <div className="w-full text-left bg-amber-500/10 border border-amber-500/30 rounded-lg p-3 space-y-2 text-[11px] text-amber-100">
                              <div className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                                Safari isn&apos;t supported for this extension
                              </div>
                              <p className="text-amber-100/85 leading-relaxed">
                                Safari doesn&apos;t support Chrome extensions. Open genZtv in a recommended browser to embed {hostDomain} inside this tile:
                              </p>
                              <div className="flex flex-wrap gap-1.5">
                                {RECOMMENDED_BROWSERS.map((b) => (
                                  <a
                                    key={b.name}
                                    href={b.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    onClick={() => suppressDistractionFor(4000)}
                                    className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-bold text-white inline-flex items-center gap-1 transition-colors"
                                  >
                                    {b.name} <ExternalLink className="w-2.5 h-2.5" />
                                  </a>
                                ))}
                              </div>
                            </div>
                          );
                        }
                        const extPageUrl = getExtensionsPageUrl();
                        return (
                          <div className="w-full text-left bg-black/40 border border-aether-border/25 rounded-lg p-3 space-y-2.5 text-[11px] text-aether-muted">
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-aether-primary">
                                Quick Setup (1 min)
                              </span>
                              <button
                                type="button"
                                disabled={isDownloadingZip}
                                onClick={handleDownloadExtensionZip}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-aether-primary text-white text-[10px] font-bold hover:bg-aether-primary-hover disabled:opacity-60 transition-colors flex-shrink-0"
                              >
                                {isDownloadingZip ? (
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                ) : (
                                  <Download className="w-3 h-3" />
                                )}
                                Download (.zip)
                              </button>
                            </div>

                            {downloadStatus && (
                              <div
                                className={`px-2.5 py-1.5 rounded-md text-[10px] border ${
                                  downloadStatus.startsWith('Error:')
                                    ? 'bg-red-500/10 border-red-500/30 text-red-300'
                                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                                }`}
                              >
                                {downloadStatus}
                              </div>
                            )}

                            <div className="space-y-1.5 text-aether-text/90">
                              <div className="flex items-start gap-2">
                                <span className="w-4 h-4 rounded-full bg-white/10 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">1</span>
                                <span>Download &amp; <strong>unzip</strong> the file (pick the folder, not the <code className="font-mono text-aether-primary">.zip</code>).</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="w-4 h-4 rounded-full bg-white/10 text-[10px] font-bold flex items-center justify-center flex-shrink-0">2</span>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span>Paste in a new tab:</span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard?.writeText(extPageUrl).then(() => {
                                        setCopiedExtUrl(true);
                                        setTimeout(() => setCopiedExtUrl(false), 1800);
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 border border-white/10 font-mono text-[10px] text-white transition-colors"
                                    title={`Copy ${extPageUrl} (browsers block clicking this link directly)`}
                                  >
                                    {extPageUrl}
                                    {copiedExtUrl ? (
                                      <Check className="w-2.5 h-2.5 text-emerald-400" />
                                    ) : (
                                      <Copy className="w-2.5 h-2.5" />
                                    )}
                                  </button>
                                </div>
                              </div>
                              <div className="flex items-start gap-2">
                                <span className="w-4 h-4 rounded-full bg-white/10 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">3</span>
                                <span><strong>Developer mode</strong> ON → <strong>Load unpacked</strong> → select unzipped folder.</span>
                              </div>
                              <div className="flex items-start gap-2">
                                <span className="w-4 h-4 rounded-full bg-white/10 text-[10px] font-bold flex items-center justify-center flex-shrink-0 mt-0.5">4</span>
                                <span>Reload tab → click <strong>Approve &amp; Embed</strong>.</span>
                              </div>
                            </div>

                            <p className="text-[10px] text-amber-200/75 border-t border-white/10 pt-1.5">
                              Browsers block direct <code className="font-mono">{extPageUrl}</code> links — paste it once. Approve trusted domains only.
                            </p>
                          </div>
                        );
                      })()}

                      <button
                        type="button"
                        onClick={() => {
                          setForceIframeMap((prev) => ({ ...prev, [tab.id]: true }));
                          startLoadTimer(tab.id);
                        }}
                        className="text-[10px] text-aether-muted underline hover:text-aether-text transition-colors"
                      >
                        Try loading in iframe anyway
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div className="w-full h-full relative bg-white">
                  {isLoading && (
                    <div className="absolute inset-0 flex items-center justify-center bg-aether-surface/80 text-aether-muted text-xs gap-2 z-10 pointer-events-none">
                      <Loader2 className="w-4 h-4 animate-spin text-aether-primary" />
                      <span>Loading {tab.title}...</span>
                    </div>
                  )}
                  <iframe
                    key={`${tab.id}-${reloadKeys[tab.id] || 0}`}
                    src={tab.url}
                    title={tab.title}
                    onLoad={() => handleFrameLoad(tab.id)}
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
        })}
      </div>
    </div>
  );
};
