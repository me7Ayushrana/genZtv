import React, { useEffect, useRef } from 'react';
import {
  X,
  LayoutTemplate,
  MonitorPlay,
  Code2,
  BookOpenCheck,
  Plus,
  Layers,
} from 'lucide-react';
import {
  WORKSPACE_TEMPLATES,
  type WorkspaceTemplate,
  type WorkspaceTemplateId,
} from '../../utils/templates';

interface TemplatesModalProps {
  /** When true, also offers applying a template directly to the currently empty workspace */
  canApplyToCurrent: boolean;
  onCreateFromTemplate: (templateId: WorkspaceTemplateId) => void;
  onApplyToCurrent?: (templateId: WorkspaceTemplateId) => void;
  onClose: () => void;
}

const getTemplateIcon = (id: WorkspaceTemplateId) => {
  switch (id) {
    case 'lecture-notes':
      return MonitorPlay;
    case 'coding':
      return Code2;
    case 'exam-revision':
      return BookOpenCheck;
  }
};

const LayoutPreview: React.FC<{ preset: WorkspaceTemplate['presetType'] }> = ({ preset }) => {
  if (preset === '1x2') {
    return (
      <div className="grid grid-cols-2 gap-1 w-full h-14 p-1.5 rounded-lg bg-aether-bg/60 border border-aether-border/40">
        <div className="rounded bg-aether-text/[0.08] border border-aether-border/40" />
        <div className="rounded bg-aether-text/[0.08] border border-aether-border/40" />
      </div>
    );
  }
  if (preset === '1+3') {
    return (
      <div className="flex gap-1 w-full h-14 p-1.5 rounded-lg bg-aether-bg/60 border border-aether-border/40">
        <div className="w-[60%] rounded bg-aether-text/[0.08] border border-aether-border/40" />
        <div className="w-[40%] flex flex-col gap-1">
          <div className="flex-1 rounded bg-aether-text/[0.08] border border-aether-border/40" />
          <div className="flex-1 rounded bg-aether-text/[0.08] border border-aether-border/40" />
          <div className="flex-1 rounded bg-aether-text/[0.08] border border-aether-border/40" />
        </div>
      </div>
    );
  }
  return (
    <div className="grid grid-cols-2 grid-rows-2 gap-1 w-full h-14 p-1.5 rounded-lg bg-aether-bg/60 border border-aether-border/40">
      <div className="rounded bg-aether-text/[0.08] border border-aether-border/40" />
      <div className="rounded bg-aether-text/[0.08] border border-aether-border/40" />
      <div className="rounded bg-aether-text/[0.08] border border-aether-border/40" />
      <div className="rounded bg-aether-text/[0.08] border border-aether-border/40" />
    </div>
  );
};

export const TemplatesModal: React.FC<TemplatesModalProps> = ({
  canApplyToCurrent,
  onCreateFromTemplate,
  onApplyToCurrent,
  onClose,
}) => {
  const closeBtnRef = useRef<HTMLButtonElement>(null);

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

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="templates-modal-title"
        className="w-full max-w-2xl bg-aether-surface border border-aether-border/50 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-aether-border/30 flex items-center justify-between flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-aether-text/[0.07] border border-aether-border/50 flex items-center justify-center flex-shrink-0">
              <LayoutTemplate className="w-4 h-4 text-aether-text" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2 id="templates-modal-title" className="text-sm font-semibold text-aether-text truncate">
                Workspace Templates
              </h2>
              <p className="text-[11px] text-aether-muted truncate">
                Start fast with a ready-made study or coding layout.
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close templates dialog"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {WORKSPACE_TEMPLATES.map((template) => {
            const Icon = getTemplateIcon(template.id);
            return (
              <div
                key={template.id}
                className="flex flex-col gap-3 p-4 rounded-xl bg-aether-bg/35 border border-aether-border/40 hover:border-aether-border/80 transition-colors"
              >
                <LayoutPreview preset={template.presetType} />

                <div className="flex-1 space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-semibold text-aether-text flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 text-aether-muted flex-shrink-0" aria-hidden="true" />
                      <span>{template.name}</span>
                    </h3>
                    <span className="text-[10px] font-mono text-aether-muted">{template.presetType}</span>
                  </div>
                  <p className="text-[11px] text-aether-muted leading-relaxed">
                    {template.shortDesc}
                  </p>
                  <ul className="pt-1.5 space-y-1">
                    {template.tiles.map((t, i) => (
                      <li key={i} className="text-[10px] text-aether-muted/90 flex items-center gap-1.5">
                        <span className="w-1 h-1 rounded-full bg-aether-muted/60 flex-shrink-0" />
                        <span className="truncate">{t.title}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="flex flex-col gap-1.5 pt-2 border-t border-aether-border/30">
                  {canApplyToCurrent && onApplyToCurrent && (
                    <button
                      type="button"
                      onClick={() => onApplyToCurrent(template.id)}
                      className="w-full min-h-[34px] px-3 py-1.5 rounded-lg bg-aether-text text-aether-bg hover:opacity-90 text-[11px] font-medium flex items-center justify-center gap-1.5 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                    >
                      <Layers className="w-3 h-3" aria-hidden="true" /> Use Here
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onCreateFromTemplate(template.id)}
                    className={`w-full min-h-[34px] px-3 py-1.5 rounded-lg text-[11px] font-medium flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                      canApplyToCurrent
                        ? 'bg-transparent border border-aether-border/60 text-aether-text hover:bg-aether-text/[0.06]'
                        : 'bg-aether-primary hover:bg-aether-primary-hover text-white'
                    }`}
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" /> New Workspace
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
