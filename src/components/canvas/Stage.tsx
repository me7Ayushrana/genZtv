import React, { Suspense, lazy, useRef, useState, useEffect } from 'react';
import { useWorkspaceStore } from '../../store/useWorkspace';
import { useProductivityStore } from '../../store/useProductivity';
import { TileWrapper } from './TileWrapper';
import {
  ZoomIn,
  ZoomOut,
  RotateCcw,
  MonitorPlay,
  FileText,
  Keyboard,
  X,
  Film,
  Globe,
  Image as ImageIcon,
  Music,
  Maximize2,
  LayoutGrid,
  LayoutTemplate,
  History,
  Undo2,
  Trash2,
  Loader2,
  Code2,
} from 'lucide-react';

const YoutubePlayer = lazy(() =>
  import('../players/YoutubePlayer').then((m) => ({ default: m.YoutubePlayer }))
);
const PDFViewer = lazy(() =>
  import('../viewers/PDFViewer').then((m) => ({ default: m.PDFViewer }))
);
const NoteTile = lazy(() =>
  import('../viewers/NoteTile').then((m) => ({ default: m.NoteTile }))
);
const ImageViewer = lazy(() =>
  import('../viewers/ImageViewer').then((m) => ({ default: m.ImageViewer }))
);
const WebsiteEmbed = lazy(() =>
  import('../viewers/WebsiteEmbed').then((m) => ({ default: m.WebsiteEmbed }))
);
const LocalVideoPlayer = lazy(() =>
  import('../players/LocalVideoPlayer').then((m) => ({ default: m.LocalVideoPlayer }))
);
const LocalAudioPlayer = lazy(() =>
  import('../players/LocalAudioPlayer').then((m) => ({ default: m.LocalAudioPlayer }))
);
const InteractiveFileViewer = lazy(() =>
  import('../viewers/InteractiveFileViewer').then((m) => ({ default: m.InteractiveFileViewer }))
);
const CodeTile = lazy(() =>
  import('../viewers/CodeTile').then((m) => ({ default: m.CodeTile }))
);

const TileLoadingFallback: React.FC = () => (
  <div
    role="status"
    aria-label="Loading tile"
    className="w-full h-full flex items-center justify-center bg-aether-surface/60 text-aether-muted"
  >
    <div className="flex items-center gap-2 text-xs">
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      <span>Loading...</span>
    </div>
  </div>
);

interface StageProps {
  onOpenTemplates?: () => void;
}

