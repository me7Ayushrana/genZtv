import React, { useState, useEffect } from 'react';
import { useWorkspaceStore } from '../store/useWorkspace';
import { useThemeStore } from '../store/useTheme';
import { useProductivityStore } from '../store/useProductivity';
import { useProfileStore } from '../store/useProfile';
import { useFlashcardsStore } from '../store/useFlashcards';
import { OfflineStatusBadge } from './OfflineStatusBadge';
import { 
  Monitor, LayoutGrid, Share2, Play, Pause, 
  RotateCcw, Sparkles, BarChart2, Check, Edit2, Sun, Moon, Timer,
  Maximize2, Minimize2, Home, LogOut, Puzzle, SlidersHorizontal, HardDrive, Search, Brain
} from 'lucide-react';

interface HeaderProps {
  onGoHome: () => void;
  onOpenSearch: () => void;
  onOpenFlashcards: () => void;
  onOpenExtension: () => void;
  onOpenBackup: () => void;
  onToggleAtmosphere: () => void;
  isAtmosphereOpen: boolean;
  onOpenStats: () => void;
  onOpenPomodoro: () => void;
  onOpenForge: () => void;
  onToggleFullscreen: () => void;
  isFullscreen: boolean;
}

export const Header: React.FC<HeaderProps> = ({ 
  onGoHome,
  onOpenSearch,
  onOpenFlashcards,
  onOpenExtension,
  onOpenBackup,
  onToggleAtmosphere,
  isAtmosphereOpen,
  onOpenStats, 
  onOpenPomodoro, 
  onOpenForge,
  onToggleFullscreen,
  isFullscreen
}) => {
  const { 
    workspaces, 
    activeWorkspaceId, 
    setLayoutMode, 
    setPresetType, 
    updateWorkspaceName,
    exportWorkspaceToHash
  } = useWorkspaceStore();

  const { activeThemeId, setActiveTheme, themes } = useThemeStore();
  const { pomodoro, startPomodoro, pausePomodoro, resetPomodoro } = useProductivityStore();
  const { profiles, activeProfileId, logout } = useProfileStore();
  const dueFlashcardsCount = useFlashcardsStore((s) => {
    const now = Date.now();
    return s.cards.filter((c) => c.dueAt <= now).length;
  });
  const activeProfile = profiles.find((p) => p.id === activeProfileId);
  const isFocusLocked = pomodoro.isActive && pomodoro.type === 'focus';
  
  const activeWS = workspaces.find((w) => w.id === activeWorkspaceId);
  const [isEditingName, setIsEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(activeWS?.name || '');
  const [shareCopied, setShareCopied] = useState(false);

  // Sync workspace name input
  useEffect(() => {
    if (activeWS) {
      setNameInput(activeWS.name);
    }
  }, [activeWS?.id]);

  const handleTogglePomodoro = () => {
    if (pomodoro.isActive) {
      pausePomodoro();
    } else {
      if (pomodoro.type === 'focus' && !document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(() => {});
      }
      startPomodoro();
    }
  };

  const handleSaveName = () => {
    if (activeWS && nameInput.trim()) {
      updateWorkspaceName(activeWS.id, nameInput.trim());
      setIsEditingName(false);
    }
  };

  const handleShare = () => {
    const hash = exportWorkspaceToHash();
    if (!hash) return;
    
    const shareUrl = `${window.location.origin}${window.location.pathname}#layout=${hash}`;
    navigator.clipboard.writeText(shareUrl).then(() => {
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    });
  };

  const handleThemeToggle = () => {
    const activeTheme = themes.find(t => t.id === activeThemeId) || themes[0];
    const isLight = activeTheme.id === 'clean-light' || 
                    activeTheme.colors.bg.toLowerCase() === '#ffffff' || 
                    activeTheme.colors.bg.toLowerCase() === '#fafafa';
    setActiveTheme(isLight ? 'neon-dark' : 'clean-light');
  };

  // Format Pomodoro Time MM:SS
  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <header className="h-14 w-full glass-panel border-b border-aether-border/50 px-4 sm:px-5 flex items-center justify-between gap-3 select-none z-50">
      
      {/* Left Area: Brand, Workspace Title & Quiet Nav */}
      <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
        <div className="flex items-center gap-2 flex-shrink-0">
          <div className="w-7 h-7 rounded-md bg-aether-primary flex items-center justify-center shadow-sm">
            <span className="text-white font-bold text-xs tracking-tight">gZ</span>
          </div>
          <span className="font-semibold text-sm text-aether-text tracking-tight hidden sm:inline">
            genZtv
          </span>
        </div>

        <div className="h-4 w-px bg-aether-border/60 hidden sm:block flex-shrink-0" />

        {/* Dynamic Edit Workspace Title */}
        {activeWS && (
          <div className="flex items-center gap-1.5 min-w-0">
            {isEditingName ? (
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={nameInput}
                  onChange={(e) => setNameInput(e.target.value)}
                  onBlur={handleSaveName}
                  onKeyDown={(e) => e.key === 'Enter' && handleSaveName()}
                  className="bg-aether-bg/80 border border-aether-border text-xs rounded-md px-2 py-1 text-aether-text focus:outline-none focus:border-aether-text/40 max-w-[140px] sm:max-w-[200px]"
                  autoFocus
                />
                <button onClick={handleSaveName} className="p-1 text-aether-text hover:opacity-80">
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-1 min-w-0 group/name">
                <h1 className="text-xs sm:text-[13px] font-medium text-aether-text truncate max-w-[120px] sm:max-w-[180px]">
                  {activeWS.name}
                </h1>
                <button
                  onClick={() => setIsEditingName(true)}
                  className="opacity-0 group-hover/name:opacity-100 p-1 rounded text-aether-muted hover:text-aether-text transition-opacity"
                  title="Rename workspace"
                >
                  <Edit2 className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}

        <div className="hidden md:flex items-center gap-0.5 ml-1 pl-2.5 border-l border-aether-border/50">
          <button
            onClick={onGoHome}
            className="h-7 px-2 rounded-md text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06] transition-colors flex items-center gap-1.5 text-xs flex-shrink-0"
            title="Return to Landing Page"
          >
            <Home className="w-3.5 h-3.5" />
            <span>Home</span>
          </button>

          <button
            onClick={onOpenExtension}
            className="h-7 px-2 rounded-md text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06] transition-colors flex items-center gap-1.5 text-xs flex-shrink-0"
            title="genZtv Browser Extension"
          >
            <Puzzle className="w-3.5 h-3.5" />
            <span>Extension</span>
          </button>
        </div>

        {/* Compact mobile Home/Extension icon buttons */}
        <div className="flex md:hidden items-center gap-0.5">
          <button
            onClick={onGoHome}
            className="p-1.5 rounded-md text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06] transition-colors"
            title="Home"
          >
            <Home className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onOpenExtension}
            aria-label="Extension"
            className="p-1.5 rounded-md text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            title="Extension"
          >
            <Puzzle className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            onClick={onOpenBackup}
            aria-label="Backup and Restore"
            className="p-1.5 rounded-md text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            title="Backup & Restore"
          >
            <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Center Area: Segmented Layout Switcher */}
      {activeWS && (
        <div className="hidden lg:flex items-center gap-1.5 bg-aether-bg/50 p-0.5 rounded-lg border border-aether-border/50 text-xs flex-shrink-0">
          <div className="flex items-center gap-0.5">
            <button
              onClick={() => setLayoutMode('preset')}
              className={`h-7 px-2.5 rounded-md transition-all flex items-center gap-1.5 ${
                activeWS.layoutMode === 'preset'
                  ? 'bg-aether-text/[0.12] text-aether-text font-medium shadow-xs'
                  : 'text-aether-muted hover:text-aether-text'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span>Grid</span>
            </button>
            <button
              onClick={() => setLayoutMode('freeform')}
              className={`h-7 px-2.5 rounded-md transition-all flex items-center gap-1.5 ${
                activeWS.layoutMode === 'freeform'
                  ? 'bg-aether-text/[0.12] text-aether-text font-medium shadow-xs'
                  : 'text-aether-muted hover:text-aether-text'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span>Canvas</span>
            </button>
          </div>

          {activeWS.layoutMode === 'preset' && (
            <>
              <div className="w-px h-3.5 bg-aether-border/60 mx-0.5" />
              <div className="flex items-center gap-0.5 pr-0.5">
                {['1x1', '1x2', '2x2', '1+3'].map((preset) => (
                  <button
                    key={preset}
                    onClick={() => setPresetType(preset as any)}
                    className={`h-6 px-2 rounded font-mono text-[10px] font-medium transition-colors ${
                      activeWS.presetType === preset
                        ? 'text-aether-text bg-aether-text/[0.1]'
                        : 'text-aether-muted hover:text-aether-text'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Right Area: Timer, Grouped Utilities, Single Primary CTA, Profile */}
      <div className="flex items-center gap-2 flex-shrink-0">
        {/* Pomodoro Timer Pill */}
        <div className="h-8 flex items-center bg-aether-bg/50 border border-aether-border/50 rounded-lg px-2.5 gap-2 text-xs">
          <button
            onClick={onOpenPomodoro}
            className={`font-mono font-medium tabular-nums tracking-tight hover:text-aether-text transition-colors ${
              pomodoro.isActive ? 'text-aether-primary' : 'text-aether-text'
            }`}
            title="Focus Timer"
          >
            <span className="flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5 opacity-75" />
              {formatTimer(pomodoro.duration)}
            </span>
          </button>
          <div className="w-px h-3 bg-aether-border/60" />
          <button
            onClick={handleTogglePomodoro}
            className="text-aether-muted hover:text-aether-text transition-colors"
            title={pomodoro.isActive ? 'Pause' : 'Start'}
          >
            {pomodoro.isActive ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3 fill-current" />}
          </button>
          <button
            onClick={resetPomodoro}
            className="text-aether-muted hover:text-aether-text transition-colors"
            title="Reset Timer"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>

        {/* Grouped Utility Icons */}
        <div className="h-8 hidden sm:flex items-center bg-aether-bg/50 border border-aether-border/50 rounded-lg p-0.5">
          <button
            type="button"
            onClick={onOpenSearch}
            aria-label="Search (Ctrl+K)"
            className="h-7 px-2 rounded-md flex items-center gap-1.5 text-xs text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            title="Search actions, workspaces, tiles, and files (Ctrl/Cmd+K)"
          >
            <Search className="w-3.5 h-3.5" aria-hidden="true" />
            <kbd className="hidden 2xl:inline-block font-mono text-[9px] px-1 rounded bg-aether-text/[0.06] text-aether-muted">
              Ctrl K
            </kbd>
          </button>
          <div className="w-px h-3.5 bg-aether-border/50 mx-0.5" />
          <button
            type="button"
            data-atmosphere-trigger="true"
            onClick={onToggleAtmosphere}
            className={`relative h-7 px-2 rounded-md flex items-center gap-1.5 text-xs transition-colors ${
              isAtmosphereOpen
                ? 'bg-aether-text/[0.12] text-aether-text'
                : 'text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08]'
            }`}
            title="Atmosphere (Background & Audio)"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Atmosphere</span>
            {activeWS?.bgSettings?.musicPlaying && activeWS?.bgSettings?.musicId && (
              <span className="w-1.5 h-1.5 rounded-full bg-aether-primary flex-shrink-0" />
            )}
          </button>
          <div className="w-px h-3.5 bg-aether-border/50 mx-0.5" />
          <button
            onClick={onOpenStats}
            aria-label="Statistics"
            className="h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            title="Statistics"
          >
            <BarChart2 className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            onClick={onOpenFlashcards}
            aria-label={dueFlashcardsCount > 0 ? `Flashcards (${dueFlashcardsCount} due)` : 'Flashcards'}
            className="relative h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            title={dueFlashcardsCount > 0 ? `Flashcards (${dueFlashcardsCount} due)` : 'Flashcards & Revision'}
          >
            <Brain className="w-3.5 h-3.5" aria-hidden="true" />
            {dueFlashcardsCount > 0 && (
              <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-aether-primary" />
            )}
          </button>
          <button
            onClick={onOpenBackup}
            aria-label="Backup and Restore"
            className="h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            title="Backup & Restore"
          >
            <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            onClick={onOpenForge}
            aria-label="Theme Forge"
            className="h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            title="Theme Forge"
          >
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            onClick={handleThemeToggle}
            className="h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors"
            title="Toggle Light / Dark Theme"
          >
            {activeThemeId === 'clean-light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={onToggleFullscreen}
            className="h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] transition-colors"
            title={isFullscreen ? "Exit Fullscreen (F)" : "Enter Fullscreen (F)"}
          >
            {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
          </button>
        </div>

        {/* Offline / Install PWA Status */}
        <OfflineStatusBadge />

        {/* Single Primary Action: Share */}
        {activeWS && (
          <button
            onClick={handleShare}
            className={`h-8 px-3 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-all shadow-sm ${
              shareCopied
                ? 'bg-emerald-600 text-white'
                : 'bg-aether-primary hover:bg-aether-primary-hover text-white'
            }`}
          >
            {shareCopied ? <Check className="w-3.5 h-3.5" /> : <Share2 className="w-3.5 h-3.5" />}
            <span className="hidden md:inline">{shareCopied ? 'Copied' : 'Share'}</span>
          </button>
        )}

        {/* Active Profile & Log Out */}
        {activeProfile && (
          <div className="flex items-center gap-1 pl-2 ml-0.5 border-l border-aether-border/50">
            <div
              className="hidden xl:flex items-center gap-1.5 h-8 px-2 rounded-lg text-[11px] font-medium text-aether-text/90 max-w-[116px]"
              title={`Local profile: ${activeProfile.name}`}
            >
              <span className="w-5 h-5 rounded-full bg-aether-text/[0.1] border border-aether-border/60 text-aether-text text-[10px] font-semibold flex items-center justify-center flex-shrink-0">
                {activeProfile.name.charAt(0).toUpperCase()}
              </span>
              <span className="truncate">{activeProfile.name}</span>
            </div>
            <button
              onClick={() => {
                if (!isFocusLocked) logout();
              }}
              disabled={isFocusLocked}
              className={`h-8 w-8 rounded-lg flex items-center justify-center transition-colors ${
                isFocusLocked
                  ? 'text-aether-muted/35 cursor-not-allowed'
                  : 'text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]'
              }`}
              title={isFocusLocked ? 'End focus session to log out' : `Log out (${activeProfile.name})`}
            >
              <LogOut className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

    </header>
  );
};
