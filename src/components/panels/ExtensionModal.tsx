import React, { useState, useEffect } from 'react';
import {
  Puzzle,
  X,
  Download,
  Copy,
  Check,
  ShieldCheck,
  ShieldBan,
  Loader2,
  ExternalLink,
  Trash2,
} from 'lucide-react';
import {
  isSafariBrowser,
  getExtensionsPageUrl,
  RECOMMENDED_BROWSERS,
} from '../../utils/browserHelper';
import {
  type ExtensionState,
  getExtensionState,
  subscribeExtensionState,
  pingExtension,
  revokeDomainApproval,
} from '../../utils/extensionBridge';
import { suppressDistractionFor } from '../../utils/focusSuppress';

interface ExtensionModalProps {
  onClose: () => void;
}

export const ExtensionModal: React.FC<ExtensionModalProps> = ({ onClose }) => {
  const [extState, setExtState] = useState<ExtensionState>(() => getExtensionState());
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadStatus, setDownloadStatus] = useState('');

  useEffect(() => {
    const unsubscribe = subscribeExtensionState(setExtState);
    pingExtension();
    return unsubscribe;
  }, []);

  const safari = isSafariBrowser();
  const extPageUrl = getExtensionsPageUrl();

  const handleDownloadZip = async () => {
    suppressDistractionFor(8000);
    setDownloadStatus('');
    setIsDownloading(true);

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
        if (!response.ok) throw new Error('Could not fetch extension package.');
        const blob = await response.blob();
        const writable = await handle.createWritable();
        await writable.write(blob);
        await writable.close();
        setDownloadStatus(`Saved "${handle.name || fileName}" — unzip it first, then follow Step 2.`);
      } else {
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
        // User cancelled Save dialog
      } else {
        const msg = err instanceof Error ? err.message : 'Download failed.';
        setDownloadStatus(`Error: ${msg}`);
      }
    } finally {
      setIsDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 select-none"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-aether-surface border border-aether-border/30 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="p-4 border-b border-aether-border/15 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-aether-primary/15 border border-aether-primary/30 flex items-center justify-center">
              <Puzzle className="w-4 h-4 text-aether-primary" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-bold text-aether-text">genZtv Browser Extension</h2>
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold uppercase border ${
                    extState.installed
                      ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                      : 'bg-white/5 border-white/10 text-aether-muted'
                  }`}
                >
                  {extState.installed ? `Installed${extState.version ? ` v${extState.version}` : ''}` : 'Optional'}
                </span>
              </div>
              <p className="text-[10px] text-aether-muted">
                1 lightweight extension unlocks both features below
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 text-aether-muted hover:text-aether-text transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Brief Feature Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="p-3 rounded-lg bg-black/25 border border-aether-border/15 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-aether-text">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                Site Embedding
              </div>
              <p className="text-[11px] text-aether-muted leading-snug">
                Embed approved sites (e.g. GitHub, Notion) inside genZtv tiles. Cleared on tab close.
              </p>
            </div>
            <div className="p-3 rounded-lg bg-black/25 border border-aether-border/15 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-aether-text">
                <ShieldBan className="w-3.5 h-3.5 text-amber-400" />
                Focus Site Blocker
              </div>
              <p className="text-[11px] text-aether-muted leading-snug">
                Blocks distracting sites only while Focus runs. Auto-unblocks on pause, end, or exit.
              </p>
            </div>
          </div>

          {safari ? (
            <div className="p-3.5 rounded-lg bg-amber-500/10 border border-amber-500/30 space-y-2 text-[11px] text-amber-100">
              <div className="font-bold text-amber-300 text-xs">
                Safari does not support Chrome extensions
              </div>
              <p className="text-amber-100/85 leading-relaxed">
                Open genZtv in one of these browsers to install the extension:
              </p>
              <div className="flex flex-wrap gap-1.5">
                {RECOMMENDED_BROWSERS.map((b) => (
                  <a
                    key={b.name}
                    href={b.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 border border-white/15 text-[10px] font-bold text-white inline-flex items-center gap-1 transition-colors"
                  >
                    {b.name} <ExternalLink className="w-2.5 h-2.5" />
                  </a>
                ))}
              </div>
            </div>
          ) : extState.installed ? (
            <div className="space-y-3">
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0" />
                <span>You&apos;re all set — genZtv Frame Helper is active in this browser.</span>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-bold uppercase tracking-wider text-aether-muted">
                  Approved Embed Domains ({extState.approvedDomains.length})
                </div>
                {extState.approvedDomains.length === 0 ? (
                  <p className="text-[11px] text-aether-muted italic">
                    None approved yet. Add a blocked site in a Website Embed tile to approve it.
                  </p>
                ) : (
                  <div className="space-y-1.5 max-h-36 overflow-y-auto">
                    {extState.approvedDomains.map((domain) => (
                      <div
                        key={domain}
                        className="flex items-center justify-between px-3 py-1.5 rounded-lg bg-black/30 border border-aether-border/15 text-xs"
                      >
                        <span className="font-mono text-aether-text truncate">{domain}</span>
                        <button
                          type="button"
                          onClick={() => revokeDomainApproval(domain)}
                          className="p-1 rounded hover:bg-red-500/20 text-aether-muted hover:text-red-300 transition-colors"
                          title={`Revoke ${domain}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-black/35 border border-aether-border/20 rounded-lg p-3.5 space-y-3 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-aether-muted">
                  Setup Guide
                </span>
                <button
                  type="button"
                  disabled={isDownloading}
                  onClick={handleDownloadZip}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-aether-primary text-white text-[11px] font-medium hover:bg-aether-primary-hover disabled:opacity-60 transition-colors"
                >
                  {isDownloading ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Download className="w-3.5 h-3.5" />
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
                  <span>Download &amp; <strong>unzip</strong> the file (use the folder, not the <code className="font-mono text-aether-primary">.zip</code>).</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="w-4 h-4 rounded-full bg-white/10 text-[10px] font-bold flex items-center justify-center flex-shrink-0">2</span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span>Paste in a new tab:</span>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(extPageUrl).then(() => {
                          setCopiedUrl(true);
                          setTimeout(() => setCopiedUrl(false), 1800);
                        });
                      }}
                      className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 border border-white/10 font-mono text-[10px] text-white transition-colors"
                      title={`Copy ${extPageUrl}`}
                    >
                      {extPageUrl}
                      {copiedUrl ? (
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
                  <span>Reload this tab to activate.</span>
                </div>
              </div>
            </div>
          )}

          <p className="text-[10px] text-aether-muted text-center">
            No data collected or sent off-device. Only approve websites you trust.
          </p>
        </div>
      </div>
    </div>
  );
};
