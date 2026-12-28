import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Search,
  Folder,
  Film,
  FileText,
  Globe,
  Image as ImageIcon,
  Music,
  File,
  LayoutTemplate,
  Timer,
  SlidersHorizontal,
  BarChart2,
  Sparkles,
  HardDrive,
  Puzzle,
  Sun,
  Maximize2,
  Undo2,
  Plus,
  X,
  CornerDownLeft,
  Brain,
  Code2,
} from 'lucide-react';
import { useWorkspaceStore } from '../../store/useWorkspace';
import { useProductivityStore } from '../../store/useProductivity';
import { useThemeStore } from '../../store/useTheme';
import type { TileType } from '../../types';
import { dispatchFocusTile } from '../../utils/videoSync';

type ItemCategory = 'Action' | 'Workspace' | 'Tile' | 'File';

interface PaletteItem {
  id: string;
  category: ItemCategory;
  title: string;
  subtitle: string;
  keywords: string;
  icon: React.ComponentType<{ className?: string }>;
  disabled?: boolean;
  onSelect: () => void;
}

interface CommandPaletteProps {
  isFocusLocked: boolean;
  onOpenTemplates: () => void;
  onOpenAtmosphere: () => void;
  onOpenPomodoro: () => void;
  onOpenStats: () => void;
  onOpenFlashcards: () => void;
  onOpenForge: () => void;
  onOpenBackup: () => void;
  onOpenExtension: () => void;
  onToggleFullscreen: () => void;
  onClose: () => void;
}

const stripHtmlSnippet = (raw: string | undefined): string => {
  if (!raw) return '';
  return raw
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
};

