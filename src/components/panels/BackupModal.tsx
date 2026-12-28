import React, { useEffect, useRef, useState } from 'react';
import {
  X,
  Download,
  Upload,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  FileJson,
  HardDrive,
} from 'lucide-react';
import {
  type BackupSummary,
  type BackupValidationResult,
  getCurrentProfileSummary,
  downloadProfileBackup,
  parseAndValidateBackup,
  applyProfileBackup,
  formatBytes,
} from '../../utils/backup';
import { suppressDistractionFor } from '../../utils/focusSuppress';

interface BackupModalProps {
  profileId: string;
  profileName: string;
  profileCreatedAt: number;
  isFocusLocked: boolean;
  onRestored: (viewMode: 'landing' | 'dashboard') => void;
  onClose: () => void;
}

const formatDateTime = (ts: number) => {
  try {
    return new Date(ts).toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
  } catch {
    return 'Unknown date';
  }
};

export const BackupModal: React.FC<BackupModalProps> = ({
  profileId,
  profileName,
  profileCreatedAt,
  isFocusLocked,
  onRestored,
  onClose,
}) => {
  const [currentSummary, setCurrentSummary] = useState<BackupSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);

  const [isExporting, setIsExporting] = useState(false);
  const [exportStatus, setExportStatus] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);

  const [isValidating, setIsValidating] = useState(false);
  const [validation, setValidation] = useState<BackupValidationResult | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string>('');
  const [confirmOverwrite, setConfirmOverwrite] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [restoreStatus, setRestoreStatus] = useState<{ kind: 'ok' | 'err'; msg: string } | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    let active = true;
    setLoadingSummary(true);
    getCurrentProfileSummary(profileId, profileName)
      .then((summary) => {
        if (active) setCurrentSummary(summary);
      })
      .catch(() => {
        if (active) setCurrentSummary(null);
      })
      .finally(() => {
        if (active) setLoadingSummary(false);
      });
    return () => {
      active = false;
    };
  }, [profileId, profileName]);

  useEffect(() => {
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const handleExport = async () => {
    suppressDistractionFor(8000);
    setExportStatus(null);
    setIsExporting(true);
    try {
      const result = await downloadProfileBackup(profileId, profileName, profileCreatedAt);
      setExportStatus({
        kind: 'ok',
        msg: `Saved "${result.fileName}" (${formatBytes(result.byteSize)}, ${result.summary.workspaceCount} workspace(s), ${result.summary.fileCount} file(s)).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to export backup.';
      setExportStatus({ kind: 'err', msg });
    } finally {
      setIsExporting(false);
    }
  };

  const handleFileChosen = async (file: File | null | undefined) => {
    if (!file) return;
    setRestoreStatus(null);
    setConfirmOverwrite(false);
    setSelectedFileName(file.name);
    setValidation(null);
    setIsValidating(true);
    try {
      const result = await parseAndValidateBackup(file);
      setValidation(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not validate backup file.';
      setValidation({ ok: false, errors: [msg], warnings: [] });
    } finally {
      setIsValidating(false);
    }
  };

  const handleRestore = async () => {
    if (!validation?.ok || !validation.backup || !confirmOverwrite || isFocusLocked) return;
    setRestoreStatus(null);
    setIsRestoring(true);
    try {
      const { viewMode } = await applyProfileBackup(profileId, validation.backup);
      setRestoreStatus({
        kind: 'ok',
        msg: 'Backup restored cleanly. Your workspaces, settings, and local files are updated.',
      });
      const updatedSummary = await getCurrentProfileSummary(profileId, profileName);
      setCurrentSummary(updatedSummary);
      setValidation(null);
      setSelectedFileName('');
      setConfirmOverwrite(false);
      onRestored(viewMode);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to restore backup.';
      setRestoreStatus({ kind: 'err', msg });
    } finally {
      setIsRestoring(false);
    }
  };

  const clearSelectedFile = () => {
    setValidation(null);
    setSelectedFileName('');
    setConfirmOverwrite(false);
    setRestoreStatus(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="backup-modal-title"
        className="w-full max-w-xl bg-aether-surface border border-aether-border/40 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-aether-border/20 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-aether-primary/15 border border-aether-primary/30 flex items-center justify-center flex-shrink-0">
              <HardDrive className="w-4 h-4 text-aether-primary" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="backup-modal-title" className="text-sm font-bold text-aether-text truncate">
                Backup &amp; Restore
              </h2>
              <p className="text-[11px] text-aether-muted truncate">
                Full export/import for profile <strong className="text-aether-text">{profileName}</strong>
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close backup dialog"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto flex flex-col gap-5">
          {/* Privacy Assurance */}
          <div className="flex items-start gap-2.5 p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-xs text-emerald-200">
            <ShieldCheck className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              Backups include your workspaces, tiles, notes, themes, focus stats, bookmarks, and all local IndexedDB files.{' '}
              <strong>PIN hashes and login tokens are never exported or imported.</strong>
            </p>
          </div>

          {/* EXPORT SECTION */}
          <section aria-labelledby="backup-export-heading" className="p-4 rounded-xl bg-black/20 border border-aether-border/25 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 id="backup-export-heading" className="text-xs font-bold uppercase tracking-wider text-aether-text">
                Export Backup
              </h3>
              {currentSummary && (
                <span className="text-[10px] font-mono text-aether-muted">
                  Local files: {formatBytes(currentSummary.totalFileBytes)}
                </span>
              )}
            </div>

            {loadingSummary ? (
              <div className="flex items-center gap-2 text-xs text-aether-muted py-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Counting profile data…
              </div>
            ) : currentSummary ? (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                {[
                  ['Workspaces', currentSummary.workspaceCount],
                  ['Tiles / Notes', `${currentSummary.tileCount} / ${currentSummary.noteCount}`],
                  ['Sessions', currentSummary.focusSessionCount],
                  ['Local Files', currentSummary.fileCount],
                ].map(([label, val]) => (
                  <div key={label} className="rounded-lg bg-aether-surface/60 border border-aether-border/20 px-2.5 py-2">
                    <div className="text-[10px] text-aether-muted uppercase tracking-wide">{label}</div>
                    <div className="text-sm font-bold font-mono text-aether-text mt-0.5">{val}</div>
                  </div>
                ))}
              </div>
            ) : null}

            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting}
              className="w-full min-h-[42px] px-4 py-2.5 rounded-lg bg-aether-primary hover:bg-aether-primary-hover disabled:opacity-60 text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary focus-visible:ring-offset-2 focus-visible:ring-offset-aether-surface"
            >
              {isExporting ? (
                <><Loader2 className="w-4 h-4 animate-spin" /> Exporting Backup…</>
              ) : (
                <><Download className="w-4 h-4" /> Export Full Backup (.json)</>
              )}
            </button>

            {exportStatus && (
              <div
                role="status"
                className={`flex items-start gap-2 text-xs p-2.5 rounded-lg border ${
                  exportStatus.kind === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                    : 'bg-red-500/10 border-red-500/25 text-red-200'
                }`}
              >
                {exportStatus.kind === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                )}
                <span className="break-all leading-relaxed">{exportStatus.msg}</span>
              </div>
            )}
          </section>

          {/* IMPORT SECTION */}
          <section aria-labelledby="backup-import-heading" className="p-4 rounded-xl bg-black/20 border border-aether-border/25 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2">
              <h3 id="backup-import-heading" className="text-xs font-bold uppercase tracking-wider text-aether-text">
                Import &amp; Restore
              </h3>
              {isFocusLocked && (
                <span className="text-[10px] font-medium text-amber-300">
                  Locked during focus session
                </span>
              )}
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              className="sr-only"
              id="backup-file-input"
              disabled={isFocusLocked || isRestoring}
              onChange={(e) => handleFileChosen(e.target.files?.[0])}
            />

            <div
              onDragOver={(e) => {
                if (isFocusLocked) return;
                e.preventDefault();
                setIsDragOver(true);
              }}
              onDragLeave={() => setIsDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsDragOver(false);
                if (isFocusLocked) return;
                handleFileChosen(e.dataTransfer.files?.[0]);
              }}
              className={`border border-dashed rounded-lg p-4 text-center transition-colors ${
                isDragOver
                  ? 'border-aether-primary bg-aether-primary/10'
                  : 'border-aether-border/50 bg-aether-surface/30'
              }`}
            >
              <FileJson className="w-6 h-6 text-aether-muted mx-auto mb-1.5" aria-hidden="true" />
              <p className="text-xs text-aether-muted mb-2.5">
                {selectedFileName ? (
                  <>Selected: <strong className="text-aether-text break-all">{selectedFileName}</strong></>
                ) : (
                  'Drop a genZtv .json backup here, or choose a file to preview.'
                )}
              </p>
              <div className="flex items-center justify-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={isFocusLocked || isRestoring}
                  onClick={() => {
                    suppressDistractionFor(8000);
                    fileInputRef.current?.click();
                  }}
                  className="min-h-[38px] px-3.5 py-2 rounded-lg bg-aether-text/[0.08] hover:bg-aether-text/[0.14] border border-aether-border/40 text-xs font-semibold text-aether-text flex items-center gap-1.5 transition-colors disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                >
                  <Upload className="w-3.5 h-3.5" /> Choose Backup File
                </button>
                {selectedFileName && (
                  <button
                    type="button"
                    onClick={clearSelectedFile}
                    className="min-h-[38px] px-3 py-2 rounded-lg text-xs text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {isValidating && (
              <div className="flex items-center gap-2 text-xs text-aether-muted">
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Validating backup structure &amp; files…
              </div>
            )}

            {/* Validation Errors */}
            {validation && !validation.ok && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200 flex flex-col gap-1.5"
              >
                <div className="font-bold flex items-center gap-1.5 text-red-300">
                  <AlertTriangle className="w-4 h-4 flex-shrink-0" /> Backup validation failed
                </div>
                <ul className="list-disc pl-5 space-y-0.5">
                  {validation.errors.map((err, i) => (
                    <li key={i}>{err}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* Validation Preview + Confirmation */}
            {validation?.ok && validation.preview && (
              <div className="p-3.5 rounded-lg bg-aether-surface/70 border border-aether-primary/35 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-xs font-bold text-aether-text flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Valid Backup Preview
                  </span>
                  <span className="text-[10px] font-mono text-aether-muted">
                    {formatDateTime(validation.preview.exportedAt)}
                  </span>
                </div>

                <div className="text-xs text-aether-muted">
                  From profile: <strong className="text-aether-text">{validation.preview.profileName}</strong>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                  <div className="rounded bg-black/25 px-2.5 py-1.5 border border-aether-border/15">
                    <span className="text-aether-muted">Workspaces:</span>{' '}
                    <strong className="text-aether-text font-mono">{validation.preview.workspaceCount}</strong>
                  </div>
                  <div className="rounded bg-black/25 px-2.5 py-1.5 border border-aether-border/15">
                    <span className="text-aether-muted">Tiles:</span>{' '}
                    <strong className="text-aether-text font-mono">{validation.preview.tileCount}</strong>
                  </div>
                  <div className="rounded bg-black/25 px-2.5 py-1.5 border border-aether-border/15">
                    <span className="text-aether-muted">Notes:</span>{' '}
                    <strong className="text-aether-text font-mono">{validation.preview.noteCount}</strong>
                  </div>
                  <div className="rounded bg-black/25 px-2.5 py-1.5 border border-aether-border/15">
                    <span className="text-aether-muted">Sessions:</span>{' '}
                    <strong className="text-aether-text font-mono">{validation.preview.focusSessionCount}</strong>
                  </div>
                  <div className="rounded bg-black/25 px-2.5 py-1.5 border border-aether-border/15">
                    <span className="text-aether-muted">Bookmarks:</span>{' '}
                    <strong className="text-aether-text font-mono">{validation.preview.bookmarkCount}</strong>
                  </div>
                  <div className="rounded bg-black/25 px-2.5 py-1.5 border border-aether-border/15">
                    <span className="text-aether-muted">Files:</span>{' '}
                    <strong className="text-aether-text font-mono">
                      {validation.preview.fileCount} ({formatBytes(validation.preview.totalFileBytes)})
                    </strong>
                  </div>
                </div>

                {validation.warnings.length > 0 && (
                  <div className="p-2.5 rounded bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 space-y-1">
                    {validation.warnings.map((w, i) => (
                      <p key={i} className="flex items-start gap-1.5">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-400 flex-shrink-0 mt-0.5" />
                        <span>{w}</span>
                      </p>
                    ))}
                  </div>
                )}

                <label className="flex items-start gap-2.5 text-xs text-aether-text cursor-pointer select-none p-2 rounded-lg bg-amber-500/10 border border-amber-500/25">
                  <input
                    type="checkbox"
                    checked={confirmOverwrite}
                    onChange={(e) => setConfirmOverwrite(e.target.checked)}
                    className="mt-0.5 accent-red-500 w-4 h-4 flex-shrink-0"
                  />
                  <span className="leading-relaxed">
                    I confirm overwriting <strong>{profileName}</strong>&rsquo;s current workspaces, stats, themes, and local files with this backup. My PIN will stay unchanged.
                  </span>
                </label>

                <button
                  type="button"
                  disabled={!confirmOverwrite || isRestoring || isFocusLocked}
                  onClick={handleRestore}
                  className="w-full min-h-[42px] px-4 py-2.5 rounded-lg bg-red-600 hover:bg-red-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold flex items-center justify-center gap-2 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-400"
                >
                  {isRestoring ? (
                    <><Loader2 className="w-4 h-4 animate-spin" /> Restoring Backup…</>
                  ) : (
                    'Overwrite & Restore Backup'
                  )}
                </button>
              </div>
            )}

            {restoreStatus && (
              <div
                role="status"
                className={`flex items-start gap-2 text-xs p-2.5 rounded-lg border ${
                  restoreStatus.kind === 'ok'
                    ? 'bg-emerald-500/10 border-emerald-500/25 text-emerald-200'
                    : 'bg-red-500/10 border-red-500/25 text-red-200'
                }`}
              >
                {restoreStatus.kind === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 flex-shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0 mt-0.5" />
                )}
                <span>{restoreStatus.msg}</span>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
