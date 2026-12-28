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

interface NavTooltipProps {
  label: string;
  description: string;
  shortcut?: string;
  align?: 'left' | 'center' | 'right';
  children: React.ReactNode;
}

const NavTooltip: React.FC<NavTooltipProps> = ({
  label,
  description,
  shortcut,
  align = 'center',
  children,
}) => {
  const posClass =
    align === 'left'
      ? 'left-0'
      : align === 'right'
        ? 'right-0'
        : 'left-1/2 -translate-x-1/2';
  const arrowClass =
    align === 'left'
      ? 'left-4'
      : align === 'right'
        ? 'right-4'
        : 'left-1/2 -translate-x-1/2';

  return (
    <div className="relative inline-flex items-center group/tip">
      {children}
      <div
        role="tooltip"
        className={`pointer-events-none absolute top-full mt-2.5 z-[120] w-56 rounded-xl glass-panel bg-aether-surface/98 border border-aether-border/70 p-2.5 shadow-2xl text-left opacity-0 invisible translate-y-1 transition-all duration-150 ease-out group-hover/tip:opacity-100 group-hover/tip:visible group-hover/tip:translate-y-0 group-focus-within/tip:opacity-100 group-focus-within/tip:visible group-focus-within/tip:translate-y-0 ${posClass}`}
      >
        <span
          aria-hidden="true"
          className={`absolute -top-1 w-2 h-2 rotate-45 bg-aether-surface border-l border-t border-aether-border/70 ${arrowClass}`}
        />
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-aether-text leading-tight">
            {label}
          </span>
          {shortcut && (
            <kbd className="font-mono text-[9px] px-1.5 py-0.5 rounded bg-aether-text/[0.08] border border-aether-border/50 text-aether-muted flex-shrink-0">
              {shortcut}
            </kbd>
          )}
        </div>
        <p className="text-[10px] text-aether-muted leading-snug mt-1">
          {description}
        </p>
      </div>
    </div>
  );
};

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
          <NavTooltip
            label="Home"
            description="Return to the genZtv landing screen and workspace presets."
            align="left"
          >
            <button
              onClick={onGoHome}
              className="h-7 px-2 rounded-md text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] hover:-translate-y-px active:translate-y-0 transition-all flex items-center gap-1.5 text-xs flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            >
              <Home className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Home</span>
            </button>
          </NavTooltip>

          <NavTooltip
            label="Browser Extension"
            description="Embed blocked sites (like GitHub) and enable Focus Site Blocker."
            align="left"
          >
            <button
              onClick={onOpenExtension}
              className="h-7 px-2 rounded-md text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] hover:-translate-y-px active:translate-y-0 transition-all flex items-center gap-1.5 text-xs flex-shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            >
              <Puzzle className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Extension</span>
            </button>
          </NavTooltip>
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
            <NavTooltip
              label="Grid Layout"
              description="Snap tiles automatically into balanced 1×1, 1×2, 2×2, or 1+3 split layouts."
              align="center"
            >
              <button
                onClick={() => setLayoutMode('preset')}
                className={`h-7 px-2.5 rounded-md transition-all flex items-center gap-1.5 hover:-translate-y-px active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                  activeWS.layoutMode === 'preset'
                    ? 'bg-aether-text/[0.12] text-aether-text font-medium shadow-xs'
                    : 'text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Grid</span>
              </button>
            </NavTooltip>
            <NavTooltip
              label="Free Canvas"
              description="Drag, resize, zoom, and pan tiles freely anywhere across your workspace."
              align="center"
            >
              <button
                onClick={() => setLayoutMode('freeform')}
                className={`h-7 px-2.5 rounded-md transition-all flex items-center gap-1.5 hover:-translate-y-px active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                  activeWS.layoutMode === 'freeform'
                    ? 'bg-aether-text/[0.12] text-aether-text font-medium shadow-xs'
                    : 'text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.06]'
                }`}
              >
                <Monitor className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Canvas</span>
              </button>
            </NavTooltip>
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
        <div className="h-8 flex items-center bg-aether-bg/50 border border-aether-border/50 hover:border-aether-border/80 rounded-lg px-2.5 gap-2 text-xs transition-colors">
          <NavTooltip
            label="Focus Timer"
            description="Open Pomodoro setup to pick a task, duration, and block distracting sites."
            shortcut="Ctrl+Shift+P"
            align="center"
          >
            <button
              onClick={onOpenPomodoro}
              className={`font-mono font-medium tabular-nums tracking-tight hover:text-aether-primary transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary rounded ${
                pomodoro.isActive ? 'text-aether-primary' : 'text-aether-text'
              }`}
            >
              <span className="flex items-center gap-1.5">
                <Timer className="w-3.5 h-3.5 opacity-80" aria-hidden="true" />
                {formatTimer(pomodoro.duration)}
              </span>
            </button>
          </NavTooltip>
          <div className="w-px h-3 bg-aether-border/60" />
          <NavTooltip
            label={pomodoro.isActive ? 'Pause Timer' : 'Start Focus'}
            description={
              pomodoro.isActive
                ? 'Pause the current countdown.'
                : 'Start focusing right away and enter Focus Lock.'
            }
            align="center"
          >
            <button
              onClick={handleTogglePomodoro}
              aria-label={pomodoro.isActive ? 'Pause timer' : 'Start timer'}
              className="text-aether-muted hover:text-aether-text hover:scale-110 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary rounded"
            >
              {pomodoro.isActive ? <Pause className="w-3 h-3" aria-hidden="true" /> : <Play className="w-3 h-3 fill-current" aria-hidden="true" />}
            </button>
          </NavTooltip>
          <NavTooltip
            label="Reset Timer"
            description="Reset the timer back to the full starting duration."
            align="center"
          >
            <button
              onClick={resetPomodoro}
              aria-label="Reset timer"
              className="text-aether-muted hover:text-aether-text hover:scale-110 active:scale-95 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary rounded"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
            </button>
          </NavTooltip>
        </div>

        {/* Grouped Utility Icons */}
        <div className="h-8 hidden sm:flex items-center bg-aether-bg/50 border border-aether-border/50 hover:border-aether-border/80 rounded-lg p-0.5 transition-colors">
          <NavTooltip
            label="Quick Search"
            description="Find any action, workspace, tile, note snippet, or uploaded file."
            shortcut="Ctrl+K"
            align="center"
          >
            <button
              type="button"
              onClick={onOpenSearch}
              aria-label="Search (Ctrl+K)"
              className="h-7 px-2 rounded-md flex items-center gap-1.5 text-xs text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.1] hover:-translate-y-px active:translate-y-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            >
              <Search className="w-3.5 h-3.5" aria-hidden="true" />
              <kbd className="hidden 2xl:inline-block font-mono text-[9px] px-1 rounded bg-aether-text/[0.06] text-aether-muted">
                Ctrl K
              </kbd>
            </button>
          </NavTooltip>
          <div className="w-px h-3.5 bg-aether-border/50 mx-0.5" />
          <NavTooltip
            label="Atmosphere"
            description="Swap background video or wallpaper, adjust brightness, and play ambient music."
            align="center"
          >
            <button
              type="button"
              data-atmosphere-trigger="true"
              onClick={onToggleAtmosphere}
              className={`relative h-7 px-2 rounded-md flex items-center gap-1.5 text-xs hover:-translate-y-px active:translate-y-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                isAtmosphereOpen
                  ? 'bg-aether-text/[0.12] text-aether-text'
                  : 'text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.1]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-aether-primary" aria-hidden="true" />
              <span className="hidden xl:inline text-aether-text">Atmosphere</span>
              {activeWS?.bgSettings?.musicPlaying && activeWS?.bgSettings?.musicId && (
                <span className="w-1.5 h-1.5 rounded-full bg-aether-primary flex-shrink-0" />
              )}
            </button>
          </NavTooltip>
          <div className="w-px h-3.5 bg-aether-border/50 mx-0.5" />
          <NavTooltip
            label="Statistics & Report"
            description="View daily focus goal progress, streaks, distractions, and 7-day report."
            shortcut="Ctrl+Shift+S"
            align="center"
          >
            <button
              onClick={onOpenStats}
              aria-label="Statistics"
              className="h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.1] hover:-translate-y-px active:translate-y-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            >
              <BarChart2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </NavTooltip>
          <NavTooltip
            label={dueFlashcardsCount > 0 ? `Flashcards (${dueFlashcardsCount} due)` : 'Flashcards'}
            description="Review cards with SM-2 spaced repetition or generate drafts from notes & PDFs."
            align="center"
          >
            <button
              onClick={onOpenFlashcards}
              aria-label={dueFlashcardsCount > 0 ? `Flashcards (${dueFlashcardsCount} due)` : 'Flashcards'}
              className="relative h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.1] hover:-translate-y-px active:translate-y-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            >
              <Brain className="w-3.5 h-3.5" aria-hidden="true" />
              {dueFlashcardsCount > 0 && (
                <span className="absolute top-0.5 right-0.5 w-1.5 h-1.5 rounded-full bg-aether-primary" />
              )}
            </button>
          </NavTooltip>
          <NavTooltip
            label="Backup & Restore"
            description="Export or restore your workspaces, notes, stats, flashcards, and local files."
            align="center"
          >
            <button
              onClick={onOpenBackup}
              aria-label="Backup and Restore"
              className="h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.1] hover:-translate-y-px active:translate-y-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            >
              <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </NavTooltip>
          <NavTooltip
            label="Theme Forge"
            description="Customize accent colors, typography, panel blur, borders, and custom CSS."
            shortcut="Ctrl+Shift+F"
            align="right"
          >
            <button
              onClick={onOpenForge}
              aria-label="Theme Forge"
              className="h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.1] hover:-translate-y-px active:translate-y-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            >
              <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </NavTooltip>
          <NavTooltip
            label={activeThemeId === 'clean-light' ? 'Dark Mode' : 'Light Mode'}
            description="Switch quickly between dark and light workspace themes."
            align="right"
          >
            <button
              onClick={handleThemeToggle}
              aria-label="Toggle Light or Dark Theme"
              className="h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.1] hover:-translate-y-px active:translate-y-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            >
              {activeThemeId === 'clean-light' ? <Moon className="w-3.5 h-3.5" aria-hidden="true" /> : <Sun className="w-3.5 h-3.5" aria-hidden="true" />}
            </button>
          </NavTooltip>
          <NavTooltip
            label={isFullscreen ? 'Exit Fullscreen' : 'Fullscreen'}
            description="Hide toolbars and sidebars for distraction-free viewing."
            shortcut="F"
            align="right"
          >
            <button
              onClick={onToggleFullscreen}
              aria-label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
              className="h-7 w-7 rounded-md flex items-center justify-center text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.1] hover:-translate-y-px active:translate-y-0 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" aria-hidden="true" /> : <Maximize2 className="w-3.5 h-3.5" aria-hidden="true" />}
            </button>
          </NavTooltip>
        </div>

        {/* Offline / Install PWA Status */}
        <OfflineStatusBadge />

        {/* Single Primary Action: Share */}
        {activeWS && (
          <NavTooltip
            label={shareCopied ? 'Link Copied' : 'Share Workspace'}
            description="Copy a link with this workspace layout so others can open a copy."
            align="right"
          >
            <button
              onClick={handleShare}
              className={`h-8 px-3 text-xs font-medium rounded-lg flex items-center gap-1.5 transition-all shadow-sm hover:-translate-y-px active:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                shareCopied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-aether-primary hover:bg-aether-primary-hover text-white'
              }`}
            >
              {shareCopied ? <Check className="w-3.5 h-3.5" aria-hidden="true" /> : <Share2 className="w-3.5 h-3.5" aria-hidden="true" />}
              <span className="hidden md:inline">{shareCopied ? 'Copied' : 'Share'}</span>
            </button>
          </NavTooltip>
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
            <NavTooltip
              label="Log Out"
              description={
                isFocusLocked
                  ? 'End the active focus session before logging out.'
                  : `Saves your notes and video timestamps, then exits ${activeProfile.name}.`
              }
              align="right"
            >
              <button
                onClick={() => {
                  if (!isFocusLocked) logout();
                }}
                disabled={isFocusLocked}
                aria-label={isFocusLocked ? 'End focus session to log out' : `Log out of ${activeProfile.name}`}
                className={`h-8 w-8 rounded-lg flex items-center justify-center transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary ${
                  isFocusLocked
                    ? 'text-aether-muted/35 cursor-not-allowed'
                    : 'text-aether-muted hover:text-aether-text hover:bg-aether-text/[0.08] hover:-translate-y-px active:translate-y-0'
                }`}
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </NavTooltip>
          </div>
        )}
      </div>

    </header>
  );
};