const getTileIcon = (type: TileType) => {
  switch (type) {
    case 'video':
    case 'local_video':
      return Film;
    case 'website':
      return Globe;
    case 'image':
      return ImageIcon;
    case 'local_audio':
      return Music;
    case 'file':
    case 'pdf':
      return File;
    case 'code':
      return Code2;
    default:
      return FileText;
  }
};

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  isFocusLocked,
  onOpenTemplates,
  onOpenAtmosphere,
  onOpenPomodoro,
  onOpenStats,
  onOpenFlashcards,
  onOpenForge,
  onOpenBackup,
  onOpenExtension,
  onToggleFullscreen,
  onClose,
}) => {
  const {
    workspaces,
    activeWorkspaceId,
    setActiveWorkspace,
    createWorkspace,
    addTile,
    recentlyClosedTiles = [],
    undoLastClosedTile,
    updateTileSettings,
  } = useWorkspaceStore();
  const { activeThemeId, setActiveTheme, themes } = useThemeStore();
  const pausePomodoro = useProductivityStore((s) => s.pausePomodoro);
  void pausePomodoro;

  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const toggleLightDark = () => {
    const active = themes.find((t) => t.id === activeThemeId) || themes[0];
    const isLight =
      active.id === 'clean-light' ||
      active.colors.bg.toLowerCase() === '#ffffff' ||
      active.colors.bg.toLowerCase() === '#fafafa';
    setActiveTheme(isLight ? 'neon-dark' : 'clean-light');
  };

  const allItems = useMemo<PaletteItem[]>(() => {
    const items: PaletteItem[] = [
      {
        id: 'act-templates',
        category: 'Action',
        title: 'Open Workspace Templates',
        subtitle: 'Lecture + Notes, Coding, Exam Revision',
        keywords: 'template layout start new lecture coding exam',
        icon: LayoutTemplate,
        disabled: isFocusLocked,
        onSelect: () => onOpenTemplates(),
      },
      {
        id: 'act-new-ws',
        category: 'Action',
        title: 'Create Blank Workspace',
        subtitle: 'Start a fresh empty workspace',
        keywords: 'new workspace create blank',
        icon: Plus,
        disabled: isFocusLocked,
        onSelect: () => createWorkspace(`Workspace ${workspaces.length + 1}`),
      },
      {
        id: 'act-atmosphere',
        category: 'Action',
        title: 'Open Atmosphere',
        subtitle: 'Background video, image, brightness, and ambient audio',
        keywords: 'background video image music audio brightness mood',
        icon: SlidersHorizontal,
        onSelect: () => onOpenAtmosphere(),
      },
      {
        id: 'act-pomodoro',
        category: 'Action',
        title: 'Open Focus Timer',
        subtitle: 'Start a Pomodoro session, task, or site blocker',
        keywords: 'focus timer pomodoro blocker session task',
        icon: Timer,
        onSelect: () => onOpenPomodoro(),
      },
      {
        id: 'act-stats',
        category: 'Action',
        title: 'Open Statistics & Weekly Report',
        subtitle: 'Daily goals, streak, distractions, and session history',
        keywords: 'stats analytics report streak goal distractions',
        icon: BarChart2,
        onSelect: () => onOpenStats(),
      },
      {
        id: 'act-flashcards',
        category: 'Action',
        title: 'Open Flashcards & Spaced Repetition',
        subtitle: 'Review due cards or generate drafts from notes and PDFs',
        keywords: 'flashcards revision quiz ai sm2 spaced repetition cards',
        icon: Brain,
        onSelect: () => onOpenFlashcards(),
      },
      {
        id: 'act-forge',
        category: 'Action',
        title: 'Open Theme Forge',
        subtitle: 'Customize colors, blur, typography, and CSS',
        keywords: 'theme style colors customize css forge',
        icon: Sparkles,
        onSelect: () => onOpenForge(),
      },
      {
        id: 'act-backup',
        category: 'Action',
        title: 'Backup & Restore',
        subtitle: 'Export or import profile data and local files',
        keywords: 'backup export import restore json data',
        icon: HardDrive,
        onSelect: () => onOpenBackup(),
      },
      {
        id: 'act-extension',
        category: 'Action',
        title: 'Browser Extension',
        subtitle: 'Site embedding and Focus Site Blocker setup',
        keywords: 'extension chrome brave edge blocker embed',
        icon: Puzzle,
        onSelect: () => onOpenExtension(),
      },
      {
        id: 'act-theme',
        category: 'Action',
        title: 'Toggle Light / Dark Theme',
        subtitle: 'Switch between dark and light mode',
        keywords: 'dark light mode theme toggle',
        icon: Sun,
        onSelect: () => toggleLightDark(),
      },
      {
        id: 'act-fullscreen',
        category: 'Action',
        title: 'Toggle Fullscreen',
        subtitle: 'Shortcut: F',
        keywords: 'fullscreen focus mode maximize',
        icon: Maximize2,
        onSelect: () => onToggleFullscreen(),
      },
    ];

    if (recentlyClosedTiles.length > 0) {
      items.push({
        id: 'act-undo-close',
        category: 'Action',
        title: `Restore Closed Tile: ${recentlyClosedTiles[0].tile.title}`,
        subtitle: `Shortcut: Ctrl/Cmd+Z (${recentlyClosedTiles.length} available)`,
        keywords: 'undo restore closed tile reopen',
        icon: Undo2,
        disabled: isFocusLocked,
        onSelect: () => {
          const restoredId = undoLastClosedTile();
          if (restoredId) dispatchFocusTile({ tileId: restoredId });
        },
      });
    }

    const tileQuickAdds: Array<{ type: TileType; label: string; desc: string }> = [
      { type: 'video', label: 'Add YouTube Video Tile', desc: 'Watch and take timestamped notes' },
      { type: 'note', label: 'Add Notes Tile', desc: 'WordDeck rich-text editor' },
      { type: 'code', label: 'Add Code Tile', desc: 'Monaco editor with 25 languages & HTML/CSS/JS sandbox' },
      { type: 'pdf', label: 'Add PDF Document Tile', desc: 'Open a PDF URL or local file' },
      { type: 'website', label: 'Add Website Tile', desc: 'Embed a webpage or docs' },
      { type: 'file', label: 'Add File Viewer Tile', desc: 'Upload CSV, PDF, code, or markdown' },
      { type: 'image', label: 'Add Image Tile', desc: 'Upload or link an image' },
      { type: 'local_video', label: 'Add Local Video Tile', desc: 'Play MP4/WebM from device' },
      { type: 'local_audio', label: 'Add Local Audio Tile', desc: 'Play local audio files' },
    ];

    for (const q of tileQuickAdds) {
      items.push({
        id: `act-add-${q.type}`,
        category: 'Action',
        title: q.label,
        subtitle: q.desc,
        keywords: `add new create tile ${q.type} ${q.label}`,
        icon: getTileIcon(q.type),
        disabled: isFocusLocked,
        onSelect: () => addTile(q.type),
      });
    }

    // Workspaces
    for (const ws of workspaces) {
      items.push({
        id: `ws-${ws.id}`,
        category: 'Workspace',
        title: ws.name,
        subtitle: `${ws.tiles.length} tile(s)${ws.id === activeWorkspaceId ? ' • Active' : ''}`,
        keywords: `workspace ${ws.name} ${ws.presetType}`,
        icon: Folder,
        onSelect: () => setActiveWorkspace(ws.id),
      });
    }

    // Tiles & Notes content across all workspaces
    for (const ws of workspaces) {
      for (const tile of ws.tiles) {
        const notePreview =
          tile.type === 'note' ? stripHtmlSnippet(tile.settings.noteContent).slice(0, 120) : '';
        items.push({
          id: `tile-${ws.id}-${tile.id}`,
          category: 'Tile',
          title: tile.title,
          subtitle: notePreview ? `${ws.name} • ${notePreview}` : `${ws.name} • ${tile.type}`,
          keywords: `${tile.title} ${tile.type} ${ws.name} ${tile.contentUrl || ''} ${stripHtmlSnippet(tile.settings.noteContent)}`,
          icon: getTileIcon(tile.type),
          onSelect: () => {
            if (ws.id !== activeWorkspaceId) setActiveWorkspace(ws.id);
            window.setTimeout(() => {
              dispatchFocusTile({ tileId: tile.id, workspaceId: ws.id });
            }, ws.id !== activeWorkspaceId ? 60 : 0);
          },
        });

        // Uploaded files inside Interactive File Viewer tiles
        const files = tile.settings.files || [];
        for (const f of files) {
          items.push({
            id: `file-${ws.id}-${tile.id}-${f.id}`,
            category: 'File',
            title: f.name,
            subtitle: `${ws.name} • ${tile.title}`,
            keywords: `file ${f.name} ${f.type || ''} ${ws.name} ${tile.title}`,
            icon: File,
            onSelect: () => {
              if (ws.id !== activeWorkspaceId) setActiveWorkspace(ws.id);
              window.setTimeout(() => {
                updateTileSettings(tile.id, { activeFileId: f.id });
                dispatchFocusTile({ tileId: tile.id, workspaceId: ws.id, fileId: f.id });
              }, ws.id !== activeWorkspaceId ? 60 : 0);
            },
          });
        }
        // Code files inside Code Editor tiles
        const codeFiles = tile.settings.codeFiles || [];
        for (const cf of codeFiles) {
          items.push({
            id: `codefile-${ws.id}-${tile.id}-${cf.id}`,
            category: 'File',
            title: cf.name,
            subtitle: `${ws.name} • ${tile.title}`,
            keywords: `code file ${cf.name} ${cf.language || ''} ${ws.name} ${tile.title}`,
            icon: Code2,
            onSelect: () => {
              if (ws.id !== activeWorkspaceId) setActiveWorkspace(ws.id);
              window.setTimeout(() => {
                updateTileSettings(tile.id, { activeCodeFileId: cf.id });
                dispatchFocusTile({ tileId: tile.id, workspaceId: ws.id, fileId: cf.id });
              }, ws.id !== activeWorkspaceId ? 60 : 0);
            },
          });
        }
      }
    }

    return items;
  }, [
    workspaces,
    activeWorkspaceId,
    isFocusLocked,
    recentlyClosedTiles,
    activeThemeId,
    themes,
  ]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems.slice(0, 30);

    const scored: Array<{ item: PaletteItem; score: number }> = [];
    for (const item of allItems) {
      const titleLower = item.title.toLowerCase();
      const kwLower = item.keywords.toLowerCase();
      if (titleLower.startsWith(q)) {
        scored.push({ item, score: 3 });
      } else if (titleLower.includes(q)) {
        scored.push({ item, score: 2 });
      } else if (kwLower.includes(q) || item.subtitle.toLowerCase().includes(q)) {
        scored.push({ item, score: 1 });
      }
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 40).map((s) => s.item);
  }, [allItems, query]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const activeEl = listRef.current?.querySelector(`[data-idx="${selectedIndex}"]`) as HTMLElement | null;
    activeEl?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const executeItem = (item: PaletteItem | undefined) => {
    if (!item || item.disabled) return;
    onClose();
    item.onSelect();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (filtered.length > 0 ? (prev + 1) % filtered.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) =>
        filtered.length > 0 ? (prev - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === 'Enter') {
      e.preventDefault();
      executeItem(filtered[selectedIndex]);
    }
  };

  const activeItem = filtered[selectedIndex];

  return (
    <div
      className="fixed inset-0 z-[140] bg-black/70 backdrop-blur-sm flex items-start justify-center pt-[12vh] px-3 sm:px-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search commands, workspaces, tiles, and files"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-xl bg-aether-surface border border-aether-border/60 rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[70vh]"
      >
        {/* Search Input */}
        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-aether-border/40">
          <Search className="w-4 h-4 text-aether-muted flex-shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="command-palette-list"
            aria-activedescendant={activeItem ? `cmd-opt-${activeItem.id}` : undefined}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Search actions, workspaces, tiles, notes, and files..."
            className="flex-1 min-w-0 bg-transparent text-sm text-aether-text placeholder-aether-muted/70 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="p-1 rounded text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          )}
          <kbd className="hidden sm:inline-block px-1.5 py-0.5 rounded bg-aether-text/[0.06] border border-aether-border/40 text-[10px] font-mono text-aether-muted">
            Esc
          </kbd>
        </div>

        {/* Results */}
        <div
          id="command-palette-list"
          ref={listRef}
          role="listbox"
          className="flex-1 overflow-y-auto scrollbar-thin p-2 space-y-0.5"
        >
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-aether-muted">
              No matches for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === selectedIndex;
              return (
                <button
                  key={item.id}
                  id={`cmd-opt-${item.id}`}
                  data-idx={idx}
                  type="button"
                  role="option"
                  aria-selected={isSelected}
                  disabled={item.disabled}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => executeItem(item)}
                  className={`w-full px-3 py-2.5 rounded-lg flex items-center gap-3 text-left transition-colors focus-visible:outline-none ${
                    item.disabled
                      ? 'opacity-40 cursor-not-allowed'
                      : isSelected
                        ? 'bg-aether-text/[0.1] text-aether-text'
                        : 'text-aether-text/85 hover:bg-aether-text/[0.06]'
                  }`}
                >
                  <div className="w-7 h-7 rounded-md bg-aether-text/[0.06] border border-aether-border/40 flex items-center justify-center flex-shrink-0">
                    <Icon className="w-3.5 h-3.5 text-aether-muted" aria-hidden="true" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-xs font-medium truncate flex items-center gap-2">
                      <span className="truncate">{item.title}</span>
                      {item.disabled && (
                        <span className="text-[9px] font-normal text-amber-300 flex-shrink-0">
                          Locked in focus
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-aether-muted truncate">{item.subtitle}</div>
                  </div>
                  <span className="text-[9px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded bg-aether-text/[0.05] text-aether-muted flex-shrink-0">
                    {item.category}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Footer hints */}
        <div className="px-4 py-2 border-t border-aether-border/30 bg-aether-bg/30 flex items-center justify-between text-[10px] text-aether-muted">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="font-mono bg-aether-text/[0.06] px-1 rounded">↑↓</kbd> Navigate
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="font-mono bg-aether-text/[0.06] px-1 rounded inline-flex items-center">
                <CornerDownLeft className="w-2.5 h-2.5" aria-hidden="true" />
              </kbd>{' '}
              Open
            </span>
          </div>
          <span className="font-mono">{filtered.length} result(s)</span>
        </div>
      </div>
    </div>
  );
};
