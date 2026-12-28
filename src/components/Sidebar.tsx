import React, { useState } from 'react';
import { useWorkspaceStore } from '../store/useWorkspace';
import { useProductivityStore } from '../store/useProductivity';
import type { TileType } from '../types';
import { 
  Folder, Plus, Trash2, Film, FileText, Globe, 
  Image, Music, ChevronLeft, ChevronRight, Lock, LayoutTemplate, Code2
} from 'lucide-react';

interface SidebarProps {
  isOpen: boolean;
  onToggle: () => void;
  onOpenTemplates: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({ isOpen, onToggle, onOpenTemplates }) => {
  const { 
    workspaces, 
    activeWorkspaceId, 
    setActiveWorkspace, 
    createWorkspace, 
    deleteWorkspace,
    addTile
  } = useWorkspaceStore();
  const pomodoro = useProductivityStore((state) => state.pomodoro);
  const isFocusLocked = pomodoro.isActive && pomodoro.type === 'focus';

  const [newWSName, setNewWSName] = useState('');

  const handleCreateWorkspace = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWSName.trim()) return;
    createWorkspace(newWSName.trim());
    setNewWSName('');
  };

  const contentTypes: { type: TileType; label: string; icon: any; desc: string }[] = [
    { type: 'video', label: 'YouTube', icon: Film, desc: 'Embed a YouTube video' },
    { type: 'pdf', label: 'PDF Document', icon: FileText, desc: 'Open a local PDF or URL' },
    { type: 'note', label: 'Notes', icon: FileText, desc: 'Rich-text document editor' },
    { type: 'code', label: 'Code', icon: Code2, desc: 'Monaco editor & runner' },
    { type: 'image', label: 'Image', icon: Image, desc: 'Upload or link an image' },
    { type: 'website', label: 'Website', icon: Globe, desc: 'Embed a webpage' },
    { type: 'local_video', label: 'Local Video', icon: Film, desc: 'Play MP4 or WebM files' },
    { type: 'local_audio', label: 'Local Audio', icon: Music, desc: 'Audio player with waveform' },
    { type: 'file', label: 'File Viewer', icon: FileText, desc: 'PDF, CSV, code, or markdown' },
  ];

  return (
    <div 
      className={`h-full flex flex-col glass-panel border-r border-aether-border/50 transition-all duration-300 relative select-none flex-shrink-0 ${
        isOpen ? 'w-60' : 'w-14'
      }`}
    >
      {/* Collapse/Expand Toggle Handle Button */}
      <button
        onClick={onToggle}
        className="absolute -right-3 top-16 w-6 h-6 rounded-full bg-aether-surface border border-aether-border/70 flex items-center justify-center text-aether-muted hover:text-aether-text shadow-md transition-colors z-50 cursor-pointer"
        title={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
      >
        {isOpen ? <ChevronLeft className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
      </button>

      {/* Sidebar Header */}
      <div className={`px-4 py-3.5 border-b border-aether-border/40 flex items-center flex-shrink-0 ${isOpen ? 'justify-between' : 'justify-center'}`}>
        {isOpen ? (
          <>
            <span className="text-[10px] font-semibold text-aether-muted tracking-[0.12em] uppercase">Workspaces</span>
            <span className="text-[10px] text-aether-muted/70 font-mono tabular-nums">{workspaces.length}</span>
          </>
        ) : (
          <Folder className="w-4 h-4 text-aether-muted" />
        )}
      </div>

      {/* Workspaces List Navigation */}
      <div className="flex-1 min-h-0 overflow-y-auto px-2.5 py-3 space-y-1 scrollbar-thin">
        {workspaces.map((ws) => {
          const isActive = ws.id === activeWorkspaceId;
          return (
            <div
              key={ws.id}
              onClick={() => setActiveWorkspace(ws.id)}
              className={`group relative flex items-center justify-between px-2.5 py-2 rounded-md cursor-pointer transition-colors ${
                isActive 
                  ? 'bg-aether-text/[0.08] text-aether-text' 
                  : 'hover:bg-aether-text/[0.04] text-aether-muted hover:text-aether-text'
              }`}
            >
              {isActive && (
                <span className="absolute left-0 top-1.5 bottom-1.5 w-[2px] rounded-full bg-aether-primary" />
              )}
              <div className={`flex items-center gap-2.5 min-w-0 ${!isOpen ? 'mx-auto' : ''}`}>
                <Folder className={`w-3.5 h-3.5 flex-shrink-0 ${isActive ? 'text-aether-text' : 'text-aether-muted/75'}`} />
                {isOpen && <span className={`text-xs truncate ${isActive ? 'font-medium' : 'font-normal'}`}>{ws.name}</span>}
              </div>

              {isOpen && workspaces.length > 1 && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (confirm("Are you sure you want to delete this workspace layout?")) {
                      deleteWorkspace(ws.id);
                    }
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-aether-text/[0.08] text-aether-muted hover:text-red-400 transition-all"
                  title="Delete Workspace"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}

        {/* Create Workspace Panel Form & Templates Trigger */}
        {isOpen ? (
          <div className="mt-3 pt-3 border-t border-aether-border/40 space-y-2">
            <form onSubmit={handleCreateWorkspace}>
              <div className="relative">
                <input
                  type="text"
                  required
                  maxLength={30}
                  placeholder="New workspace..."
                  value={newWSName}
                  onChange={(e) => setNewWSName(e.target.value)}
                  className="w-full pl-2.5 pr-8 py-1.5 text-xs rounded-md bg-aether-bg/50 border border-aether-border/50 text-aether-text placeholder-aether-muted/70 focus:outline-none focus:border-aether-text/40 transition-colors"
                />
                <button
                  type="submit"
                  aria-label="Create workspace"
                  className="absolute right-1 top-1 p-1 hover:bg-aether-text/[0.08] text-aether-muted hover:text-aether-text rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                  title="Create workspace"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </form>
            <button
              type="button"
              onClick={() => {
                if (!isFocusLocked) onOpenTemplates();
              }}
              disabled={isFocusLocked}
              className={`w-full px-2.5 py-1.5 rounded-md border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                isFocusLocked
                  ? 'border-aether-border/30 text-aether-muted/35 cursor-not-allowed'
                  : 'border-aether-border/50 text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]'
              }`}
              title={isFocusLocked ? 'Locked during focus session' : 'Browse workspace templates'}
            >
              <LayoutTemplate className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Templates</span>
            </button>
          </div>
        ) : (
          <div className="mt-2 pt-2 border-t border-aether-border/40 flex justify-center">
            <button
              type="button"
              onClick={() => {
                if (!isFocusLocked) onOpenTemplates();
              }}
              disabled={isFocusLocked}
              aria-label="Workspace templates"
              title={isFocusLocked ? 'Locked during focus session' : 'Workspace templates'}
              className={`p-2 rounded-md transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                isFocusLocked
                  ? 'text-aether-muted/30 cursor-not-allowed'
                  : 'text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]'
              }`}
            >
              <LayoutTemplate className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {/* Bottom Area: Add Tiles Catalog (Scrollable, monochrome icons, never clipped) */}
      <div className="flex-shrink-0 max-h-[54%] overflow-y-auto scrollbar-thin p-2.5 border-t border-aether-border/40 bg-aether-bg/20">
        {isOpen ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-[10px] font-semibold text-aether-muted tracking-[0.12em] uppercase px-2 pt-1 pb-0.5 flex items-center justify-between">
              <span>Add Content</span>
              {isFocusLocked && (
                <span className="text-[9px] text-aether-primary flex items-center gap-1 normal-case tracking-normal font-medium">
                  <Lock className="w-2.5 h-2.5" /> Locked
                </span>
              )}
            </span>
            <div className="flex flex-col gap-0.5">
              {contentTypes.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.type}
                    onClick={() => {
                      if (!isFocusLocked) addTile(item.type);
                    }}
                    disabled={isFocusLocked}
                    title={isFocusLocked ? 'Locked during focus session' : item.desc}
                    className={`group w-full flex items-center gap-2.5 px-2.5 py-2 rounded-md text-left text-xs transition-colors ${
                      isFocusLocked
                        ? 'text-aether-muted/35 cursor-not-allowed'
                        : 'text-aether-text/85 hover:text-aether-text hover:bg-aether-text/[0.06]'
                    }`}
                  >
                    <Icon
                      className={`w-3.5 h-3.5 flex-shrink-0 transition-colors ${
                        isFocusLocked
                          ? 'text-aether-muted/35'
                          : 'text-aether-muted group-hover:text-aether-text'
                      }`}
                    />
                    <span className="font-normal truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1">
            {contentTypes.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.type}
                  onClick={() => {
                    if (!isFocusLocked) addTile(item.type);
                  }}
                  disabled={isFocusLocked}
                  className={`p-2 rounded-md transition-colors ${
                    isFocusLocked
                      ? 'text-aether-muted/30 cursor-not-allowed'
                      : 'hover:bg-aether-text/[0.06] text-aether-muted hover:text-aether-text'
                  }`}
                  title={isFocusLocked ? 'Locked during focus session' : `Add ${item.label}`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        )}
      </div>

    </div>
  );
};