const formatRelativeTime = (ts: number): string => {
  const diffSec = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const m = Math.floor(diffSec / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  return `${Math.floor(h / 24)}d ago`;
};

export const Stage: React.FC<StageProps> = ({ onOpenTemplates }) => {
  const { 
    workspaces, 
    activeWorkspaceId, 
    zoom, 
    setZoom, 
    panOffset, 
    setPanOffset, 
    resetCanvas,
    addTile,
    removeTile,
    recentlyClosedTiles = [],
    undoLastClosedTile,
    restoreClosedTile,
    clearRecentlyClosed,
  } = useWorkspaceStore();

  const activeWS = workspaces.find((w) => w.id === activeWorkspaceId);
  const pomodoro = useProductivityStore((state) => state.pomodoro);
  const isFocusLocked = pomodoro.isActive && pomodoro.type === 'focus';
  const containerRef = useRef<HTMLDivElement>(null);
  const [activeTileId, setActiveTileId] = useState<string | null>(null);
  const [isTabView, setIsTabView] = useState(false);
  const [isPanning, setIsPanning] = useState(false);
  const [spacePressed, setSpacePressed] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [showRecentlyClosed, setShowRecentlyClosed] = useState(false);
  const [undoToastId, setUndoToastId] = useState<string | null>(null);
  const lastSeenClosedIdRef = useRef<string | null>(recentlyClosedTiles[0]?.id ?? null);
  const shortcutPanelRef = useRef<HTMLDivElement>(null);
  const shortcutBtnRef = useRef<HTMLButtonElement>(null);
  const closedPanelRef = useRef<HTMLDivElement>(null);
  const closedBtnRef = useRef<HTMLButtonElement>(null);

  // Show Undo toast whenever a new tile is closed
  useEffect(() => {
    const newest = recentlyClosedTiles[0] ?? null;
    if (!newest) {
      lastSeenClosedIdRef.current = null;
      setUndoToastId(null);
      return;
    }
    if (newest.id !== lastSeenClosedIdRef.current) {
      lastSeenClosedIdRef.current = newest.id;
      setUndoToastId(newest.id);
      const timer = window.setTimeout(() => {
        setUndoToastId((curr) => (curr === newest.id ? null : curr));
      }, 8000);
      return () => window.clearTimeout(timer);
    }
  }, [recentlyClosedTiles]);

  const undoToastEntry = undoToastId
    ? recentlyClosedTiles.find((e) => e.id === undoToastId) ?? null
    : null;

  // Keep activeTileId pointing at a real tile in the active workspace
  useEffect(() => {
    if (!activeWS || activeWS.tiles.length === 0) {
      if (activeTileId !== null) setActiveTileId(null);
      if (isTabView) setIsTabView(false);
      return;
    }
    if (!activeTileId || !activeWS.tiles.some((t) => t.id === activeTileId)) {
      setActiveTileId(activeWS.tiles[0].id);
    }
  }, [activeWS, activeTileId, isTabView]);

  // Listen for Command Palette & timestamp jump focus events
  useEffect(() => {
    const onFocusTile = (e: Event) => {
      const detail = (e as CustomEvent<{ tileId?: string }>).detail;
      if (detail?.tileId) {
        setActiveTileId(detail.tileId);
      }
    };
    window.addEventListener('genztv:focus-tile', onFocusTile);
    return () => window.removeEventListener('genztv:focus-tile', onFocusTile);
  }, []);

  const getTileIcon = (type: string) => {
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
      case 'code':
        return Code2;
      default:
        return FileText;
    }
  };

  // Click-outside & Escape to dismiss shortcut panel / recently closed popover
  useEffect(() => {
    if (!showShortcuts && !showRecentlyClosed) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (
        showShortcuts &&
        shortcutPanelRef.current && !shortcutPanelRef.current.contains(e.target as Node) &&
        shortcutBtnRef.current && !shortcutBtnRef.current.contains(e.target as Node)
      ) {
        setShowShortcuts(false);
      }
      if (
        showRecentlyClosed &&
        closedPanelRef.current && !closedPanelRef.current.contains(e.target as Node) &&
        closedBtnRef.current && !closedBtnRef.current.contains(e.target as Node)
      ) {
        setShowRecentlyClosed(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowShortcuts(false);
        setShowRecentlyClosed(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, [showShortcuts, showRecentlyClosed]);

  // Ctrl/Cmd + Z: Undo last closed tile when not typing inside an editor/input
  useEffect(() => {
    const handleUndoShortcut = (e: KeyboardEvent) => {
      if (isFocusLocked) return;
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z') return;
      const activeEl = document.activeElement as HTMLElement | null;
      const tag = (activeEl?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || activeEl?.isContentEditable) return;
      if (recentlyClosedTiles.length === 0) return;

      e.preventDefault();
      const restoredId = undoLastClosedTile();
      if (restoredId) {
        setActiveTileId(restoredId);
        setUndoToastId(null);
      }
    };
    window.addEventListener('keydown', handleUndoShortcut);
    return () => window.removeEventListener('keydown', handleUndoShortcut);
  }, [isFocusLocked, recentlyClosedTiles.length, undoLastClosedTile]);

  // Keyboard detection for spacebar panning
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && document.activeElement === document.body) {
        setSpacePressed(true);
      }
    };
    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        setSpacePressed(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, []);

  // Panning pointer events
  const handlePanStart = (e: React.PointerEvent<HTMLDivElement>) => {
    // Only pan if clicking canvas background OR pressing spacebar
    const isBackground = e.target === containerRef.current || (e.target as HTMLElement).classList.contains('grid-bg');
    if (!isBackground && !spacePressed) return;

    e.preventDefault();
    setIsPanning(true);
    const startX = e.clientX - panOffset.x;
    const startY = e.clientY - panOffset.y;

    const handlePointerMove = (moveEvent: PointerEvent) => {
      setPanOffset({
        x: moveEvent.clientX - startX,
        y: moveEvent.clientY - startY,
      });
    };

    const handlePointerUp = () => {
      setIsPanning(false);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
  };

  // Zooming with Wheel event (requires Ctrl key or general scroll depending on settings)
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (activeWS?.layoutMode !== 'freeform') return; // Zoom/Pan only for freeform
    
    // Zoom on wheel scroll + Ctrl / Command
    if (e.ctrlKey || e.metaKey || spacePressed) {
      e.preventDefault();
      const zoomFactor = 0.05;
      const nextZoom = e.deltaY < 0 ? zoom + zoomFactor : zoom - zoomFactor;
      setZoom(nextZoom);
    }
  };

  if (!activeWS) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center text-aether-muted p-8">
        <MonitorPlay className="w-16 h-16 mb-4 opacity-30 stroke-1" />
        <h2 className="text-xl font-medium text-aether-text mb-2">No Workspace Active</h2>
        <p className="text-sm">Select or create a workspace from the sidebar to begin.</p>
      </div>
    );
  }

  const renderTileContent = (tile: any) => {
    let node: React.ReactNode;
    switch (tile.type) {
      case 'video':
        node = <YoutubePlayer tile={tile} />;
        break;
      case 'pdf':
        node = <PDFViewer tile={tile} />;
        break;
      case 'note':
        node = <NoteTile tile={tile} />;
        break;
      case 'image':
        node = <ImageViewer tile={tile} />;
        break;
      case 'website':
        node = <WebsiteEmbed tile={tile} />;
        break;
      case 'local_video':
        node = <LocalVideoPlayer tile={tile} />;
        break;
      case 'local_audio':
        node = <LocalAudioPlayer tile={tile} />;
        break;
      case 'file':
        node = <InteractiveFileViewer tile={tile} />;
        break;
      case 'code':
        node = <CodeTile tile={tile} />;
        break;
      default:
        return <div className="p-4 text-center text-xs">Unsupported tile format</div>;
    }
    return <Suspense fallback={<TileLoadingFallback />}>{node}</Suspense>;
  };

  // Presets styling generator
  const getPresetGridClass = () => {
    if (activeWS.presetType === '1x1') return 'grid grid-cols-1 grid-rows-1';
    if (activeWS.presetType === '1x2') return 'grid grid-cols-2 grid-rows-1';
    if (activeWS.presetType === '2x2') return 'grid grid-cols-2 grid-rows-2';
    if (activeWS.presetType === '1+3') return 'relative'; // Manual layout for 1+3 grid
    return '';
  };

  const isPresetLayout = activeWS.layoutMode === 'preset';
  const effectiveActiveTileId =
    activeTileId && activeWS.tiles.some((t) => t.id === activeTileId)
      ? activeTileId
      : activeWS.tiles[0]?.id ?? null;

  return (
    <div 
      className="flex-1 min-w-0 relative flex flex-col overflow-hidden bg-transparent"
      onWheel={handleWheel}
    >
      {/* Tile Tab Navigation Panel */}
      {(activeWS.tiles.length > 0 || recentlyClosedTiles.length > 0) && (
        <div className="h-10 flex-shrink-0 w-full glass-panel border-b border-aether-border/50 px-2.5 flex items-center justify-between gap-2 z-30 select-none relative">
          <div className="flex-1 min-w-0 flex items-center gap-1 overflow-x-auto scrollbar-thin py-1" role="tablist" aria-label="Workspace tiles">
            {activeWS.tiles.map((tile) => {
              const Icon = getTileIcon(tile.type);
              const isSelected = effectiveActiveTileId === tile.id;
              return (
                <div
                  key={tile.id}
                  role="tab"
                  tabIndex={0}
                  aria-selected={isSelected}
                  onClick={() => setActiveTileId(tile.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setActiveTileId(tile.id);
                    }
                  }}
                  title={tile.title}
                  className={`group flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-md text-xs cursor-pointer transition-colors flex-shrink-0 max-w-[200px] border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                    isSelected
                      ? 'bg-aether-text/[0.1] border-aether-border/60 text-aether-text font-medium'
                      : 'bg-transparent border-transparent text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.05]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 flex-shrink-0 opacity-80" aria-hidden="true" />
                  <span className="truncate">{tile.title}</span>
                  <button
                    type="button"
                    disabled={isFocusLocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isFocusLocked) removeTile(tile.id);
                    }}
                    aria-label={isFocusLocked ? `${tile.title} locked during focus session` : `Close ${tile.title}`}
                    title={isFocusLocked ? 'Locked during focus session' : `Close ${tile.title}`}
                    className={`p-0.5 rounded transition-colors flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary focus:opacity-100 ${
                      isFocusLocked
                        ? 'opacity-30 cursor-not-allowed'
                        : 'opacity-70 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-aether-text/[0.1] hover:text-red-400'
                    }`}
                  >
                    <X className="w-3 h-3" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 flex-shrink-0">
            {recentlyClosedTiles.length > 0 && (
              <div className="relative">
                <button
                  ref={closedBtnRef}
                  type="button"
                  disabled={isFocusLocked}
                  aria-expanded={showRecentlyClosed}
                  aria-haspopup="menu"
                  onClick={() => {
                    if (!isFocusLocked) setShowRecentlyClosed((prev) => !prev);
                  }}
                  title={isFocusLocked ? 'Locked during focus session' : 'Recently closed tiles (Ctrl/Cmd+Z)'}
                  className={`px-2 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                    isFocusLocked
                      ? 'opacity-40 cursor-not-allowed border-aether-border/40 text-aether-muted'
                      : showRecentlyClosed
                      ? 'bg-aether-text/[0.14] text-aether-text border-aether-border/70'
                      : 'bg-transparent text-aether-muted border-aether-border/60 hover:text-aether-text hover:bg-aether-text/[0.06]'
                  }`}
                >
                  <History className="w-3 h-3" aria-hidden="true" />
                  <span className="hidden md:inline">Closed</span>
                  <span className="font-mono text-[10px] px-1 rounded bg-aether-text/[0.1] text-aether-text">
                    {recentlyClosedTiles.length}
                  </span>
                </button>

                {showRecentlyClosed && (
                  <div
                    ref={closedPanelRef}
                    role="menu"
                    aria-label="Recently closed tiles"
                    className="absolute right-0 top-full mt-2 w-72 sm:w-80 max-h-80 overflow-y-auto glass-panel bg-aether-surface border border-aether-border/60 rounded-xl shadow-2xl p-2 z-50 flex flex-col gap-1"
                  >
                    <div className="flex items-center justify-between px-2 py-1.5 border-b border-aether-border/30">
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-aether-muted">
                        Recently Closed ({recentlyClosedTiles.length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          clearRecentlyClosed();
                          setShowRecentlyClosed(false);
                        }}
                        className="text-[10px] text-aether-muted hover:text-red-400 flex items-center gap-1 px-1.5 py-0.5 rounded hover:bg-aether-text/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                      >
                        <Trash2 className="w-3 h-3" aria-hidden="true" /> Clear
                      </button>
                    </div>

                    {recentlyClosedTiles.map((entry) => {
                      const EntryIcon = getTileIcon(entry.tile.type);
                      return (
                        <div
                          key={entry.id}
                          role="menuitem"
                          className="flex items-center justify-between gap-2 px-2 py-2 rounded-lg hover:bg-aether-text/[0.06] transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <EntryIcon className="w-3.5 h-3.5 text-aether-muted flex-shrink-0" aria-hidden="true" />
                            <div className="min-w-0">
                              <div className="text-xs font-medium text-aether-text truncate">{entry.tile.title}</div>
                              <div className="text-[10px] text-aether-muted truncate">
                                {entry.workspaceName} · {formatRelativeTime(entry.closedAt)}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const restoredId = restoreClosedTile(entry.id);
                              if (restoredId) setActiveTileId(restoredId);
                              if (recentlyClosedTiles.length <= 1) setShowRecentlyClosed(false);
                            }}
                            className="px-2 py-1 rounded-md bg-aether-primary/15 hover:bg-aether-primary/25 border border-aether-primary/30 text-[11px] font-semibold text-aether-primary flex items-center gap-1 flex-shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
                          >
                            <Undo2 className="w-3 h-3" aria-hidden="true" /> Restore
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {activeWS.tiles.length > 0 && (
              <button
                type="button"
                onClick={() => setIsTabView((prev) => !prev)}
                className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1.5 flex-shrink-0 border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                  isTabView
                    ? 'bg-aether-text text-aether-bg border-aether-text'
                    : 'bg-transparent text-aether-muted border-aether-border/60 hover:text-aether-text hover:bg-aether-text/[0.06]'
                }`}
                title={isTabView ? 'Switch back to Split / Canvas view' : 'Focus active tile full-screen inside workspace'}
              >
                {isTabView ? (
                  <>
                    <LayoutGrid className="w-3 h-3" aria-hidden="true" />
                    <span className="hidden sm:inline">Split</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3 h-3" aria-hidden="true" />
                    <span className="hidden sm:inline">Tabs</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Zoom and Pan Controls Overlay (Freeform only, hidden in Tab View) */}
      {!isPresetLayout && !isTabView && (
        <div className="absolute top-4 right-5 flex items-center gap-0.5 glass-panel border border-aether-border/60 rounded-full px-1.5 py-1 z-40 text-xs shadow-lg">
          <button
            onClick={() => setZoom(zoom - 0.1)}
            className="p-1.5 rounded-full hover:bg-aether-text/[0.08] text-aether-muted hover:text-aether-text transition-colors"
            title="Zoom Out"
          >
            <ZoomOut className="w-3.5 h-3.5" />
          </button>
          <span className="px-1.5 text-aether-text font-mono text-[11px] tabular-nums w-11 text-center select-none">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom(zoom + 0.1)}
            className="p-1.5 rounded-full hover:bg-aether-text/[0.08] text-aether-muted hover:text-aether-text transition-colors"
            title="Zoom In"
          >
            <ZoomIn className="w-3.5 h-3.5" />
          </button>
          <div className="w-px h-3.5 bg-aether-border/60 mx-0.5" />
          <button
            onClick={resetCanvas}
            className="p-1.5 rounded-full hover:bg-aether-text/[0.08] text-aether-muted hover:text-aether-text transition-colors"
            title="Reset Canvas Viewport"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Canvas Viewport stage */}
      <div
        ref={containerRef}
        onPointerDown={handlePanStart}
        className={`flex-1 w-full h-full relative overflow-hidden select-none outline-none ${
          isPanning ? 'cursor-grabbing' : spacePressed ? 'cursor-grab' : 'cursor-default'
        }`}
      >
        {/* Repeating grid background (Freeform only) */}
        {!isPresetLayout && (
          <div 
            className="absolute inset-0 pointer-events-none grid-bg transition-opacity duration-300"
            style={{
              opacity: 0.14,
              backgroundImage: 'radial-gradient(rgba(160, 160, 170, 0.7) 1px, transparent 1px)',
              backgroundSize: `${32 * zoom}px ${32 * zoom}px`,
              backgroundPosition: `${panOffset.x}px ${panOffset.y}px`,
            }}
          />
        )}

        {/* Empty Canvas State */}
        {activeWS.tiles.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center p-8 text-center z-10 pointer-events-none">
            <div className="ui-panel font-sans glass-panel border border-aether-border/60 rounded-2xl p-8 max-w-xs w-full pointer-events-auto shadow-2xl">
              <div className="w-10 h-10 rounded-xl bg-aether-text/[0.06] border border-aether-border/50 flex items-center justify-center mx-auto mb-4">
                <LayoutGrid className="w-4 h-4 text-aether-text/80 stroke-[1.75]" />
              </div>
              <h3 className="text-[15px] font-semibold tracking-tight text-aether-text mb-1.5 font-sans">
                Empty workspace
              </h3>
              <p className="text-xs text-aether-muted leading-relaxed mb-5">
                Pick a tool from the sidebar or start with a quick tile.
              </p>
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 justify-center">
                  <button
                    onClick={() => {
                      if (!isFocusLocked) addTile('video', 'https://www.youtube.com/watch?v=6bPN0JyGfA4');
                    }}
                    disabled={isFocusLocked}
                    title={isFocusLocked ? 'Locked during focus session' : 'Add video tile'}
                    className={`flex-1 py-2 px-3 rounded-lg text-xs transition-all font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                      isFocusLocked
                        ? 'bg-aether-text/[0.05] text-aether-muted/40 cursor-not-allowed'
                        : 'bg-aether-text text-aether-bg hover:opacity-90'
                    }`}
                  >
                    Add Video
                  </button>
                  <button
                    onClick={() => {
                      if (!isFocusLocked) addTile('note');
                    }}
                    disabled={isFocusLocked}
                    title={isFocusLocked ? 'Locked during focus session' : 'Add notes tile'}
                    className={`flex-1 py-2 px-3 rounded-lg border text-xs transition-all font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                      isFocusLocked
                        ? 'border-aether-border/30 text-aether-muted/40 cursor-not-allowed'
                        : 'bg-transparent border-aether-border/70 text-aether-text hover:bg-aether-text/[0.06]'
                    }`}
                  >
                    Add Notes
                  </button>
                </div>
                {onOpenTemplates && (
                  <button
                    type="button"
                    disabled={isFocusLocked}
                    onClick={() => {
                      if (!isFocusLocked) onOpenTemplates();
                    }}
                    className={`w-full py-2 px-3 rounded-lg border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                      isFocusLocked
                        ? 'border-aether-border/25 text-aether-muted/40 cursor-not-allowed'
                        : 'bg-aether-text/[0.04] border-aether-border/50 text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08]'
                    }`}
                  >
                    <LayoutTemplate className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Start from Template</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tiles Container */}
        {isTabView && activeWS.tiles.length > 0 ? (
          <div className="w-full h-full p-3 relative overflow-hidden">
            {activeWS.tiles.map((tile) => {
              const isSelected = effectiveActiveTileId === tile.id;
              return (
                <div
                  key={tile.id}
                  className={
                    isSelected
                      ? 'w-full h-full min-w-0 min-h-0'
                      : 'invisible pointer-events-none absolute inset-3 overflow-hidden'
                  }
                >
                  <TileWrapper
                    tile={tile}
                    layoutMode="preset"
                    isActive={isSelected}
                    onSelect={() => setActiveTileId(tile.id)}
                  >
                    {renderTileContent(tile)}
                  </TileWrapper>
                </div>
              );
            })}
          </div>
        ) : (
        <div
          className={`w-full h-full p-4 ${isPresetLayout ? getPresetGridClass() : ''} gap-4`}
          style={
            !isPresetLayout
              ? {
                  transform: `translate(${panOffset.x}px, ${panOffset.y}px) scale(${zoom})`,
                  transformOrigin: '0 0',
                }
              : undefined
          }
        >
          {/* Preset 1+3 Manual grid arrangement override */}
          {isPresetLayout && activeWS.presetType === '1+3' ? (
            <div className="w-full h-full relative flex gap-4">
              {/* Main Column */}
              {activeWS.tiles[0] && (
                <div className="w-[60%] h-full min-w-0">
                  <TileWrapper
                    tile={activeWS.tiles[0]}
                    layoutMode="preset"
                    isActive={effectiveActiveTileId === activeWS.tiles[0].id}
                    onSelect={() => setActiveTileId(activeWS.tiles[0].id)}
                  >
                    {renderTileContent(activeWS.tiles[0])}
                  </TileWrapper>
                </div>
              )}
              {/* Stacked Column */}
              <div className="w-[40%] h-full min-w-0 flex flex-col gap-4">
                {activeWS.tiles.slice(1, 4).map((tile) => (
                  <div key={tile.id} className="flex-1 min-h-0 min-w-0">
                    <TileWrapper
                      tile={tile}
                      layoutMode="preset"
                      isActive={effectiveActiveTileId === tile.id}
                      onSelect={() => setActiveTileId(tile.id)}
                    >
                      {renderTileContent(tile)}
                    </TileWrapper>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            // standard layout mapping (freeform / 1x1 / 1x2 / 2x2 grid cell columns)
            activeWS.tiles.map((tile) => (
              <TileWrapper
                key={tile.id}
                tile={tile}
                layoutMode={activeWS.layoutMode}
                isActive={effectiveActiveTileId === tile.id}
                onSelect={() => setActiveTileId(tile.id)}
              >
                {renderTileContent(tile)}
              </TileWrapper>
            ))
          )}
        </div>
        )}
      </div>
      
      {/* Undo Close Tile Toast */}
      {undoToastEntry && !isFocusLocked && (
        <div
          role="status"
          aria-live="polite"
          className="absolute bottom-6 left-1/2 -translate-x-1/2 z-50 glass-panel bg-aether-surface/95 border border-aether-border/70 rounded-xl shadow-2xl px-3.5 py-2 flex items-center gap-3 max-w-[90vw]"
        >
          <span className="text-xs text-aether-text truncate max-w-[200px] sm:max-w-[280px]">
            Closed <strong>{undoToastEntry.tile.title}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              const restoredId = restoreClosedTile(undoToastEntry.id);
              if (restoredId) setActiveTileId(restoredId);
              setUndoToastId(null);
            }}
            className="px-2.5 py-1 rounded-md bg-aether-primary hover:bg-aether-primary-hover text-white text-xs font-semibold flex items-center gap-1 flex-shrink-0 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
          >
            <Undo2 className="w-3 h-3" aria-hidden="true" /> Undo
          </button>
          <button
            type="button"
            onClick={() => setUndoToastId(null)}
            aria-label="Dismiss notification"
            className="p-1 rounded text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {/* Dynamic space-to-pan status bar */}
      {spacePressed && (
        <div className="absolute bottom-4 left-1/2 transform -translate-x-1/2 bg-black/60 backdrop-blur-md px-3 py-1 rounded-full text-[10px] text-aether-muted pointer-events-none flex items-center gap-1.5 border border-white/5 z-40">
          <span className="w-1.5 h-1.5 rounded-full bg-aether-primary animate-pulse" />
          Hold &amp; Drag mouse to pan canvas
        </div>
      )}

      {/* Keyboard Shortcuts Toggle Button (bottom-left) */}
      <div className="absolute bottom-6 left-5 z-40 flex flex-col items-start gap-2">
        {/* Floating panel - appears above the button when toggled */}
        {showShortcuts && (
          <div
            ref={shortcutPanelRef}
            className="glass-panel px-4 py-3 rounded-xl border border-aether-border/60 text-[11px] text-aether-muted select-none font-sans shadow-2xl"
          >
            <div className="flex items-center justify-between mb-2.5">
              <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-aether-text/80">Shortcuts</span>
              <button
                onClick={() => setShowShortcuts(false)}
                className="ml-4 p-0.5 rounded hover:bg-aether-text/[0.08] text-aether-muted hover:text-aether-text transition-colors"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              {[
                ['Ctrl/Cmd+K', 'Quick Search'],
                ['Ctrl/Cmd+Z', 'Undo Close Tile'],
                ['Ctrl+Shift+F', 'Theme Forge'],
                ['Ctrl+Shift+P', 'Focus Timer'],
                ['Ctrl+Shift+S', 'Statistics'],
                ['F', 'Fullscreen'],
                ['Space+Drag', 'Pan Canvas'],
                ['Ctrl+Scroll', 'Zoom'],
              ].map(([key, label]) => (
                <div key={key} className="flex items-center justify-between gap-4">
                  <kbd className="font-mono text-aether-text bg-aether-text/[0.07] border border-aether-border/50 px-1.5 py-0.5 rounded text-[10px]">
                    {key}
                  </kbd>
                  <span className="text-aether-muted">{label}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Keyboard icon toggle button */}
        <button
          ref={shortcutBtnRef}
          onClick={() => setShowShortcuts(prev => !prev)}
          className={`p-2 rounded-full border transition-colors shadow-lg glass-panel ${
            showShortcuts
              ? 'border-aether-text/40 text-aether-text'
              : 'border-aether-border/60 text-aether-muted hover:text-aether-text'
          }`}
          title="Keyboard shortcuts"
        >
          <Keyboard className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
