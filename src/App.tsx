import { useState, useEffect, useCallback, useRef, lazy, Suspense } from 'react';
import { useWorkspaceStore } from './store/useWorkspace';
import { useProductivityStore } from './store/useProductivity';
import { useProfileStore } from './store/useProfile';
import { getProfileViewMode, setProfileViewMode } from './utils/profileStorage';
import { isDistractionSuppressed } from './utils/focusSuppress';
import { syncSiteBlocker, clearSiteBlocker, pingExtension } from './utils/extensionBridge';
import { Header } from './components/Header';
import { Sidebar } from './components/Sidebar';
import { ProfileGate } from './components/panels/ProfileGate';
import { SafariNoticeBanner } from './components/SafariNoticeBanner';
import { OfflineStatusBadge } from './components/OfflineStatusBadge';
import { SceneShowcase } from './components/landing/SceneShowcase';
import { NotesRevisionShowcase } from './components/landing/NotesRevisionShowcase';
import { LaunchIntro } from './components/LaunchIntro';
import { BackgroundAtmosphere } from './components/canvas/BackgroundAtmosphere';
import { Minimize2, Maximize2, Layers, ArrowRight, Play, Lock, AlertTriangle, LogOut, CheckCircle2, CircleDot, XCircle, Puzzle, X, MonitorPlay, Image, FileText, Music, Palette, Timer, Globe, HardDrive, Loader2 } from 'lucide-react';

const Stage = lazy(() =>
  import('./components/canvas/Stage').then((m) => ({ default: m.Stage }))
);
const AtmosphereController = lazy(() =>
  import('./components/canvas/AtmosphereController').then((m) => ({ default: m.AtmosphereController }))
);
const TheForge = lazy(() =>
  import('./components/forge/TheForge').then((m) => ({ default: m.TheForge }))
);
const StatsPanel = lazy(() =>
  import('./components/panels/StatsPanel').then((m) => ({ default: m.StatsPanel }))
);
const PomodoroOverlay = lazy(() =>
  import('./components/panels/PomodoroOverlay').then((m) => ({ default: m.PomodoroOverlay }))
);
const EmergencyExitModal = lazy(() =>
  import('./components/panels/EmergencyExitModal').then((m) => ({ default: m.EmergencyExitModal }))
);
const ExtensionModal = lazy(() =>
  import('./components/panels/ExtensionModal').then((m) => ({ default: m.ExtensionModal }))
);
const BackupModal = lazy(() =>
  import('./components/panels/BackupModal').then((m) => ({ default: m.BackupModal }))
);
const TemplatesModal = lazy(() =>
  import('./components/panels/TemplatesModal').then((m) => ({ default: m.TemplatesModal }))
);
const CommandPalette = lazy(() =>
  import('./components/panels/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
const FlashcardsModal = lazy(() =>
  import('./components/panels/FlashcardsModal').then((m) => ({ default: m.FlashcardsModal }))
);

const OverlayFallback = () => (
  <div
    role="status"
    aria-label="Loading panel"
    className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-xs flex items-center justify-center pointer-events-none"
  >
    <div className="glass-panel border border-aether-border/60 rounded-xl px-4 py-2.5 flex items-center gap-2 text-xs text-aether-text shadow-xl">
      <Loader2 className="w-4 h-4 animate-spin text-aether-primary" aria-hidden="true" />
      <span>Loading...</span>
    </div>
  </div>
);

const StageFallback = () => (
  <div
    role="status"
    aria-label="Loading workspace"
    className="flex-1 flex items-center justify-center text-aether-muted"
  >
    <div className="flex items-center gap-2 text-xs">
      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      <span>Loading workspace...</span>
    </div>
  </div>
);

const formatTimer = (secs: number) => {
  const m = Math.floor(Math.max(0, secs) / 60);
  const s = Math.max(0, secs) % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
};

const formatTimeAway = (secs: number) => {
  if (secs < 60) return `${secs}s`;
  const h = Math.floor(secs / 3600);
  const m = Math.floor((secs % 3600) / 60);
  const s = secs % 60;
  if (h > 0) return `${h}h ${m}m ${s}s`;
  return s > 0 ? `${m}m ${s}s` : `${m}m`;
};

function App() {
  const {
    importWorkspaceFromHash,
    workspaces,
    setActiveWorkspace,
    activeWorkspaceId,
    createWorkspaceFromTemplate,
    applyTemplateToActiveWorkspace,
  } = useWorkspaceStore();
  const {
    pomodoro,
    stats,
    blockedSites,
    pendingSessionReview,
    reviewSessionOutcome,
    dismissSessionReview,
    emergencyExitFocus,
    tickPomodoro,
    startPomodoro,
    pausePomodoro,
    logDistraction
  } = useProductivityStore();
  const { profiles, activeProfileId, logout } = useProfileStore();
  const activeProfile = profiles.find((p) => p.id === activeProfileId) || null;
  
  const [viewMode, setViewModeState] = useState<'landing' | 'dashboard'>(() => getProfileViewMode(activeProfileId));
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [forgeOpen, setForgeOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [pomodoroOpen, setPomodoroOpen] = useState(false);
  const [emergencyExitOpen, setEmergencyExitOpen] = useState(false);
  const [extensionModalOpen, setExtensionModalOpen] = useState(false);
  const [backupModalOpen, setBackupModalOpen] = useState(false);
  const [templatesModalOpen, setTemplatesModalOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [flashcardsOpen, setFlashcardsOpen] = useState(false);
  const [restoreNonce, setRestoreNonce] = useState(0);
  const [showLaunchIntro, setShowLaunchIntro] = useState<boolean>(() => {
    try {
      return window.sessionStorage.getItem('genztv-launch-intro-shown') !== '1';
    } catch {
      return true;
    }
  });

  const handleLaunchIntroComplete = useCallback(() => {
    try {
      window.sessionStorage.setItem('genztv-launch-intro-shown', '1');
    } catch {
      // ignore storage errors
    }
    setShowLaunchIntro(false);
  }, []);
  const [atmosphereOpen, setAtmosphereOpen] = useState(false);
  const [atmosphereAnchor, setAtmosphereAnchor] = useState<'navbar' | 'fab'>('navbar');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showIntro, setShowIntro] = useState(false);
  const [tabSwitchAwaySeconds, setTabSwitchAwaySeconds] = useState<number | null>(null);

  const isFocusLocked =
    Boolean(activeProfileId) && viewMode === 'dashboard' && pomodoro.isActive && pomodoro.type === 'focus';
  const prevFocusLockedRef = useRef(false);
  const isFocusLockedRef = useRef(isFocusLocked);
  const tabLeftAtRef = useRef<number | null>(null);

  useEffect(() => {
    isFocusLockedRef.current = isFocusLocked;
  }, [isFocusLocked]);

  // Reset UI overlays and restore viewMode whenever the active profile changes
  useEffect(() => {
    setViewModeState(getProfileViewMode(activeProfileId));
    setForgeOpen(false);
    setStatsOpen(false);
    setPomodoroOpen(false);
    setEmergencyExitOpen(false);
    setBackupModalOpen(false);
    setTemplatesModalOpen(false);
    setCommandPaletteOpen(false);
    setFlashcardsOpen(false);
    setAtmosphereOpen(false);
    setShowIntro(false);
    setTabSwitchAwaySeconds(null);
    tabLeftAtRef.current = null;
  }, [activeProfileId]);

  const setViewMode = useCallback((mode: 'landing' | 'dashboard') => {
    setViewModeState(mode);
    setProfileViewMode(useProfileStore.getState().activeProfileId, mode);
  }, []);

  // Drive Pomodoro clock from App (based on endsAt timestamp, ticks every 500ms for accuracy)
  useEffect(() => {
    if (!pomodoro.isActive) return;
    tickPomodoro();
    const interval = window.setInterval(() => {
      tickPomodoro();
    }, 500);
    return () => window.clearInterval(interval);
  }, [pomodoro.isActive, tickPomodoro]);

  // Auto-Resume: save notes, video positions, and active state regularly & on pagehide
  useEffect(() => {
    if (!activeProfileId) return;

    const flushAll = () => {
      window.dispatchEvent(new Event('genztv:flush-save'));
      const prod = useProductivityStore.getState();
      if (prod.pomodoro.isActive && typeof prod.pomodoro.endsAt === 'number') {
        prod.tickPomodoro();
      }
    };

    const interval = window.setInterval(flushAll, 10000);
    window.addEventListener('pagehide', flushAll);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', flushAll);
    };
  }, [activeProfileId]);

  // Focus Lock: auto-enter fullscreen when a focus timer starts
  useEffect(() => {
    const wasLocked = prevFocusLockedRef.current;
    prevFocusLockedRef.current = isFocusLocked;
    if (isFocusLocked && !wasLocked && !document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {
        // Browsers may block fullscreen without a direct user gesture;
        // the "Return to focus" overlay will offer a click button instead.
      });
    }
  }, [isFocusLocked]);

  // Site Blocker: sync blockedSites to Chrome extension ONLY while focus is running
  useEffect(() => {
    let active = true;
    const sync = async () => {
      const ext = await pingExtension();
      if (!active || !ext.installed) return;
      if (isFocusLocked && blockedSites && blockedSites.length > 0 && typeof pomodoro.endsAt === 'number') {
        await syncSiteBlocker({
          active: true,
          endsAt: pomodoro.endsAt,
          domains: blockedSites,
        });
      } else {
        await clearSiteBlocker();
      }
    };
    sync();
    return () => {
      active = false;
    };
  }, [isFocusLocked, pomodoro.endsAt, blockedSites, activeProfileId]);

  // Focus Lock: warn before closing or reloading tab
  useEffect(() => {
    if (!isFocusLocked) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isFocusLocked]);

  // Tab-Switch Penalty: pause timer and log a distraction when leaving tab during focus
  // (skipped when suppressed by intentional WebsiteEmbed popup/extension actions)
  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (isDistractionSuppressed()) {
          return;
        }
        if (isFocusLockedRef.current && tabLeftAtRef.current === null) {
          tabLeftAtRef.current = Date.now();
          pausePomodoro();
          logDistraction();
        }
      } else if (tabLeftAtRef.current !== null) {
        const awaySeconds = Math.max(0, Math.round((Date.now() - tabLeftAtRef.current) / 1000));
        tabLeftAtRef.current = null;
        setTabSwitchAwaySeconds(awaySeconds);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [pausePomodoro, logDistraction]);

  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
    };
  }, []);

  const toggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch((err) => {
        console.error("Error entering fullscreen:", err);
      });
    } else {
      document.exitFullscreen().catch((err) => {
        console.error("Error exiting fullscreen:", err);
      });
    }
  }, []);

  const handleGoHome = useCallback(() => {
    if (document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }
    setViewMode('landing');
  }, [setViewMode]);

  // Check URL hash for shared workspaces on mount (only once a profile is active)
  useEffect(() => {
    const handleHash = () => {
      if (!activeProfileId) return;
      const hash = window.location.hash;
      if (hash && hash.startsWith('#layout=')) {
        const layoutHash = hash.replace('#layout=', '');
        const success = importWorkspaceFromHash(layoutHash);
        if (success) {
          setViewMode('dashboard');
          // Strip the hash from the browser address bar to clean the view URL
          window.history.replaceState(null, '', window.location.pathname);
        } else {
          alert("Import failed. The shared URL link appears to be invalid or broken.");
        }
      }
    };

    handleHash();
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, [activeProfileId, importWorkspaceFromHash, setViewMode]);

  // Keyboard shortcut listener
  useEffect(() => {
    const handleShortcuts = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();

      // In dashboard mode, block Ctrl+R, Cmd+R and F5 (even inside inputs/editors)
      if (viewMode === 'dashboard') {
        if (((e.ctrlKey || e.metaKey) && !e.altKey && key === 'r') || e.key === 'F5') {
          e.preventDefault();
          return;
        }
        // Ctrl/Cmd + K: Toggle Command Palette (works anywhere in dashboard)
        if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && key === 'k') {
          e.preventDefault();
          setCommandPaletteOpen((prev) => !prev);
          return;
        }
      }

      // Avoid firing workspace shortcuts when writing in inputs, textareas, or contentEditable
      const activeEl = document.activeElement as HTMLElement | null;
      const tag = (activeEl?.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || activeEl?.isContentEditable) return;

      // Ctrl/Cmd + Shift + F: Toggle The Forge
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && key === 'f') {
        e.preventDefault();
        setForgeOpen(prev => !prev);
      }
      
      // Ctrl/Cmd + Shift + P: Toggle Pomodoro
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && key === 'p') {
        e.preventDefault();
        setPomodoroOpen(prev => !prev);
      }

      // Ctrl/Cmd + Shift + S: Toggle Watch Stats
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && key === 's') {
        e.preventDefault();
        setStatsOpen(prev => !prev);
      }

      // F key: Toggle Fullscreen/Focus Mode (YouTube-like)
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && key === 'f') {
        e.preventDefault();
        toggleFullscreen();
      }
    };

    window.addEventListener('keydown', handleShortcuts);
    return () => window.removeEventListener('keydown', handleShortcuts);
  }, [toggleFullscreen, viewMode]);

  const handleStartFree = () => {
    // Select first workspace
    if (workspaces.length > 0) {
      setActiveWorkspace(workspaces[0].id);
    }
    setViewMode('dashboard');
  };

  const handleLoadDemoWS = (id: string) => {
    setActiveWorkspace(id);
    setViewMode('dashboard');
  };

  if (showLaunchIntro) {
    return <LaunchIntro onComplete={handleLaunchIntroComplete} />;
  }

  // Show Local Profile Gate when logged out
  if (!activeProfileId || !activeProfile) {
    return (
      <div className="min-h-screen w-screen flex flex-col bg-[#07070a]">
        <SafariNoticeBanner />
        <div className="flex-1 flex flex-col">
          <ProfileGate />
        </div>
      </div>
    );
  }

  // RENDER LANDING PAGE VIEWPORT
  if (viewMode === 'landing') {
    return (
      <div key={activeProfileId} className="min-h-screen bg-[#07070a] text-aether-text flex flex-col font-sans select-none overflow-y-auto">
        <SafariNoticeBanner />
        {/* Animated ambient gradient background shapes */}
        <div className="absolute inset-0 overflow-hidden pointer-events-none z-0">
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] rounded-full bg-aether-primary/5 blur-[120px] animate-pulse" />
          <div className="absolute bottom-[20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-purple-500/5 blur-[150px]" />
        </div>

        {/* Navigation header */}
        <nav className="h-16 w-full bg-[#07070a]/60 backdrop-blur-md border-b border-aether-border/10 px-6 sm:px-12 flex items-center justify-between z-30 sticky top-0">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-[4px] bg-aether-primary flex items-center justify-center shadow-lg shadow-aether-primary/20">
                <span className="text-white font-black text-sm tracking-tighter">gZ</span>
              </div>
              <span className="font-bold text-sm tracking-wider uppercase text-aether-text font-serif">
                genZtv
              </span>
            </div>
            <button
              type="button"
              onClick={() => setExtensionModalOpen(true)}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-[4px] bg-white/5 hover:bg-white/10 border border-aether-border/20 text-aether-muted hover:text-aether-text transition-all flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
              title="Install or manage the genZtv Browser Extension"
            >
              <Puzzle className="w-3.5 h-3.5 text-aether-primary" aria-hidden="true" />
              <span className="hidden sm:inline">Extension</span>
            </button>
            <button
              type="button"
              onClick={() => setBackupModalOpen(true)}
              className="px-2.5 py-1.5 text-xs font-semibold rounded-[4px] bg-white/5 hover:bg-white/10 border border-aether-border/20 text-aether-muted hover:text-aether-text transition-all flex items-center gap-1.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-aether-primary"
              title="Export or import a full profile backup"
            >
              <HardDrive className="w-3.5 h-3.5 text-aether-primary" aria-hidden="true" />
              <span className="hidden sm:inline">Backup</span>
            </button>
          </div>
          <div className="flex items-center gap-2">
            <OfflineStatusBadge />
            <button
              onClick={logout}
              className="px-3 py-2 text-xs font-semibold rounded-[4px] bg-white/5 border border-aether-border/20 text-aether-muted hover:text-aether-text hover:bg-white/10 transition-all flex items-center gap-1.5"
              title={`Log out of ${activeProfile.name}`}
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{activeProfile.name}</span>
            </button>
            <button
              onClick={handleStartFree}
              className="px-5 py-2 text-xs font-bold rounded-[4px] bg-aether-primary text-white hover:bg-aether-primary-hover hover:shadow-lg hover:shadow-aether-primary/25 transition-all hover:scale-[1.02] active:scale-[0.98]"
            >
              Launch Canvas
            </button>
          </div>
        </nav>

        {/* Hero Section */}
        <main className="max-w-6xl mx-auto w-full px-6 pt-12 pb-8 flex flex-col md:grid md:grid-cols-12 md:gap-16 items-center md:items-start text-left z-10">
          {/* Left Column: Asymmetric headline & CTAs */}
          <div className="md:col-span-7 flex flex-col gap-6 items-start">
            
            <h1 className="text-5xl md:text-7xl font-bold font-serif text-aether-text leading-[1.05] tracking-tight max-w-2xl">
              Your Universe. <br />
              Your Canvas. <br />
              Your Command.
            </h1>

            <p className="text-base md:text-lg text-aether-muted max-w-xl leading-relaxed font-sans mt-2">
              Unify multiple YouTube loops, document frames, notes, and ambient controllers on a fluid, zoomable grid. Dim background brightness, adjust layouts, and build the ultimate visual command deck.
            </p>

            <div className="flex flex-col sm:flex-row gap-3 mt-4 w-full sm:w-auto">
              <button
                onClick={handleStartFree}
                className="px-8 py-3.5 text-sm font-bold rounded-[4px] bg-aether-primary text-white hover:bg-aether-primary-hover transition-all shadow-lg shadow-aether-primary/20 hover:scale-[1.02] active:scale-[0.98] flex items-center justify-center gap-2"
              >
                Start Free Workspace <ArrowRight className="w-4 h-4" />
              </button>
              <button
                onClick={() => setShowIntro(true)}
                className="px-8 py-3.5 text-sm font-bold rounded-[4px] border border-aether-border/30 text-aether-muted hover:text-aether-text hover:border-aether-border/60 transition-all flex items-center justify-center gap-2"
              >
                How it Works
              </button>
            </div>
          </div>

          {/* Right Column: Dynamic Editorial Cards for Presets */}
          <div className="md:col-span-5 w-full mt-12 md:mt-0 flex flex-col gap-4">
            <h2 className="text-xs font-bold text-aether-primary/70 uppercase tracking-widest font-sans mb-1 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5" /> Workspace Presets
            </h2>
            <div className="flex flex-col gap-4">
              {workspaces.map((ws) => (
                <div
                  key={ws.id}
                  onClick={() => handleLoadDemoWS(ws.id)}
                  className="p-5 rounded-[4px] bg-aether-surface/40 backdrop-blur-sm border border-aether-border/15 hover:border-aether-primary/45 cursor-pointer text-left transition-all hover:translate-y-[-3px] shadow-lg flex flex-col group"
                >
                  {ws.thumbnailUrl && (
                    <div className="w-full h-36 overflow-hidden rounded-[2px] mb-4 bg-black/30 relative">
                      <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent z-10" />
                      <img 
                        src={ws.thumbnailUrl} 
                        alt={ws.name} 
                        className="w-full h-full object-cover opacity-75 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500" 
                      />
                      <div className="absolute bottom-3 left-3 z-20 flex items-center gap-1.5 bg-black/60 px-2 py-0.5 rounded text-[9px] text-white border border-white/5 font-mono">
                        <Play className="w-2.5 h-2.5 fill-current text-aether-primary" />
                        Click to Load Preset
                      </div>
                    </div>
                  )}
                  <div className="flex items-center justify-between">
                    <h3 className="text-lg font-bold text-aether-text font-serif group-hover:text-aether-primary transition-colors">{ws.name}</h3>
                    <span className="text-[10px] text-aether-muted font-mono bg-black/40 border border-white/5 px-2 py-0.5 rounded-[2px]">{ws.tiles.length} panels</span>
                  </div>
                  <p className="text-xs text-aether-muted mt-1 leading-relaxed">
                    {ws.id === 'study-workspace' 
                      ? 'Loads a side-by-side splitscreen with Lo-Fi background loops and study notes for focus sessions.'
                      : 'Loads twin video player panes. Perfect for tracking side-by-side tutorials or comparative watching.'}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </main>

        {/* Alternating Illustrated Story Sections (keeping real UI preset mockup in Hero) */}
        <div className="w-full border-t border-aether-border/10 mt-8 z-10 divide-y divide-aether-border/10">
          {/* 1. Study Desk Scene — Image Left */}
          <SceneShowcase
            id="scene-workspace"
            eyebrow="Your Study Desk"
            title="Everything open, calmly arranged"
            description="Replace tab overload with one cohesive night workspace. Combine lecture videos, local PDFs, docs, and notes side by side over a dimmed ambient scene."
            bullets={[
              'Ready-made Lecture + Notes, Coding, and Exam Revision templates',
              'Ctrl/Cmd+K instant search across workspaces, tiles, notes, and files',
              'Local-first backups with undo & recently closed tile recovery',
            ]}
            imageSrc="/landing/scene-desk.webp"
            imageAlt="3D dark night study desk with a glowing laptop and wide monitor, warm amber desk lamp, potted green plant, and steaming ceramic coffee mug under subtle crimson and violet rim light"
            imageSide="left"
            overlays={{
              lamp: { top: '26%', left: '27%', size: '34%' },
              steam: { bottom: '29%', right: '6%' },
              screenGlow: { top: '42%', left: '67%', width: '44%', height: '46%', color: 'mixed' },
              dust: true,
            }}
            ctaLabel="Launch Workspace"
            onCtaClick={handleStartFree}
          />

          {/* 2. Deep Focus Scene — Image Right */}
          <SceneShowcase
            id="scene-focus"
            eyebrow="Deep Focus"
            title="Put distractions away and lock in"
            description="Set your session task and start Focus Lock. genZtv tracks time away, blocks distracting sites via the optional browser extension, and builds your daily streak."
            bullets={[
              'Fullscreen Focus Lock with deliberate 30-second Emergency Exit',
              'Daily focus goals, local-date streaks, and 7-day weekly report',
              'Optional Focus Site Blocker that auto-unblocks when focus ends',
            ]}
            imageSrc="/landing/scene-focus.webp"
            imageAlt="Anonymous student seen from behind at a dark night study desk facing a softly glowing monitor, with a smartphone placed face down on the desk corner under warm lamp light and crimson-violet accents"
            imageSide="right"
            overlays={{
              lamp: { top: '34%', left: '18%', size: '30%' },
              screenGlow: { top: '42%', left: '68%', width: '40%', height: '48%', color: 'violet' },
              dust: true,
            }}
            ctaLabel="Start a Focus Session"
            onCtaClick={handleStartFree}
          />

          {/* 3. Notes & Revision Scene — Left (CSS 3D floating cards — awaiting image quota reset for optional 3D render) */}
          <NotesRevisionShowcase onStartClick={handleStartFree} />
        </div>

        {/* Feature Highlights Grid Section */}
        <section className="max-w-6xl mx-auto w-full px-6 py-16 border-t border-aether-border/10 mt-12 z-10">
          <div className="text-center max-w-xl mx-auto mb-12 flex flex-col items-center">
            <span className="text-[9px] font-bold text-aether-primary uppercase tracking-widest mb-1.5">Capabilities</span>
            <h2 className="text-3xl md:text-4xl font-bold font-serif text-aether-text leading-tight">
              Crafted for Visual Focus
            </h2>
            <div className="w-12 h-0.5 bg-aether-primary mt-3" />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {/* Feature 1 — Unified Media */}
            <div className="rounded-[4px] bg-aether-surface/20 border border-aether-border/10 flex flex-col overflow-hidden hover:border-aether-primary/30 hover:-translate-y-1 transition-all duration-300 group">
              <div className="w-full h-40 overflow-hidden">
                <img src="/feature_media.png" alt="Unified Media" className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500" />
              </div>
              <div className="p-5 flex flex-col gap-2">
                <h3 className="text-sm font-bold text-aether-text uppercase tracking-wider font-sans">
                  Unified Media
                </h3>
                <p className="text-xs text-aether-muted leading-relaxed">
                  Add YouTube loops and local file players. Double click, zoom, and pan across player boards. Controls auto-hide on mouse leave.
                </p>
              </div>
            </div>

            {/* Feature 2 — Atmosphere Control */}
            <div className="rounded-[4px] bg-aether-surface/20 border border-aether-border/10 flex flex-col overflow-hidden hover:border-aether-primary/30 hover:-translate-y-1 transition-all duration-300 group">
              <div className="w-full h-40 overflow-hidden">
                <img src="/feature_atmosphere.png" alt="Atmosphere Control" className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500" />
              </div>
              <div className="p-5 flex flex-col gap-2">
                <h3 className="text-sm font-bold text-aether-text uppercase tracking-wider font-sans">
                  Atmosphere Control
                </h3>
                <p className="text-xs text-aether-muted leading-relaxed">
                  Dim background video or wallpaper brightness to make focus tiles pop. Play ambient music playlists directly underneath.
                </p>
              </div>
            </div>

            {/* Feature 3 — Aether Forge */}
            <div className="rounded-[4px] bg-aether-surface/20 border border-aether-border/10 flex flex-col overflow-hidden hover:border-aether-primary/30 hover:-translate-y-1 transition-all duration-300 group">
              <div className="w-full h-40 overflow-hidden">
                <img src="/feature_forge.png" alt="Aether Forge" className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500" />
              </div>
              <div className="p-5 flex flex-col gap-2">
                <h3 className="text-sm font-bold text-aether-text uppercase tracking-wider font-sans">
                  Aether Forge
                </h3>
                <p className="text-xs text-aether-muted leading-relaxed">
                  Create workspace themes. Tune primary colors, fonts, border glows, panel roundedness, and grid layouts on the fly.
                </p>
              </div>
            </div>

            {/* Feature 4 — Focus Overlays */}
            <div className="rounded-[4px] bg-aether-surface/20 border border-aether-border/10 flex flex-col overflow-hidden hover:border-aether-primary/30 hover:-translate-y-1 transition-all duration-300 group">
              <div className="w-full h-40 overflow-hidden">
                <img src="/feature_focus.png" alt="Focus Overlays" className="w-full h-full object-cover opacity-80 group-hover:opacity-100 group-hover:scale-105 transition-all duration-500" />
              </div>
              <div className="p-5 flex flex-col gap-2">
                <h3 className="text-sm font-bold text-aether-text uppercase tracking-wider font-sans">
                  Focus Overlays
                </h3>
                <p className="text-xs text-aether-muted leading-relaxed">
                  Stay efficient with a floating Pomodoro overlay, watch duration metrics, and customizable workspace hotkeys.
                </p>
              </div>
            </div>
          </div>
        </section>



        <footer className="py-8 border-t border-aether-border/10 text-center text-[10px] text-aether-muted mt-auto bg-black/20">
          genZtv Platform — Build your workspaces. Launch your canvas.
        </footer>

        {/* ── INTRO MODAL ── */}
        {showIntro && (
          <div
            className="fixed inset-0 z-[999] flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm"
            onClick={() => setShowIntro(false)}
          >
            <div
              className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto bg-[#0d0d12] border border-white/10 rounded-xl shadow-2xl"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Header */}
              <div className="sticky top-0 z-10 bg-[#0d0d12]/95 backdrop-blur-md border-b border-white/8 px-8 py-5 flex items-center justify-between">
                <div>
                  <p className="text-[10px] text-aether-primary uppercase tracking-widest font-bold mb-0.5">Your Complete Guide</p>
                  <h2 className="text-xl font-bold text-aether-text font-serif">Everything genZtv Can Do</h2>
                </div>
                <button
                  onClick={() => setShowIntro(false)}
                  className="w-8 h-8 rounded-full bg-white/5 hover:bg-white/10 flex items-center justify-center transition-colors border border-white/10"
                >
                  <X className="w-4 h-4 text-aether-muted" />
                </button>
              </div>

              {/* Steps */}
              <div className="px-8 py-6 flex flex-col gap-0">

                {/* Step 1 */}
                <div className="flex gap-5 py-6 border-b border-white/5">
                  <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-red-500/10 border border-red-500/20 flex items-center justify-center">
                    <MonitorPlay className="w-5 h-5 text-red-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-bold text-red-400/70 uppercase tracking-widest">Step 01</span>
                    </div>
                    <h3 className="text-sm font-bold text-aether-text mb-1.5">Drop <span className="text-red-400">YouTube Videos</span> onto your Canvas</h3>
                    <p className="text-xs text-aether-muted leading-relaxed">
                      Click <strong className="text-aether-text">+ Add Tile → YouTube Video</strong> and paste any YouTube link. Your video plays inside a draggable, resizable panel. Stack as many as you need — study session? Two videos side by side. Tutorials? Four at once. <strong className="text-aether-text">No limits.</strong>
                    </p>
                  </div>
                </div>

                {/* Step 2 */}
                <div className="flex gap-5 py-6 border-b border-white/5">
                  <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center">
                    <FileText className="w-5 h-5 text-blue-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-bold text-blue-400/70 uppercase tracking-widest">Step 02</span>
                    </div>
                    <h3 className="text-sm font-bold text-aether-text mb-1.5">Play <span className="text-blue-400">Local Files</span> from your Device</h3>
                    <p className="text-xs text-aether-muted leading-relaxed">
                      Add <strong className="text-aether-text">Local Video or PDF tiles</strong> to play videos stored on your computer — no upload needed. PDFs render inline, perfectly readable alongside your notes. Your files stay <strong className="text-aether-text">100% private</strong> — nothing leaves your device.
                    </p>
                  </div>
                </div>

                {/* Step 3 */}
                <div className="flex gap-5 py-6 border-b border-white/5">
                  <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center">
                    <Music className="w-5 h-5 text-amber-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-bold text-amber-400/70 uppercase tracking-widest">Step 03</span>
                    </div>
                    <h3 className="text-sm font-bold text-aether-text mb-1.5">Set a <span className="text-amber-400">Background Atmosphere</span></h3>
                    <p className="text-xs text-aether-muted leading-relaxed">
                      Open the <strong className="text-aether-text">Atmosphere Panel</strong> (cloud icon, bottom-left) to set a background YouTube loop — lo-fi beats, rain sounds, anything. Use the <strong className="text-aether-text">Brightness slider</strong> to dim it so your content tiles pop. The video plays silently behind everything like a wallpaper.
                    </p>
                  </div>
                </div>

                {/* Step 4 */}
                <div className="flex gap-5 py-6 border-b border-white/5">
                  <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center">
                    <Image className="w-5 h-5 text-emerald-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-bold text-emerald-400/70 uppercase tracking-widest">Step 04</span>
                    </div>
                    <h3 className="text-sm font-bold text-aether-text mb-1.5">Use an <span className="text-emerald-400">Image Wallpaper</span> instead</h3>
                    <p className="text-xs text-aether-muted leading-relaxed">
                      Prefer a still background? Switch to <strong className="text-aether-text">Image mode</strong> in the Atmosphere panel and paste a direct image URL or <strong className="text-aether-text">drag-and-drop</strong> a file from your desktop. Brightness control works here too — make it as subtle or bold as you like.
                    </p>
                  </div>
                </div>

                {/* Step 5 */}
                <div className="flex gap-5 py-6 border-b border-white/5">
                  <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-violet-500/10 border border-violet-500/20 flex items-center justify-center">
                    <FileText className="w-5 h-5 text-violet-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-bold text-violet-400/70 uppercase tracking-widest">Step 05</span>
                    </div>
                    <h3 className="text-sm font-bold text-aether-text mb-1.5">Take <span className="text-violet-400">Live Notes</span> right on the canvas</h3>
                    <p className="text-xs text-aether-muted leading-relaxed">
                      Add a <strong className="text-aether-text">Note tile</strong> and write in full Markdown — headings, bullet lists, bold, code blocks. Notes auto-save as you type. Position them exactly where you need them — right next to the video you're studying from.
                    </p>
                  </div>
                </div>

                {/* Step 6 */}
                <div className="flex gap-5 py-6 border-b border-white/5">
                  <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center">
                    <Globe className="w-5 h-5 text-cyan-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-bold text-cyan-400/70 uppercase tracking-widest">Step 06</span>
                    </div>
                    <h3 className="text-sm font-bold text-aether-text mb-1.5">Embed <span className="text-cyan-400">Websites &amp; Tools</span> as Panels</h3>
                    <p className="text-xs text-aether-muted leading-relaxed">
                      Add a <strong className="text-aether-text">Website tile</strong> and paste any URL — a Google Doc, a Figma file, a live coding sandbox, anything. It embeds as a live interactive frame right inside your workspace. Resize it. Drag it. Done.
                    </p>
                  </div>
                </div>

                {/* Step 7 */}
                <div className="flex gap-5 py-6 border-b border-white/5">
                  <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-pink-500/10 border border-pink-500/20 flex items-center justify-center">
                    <Palette className="w-5 h-5 text-pink-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-bold text-pink-400/70 uppercase tracking-widest">Step 07</span>
                    </div>
                    <h3 className="text-sm font-bold text-aether-text mb-1.5">Style Everything with <span className="text-pink-400">Aether Forge</span></h3>
                    <p className="text-xs text-aether-muted leading-relaxed">
                      Hit <kbd className="bg-black/50 px-1.5 py-0.5 rounded border border-white/10 font-bold text-pink-400 text-[10px] font-mono">⌘⇧F</kbd> to open <strong className="text-aether-text">The Forge</strong>. Change the primary color, font, panel border style, tile roundness, and more — all live, no reload. Make it yours.
                    </p>
                  </div>
                </div>

                {/* Step 8 */}
                <div className="flex gap-5 py-6">
                  <div className="flex-shrink-0 w-10 h-10 rounded-lg bg-orange-500/10 border border-orange-500/20 flex items-center justify-center">
                    <Timer className="w-5 h-5 text-orange-400" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 mb-1">
                      <span className="text-[9px] font-bold text-orange-400/70 uppercase tracking-widest">Step 08</span>
                    </div>
                    <h3 className="text-sm font-bold text-aether-text mb-1.5">Stay in the Zone with <span className="text-orange-400">Focus Tools</span></h3>
                    <p className="text-xs text-aether-muted leading-relaxed">
                      Press <kbd className="bg-black/50 px-1.5 py-0.5 rounded border border-white/10 font-bold text-orange-400 text-[10px] font-mono">⌘⇧P</kbd> for the <strong className="text-aether-text">Pomodoro Timer</strong> overlay — floating, unobtrusive, always visible. Hit <kbd className="bg-black/50 px-1.5 py-0.5 rounded border border-white/10 font-bold text-orange-400 text-[10px] font-mono">F</kbd> to go <strong className="text-aether-text">Fullscreen Focus Mode</strong> — the UI disappears and only your content remains. Press again to exit.
                    </p>
                  </div>
                </div>

              </div>

              {/* Footer CTA */}
              <div className="sticky bottom-0 bg-[#0d0d12]/95 backdrop-blur-md border-t border-white/8 px-8 py-4 flex items-center justify-between">
                <p className="text-[10px] text-aether-muted">Your workspace is saved automatically in your browser.</p>
                <button
                  onClick={() => { setShowIntro(false); handleStartFree(); }}
                  className="px-6 py-2.5 text-xs font-bold rounded-[4px] bg-aether-primary text-white hover:bg-aether-primary-hover transition-all flex items-center gap-2 shadow-lg shadow-aether-primary/20"
                >
                  Let's Go <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        )}

        {extensionModalOpen && (
          <Suspense fallback={<OverlayFallback />}>
            <ExtensionModal onClose={() => setExtensionModalOpen(false)} />
          </Suspense>
        )}

        {backupModalOpen && (
          <Suspense fallback={<OverlayFallback />}>
            <BackupModal
              profileId={activeProfile.id}
              profileName={activeProfile.name}
              profileCreatedAt={activeProfile.createdAt}
              isFocusLocked={false}
              onRestored={(restoredMode) => {
                setRestoreNonce((n) => n + 1);
                setViewMode(restoredMode);
              }}
              onClose={() => setBackupModalOpen(false)}
            />
          </Suspense>
        )}
      </div>
    );
  }

  const activeWS = workspaces.find((w) => w.id === activeWorkspaceId);

  // RENDER CANVAS DASHBOARD VIEWPORT
  return (
    <div 
      key={`${activeProfileId}-${restoreNonce}`}
      className={`h-screen w-screen flex flex-col overflow-hidden font-sans select-none text-aether-text relative bg-transparent`}
    >
      <SafariNoticeBanner />
      {/* Play background media globally under full screen layout */}
      <BackgroundAtmosphere />
      
      {/* Top Header Controls bar */}
      {!isFullscreen && (
        <Header 
          onGoHome={handleGoHome}
          onOpenSearch={() => setCommandPaletteOpen(true)}
          onOpenFlashcards={() => setFlashcardsOpen(true)}
          onOpenExtension={() => setExtensionModalOpen(true)}
          onOpenBackup={() => setBackupModalOpen(true)}
          onToggleAtmosphere={() => {
            if (atmosphereOpen && atmosphereAnchor === 'navbar') {
              setAtmosphereOpen(false);
            } else {
              setAtmosphereAnchor('navbar');
              setAtmosphereOpen(true);
            }
          }}
          isAtmosphereOpen={atmosphereOpen && atmosphereAnchor === 'navbar'}
          onOpenStats={() => setStatsOpen(true)}
          onOpenPomodoro={() => setPomodoroOpen(true)}
          onOpenForge={() => setForgeOpen(!forgeOpen)}
          onToggleFullscreen={toggleFullscreen}
          isFullscreen={isFullscreen}
        />
      )}

      {/* Atmosphere Controller (synced between navbar button and bottom-right pill) */}
      <Suspense fallback={null}>
        <AtmosphereController
          isOpen={atmosphereOpen}
          anchor={atmosphereAnchor}
          hideFab={isFullscreen}
          onToggleFromFab={() => {
            if (atmosphereOpen && atmosphereAnchor === 'fab') {
              setAtmosphereOpen(false);
            } else {
              setAtmosphereAnchor('fab');
              setAtmosphereOpen(true);
            }
          }}
          onClose={() => setAtmosphereOpen(false)}
        />
      </Suspense>

      {/* Main shell: Sidebar + Workspace Stage + Theme Forge */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        
        {/* Left Side Navigation */}
        {!isFullscreen && (
          <Sidebar 
            isOpen={sidebarOpen}
            onToggle={() => setSidebarOpen(!sidebarOpen)}
            onOpenTemplates={() => setTemplatesModalOpen(true)}
          />
        )}

        {/* Central Stage Canvas */}
        <Suspense fallback={<StageFallback />}>
          <Stage onOpenTemplates={() => setTemplatesModalOpen(true)} />
        </Suspense>

        {/* Right side Forge Customization panel */}
        {!isFullscreen && forgeOpen && (
          <Suspense fallback={<OverlayFallback />}>
            <TheForge onClose={() => setForgeOpen(false)} />
          </Suspense>
        )}
      </div>

      {/* Floating Exit Fullscreen FAB (plus live timer badge when focus lock is active) */}
      {isFullscreen && (
        <div className="fixed bottom-4 right-4 z-50 flex items-center gap-2 pointer-events-auto">
          {isFocusLocked && (
            <div className="flex items-center gap-2 px-3 py-2 rounded-full bg-black/75 border border-aether-primary/40 text-aether-primary font-mono text-xs font-bold backdrop-blur-sm shadow-lg max-w-[320px]">
              <Lock className="w-3.5 h-3.5 flex-shrink-0" />
              {pomodoro.currentTask && (
                <span className="font-sans font-medium text-aether-text truncate max-w-[140px]">
                  {pomodoro.currentTask}
                </span>
              )}
              <span>{formatTimer(pomodoro.duration)}</span>
              <button
                onClick={() => setEmergencyExitOpen(true)}
                className="px-2 py-0.5 rounded-full bg-red-500/20 hover:bg-red-500/35 border border-red-500/40 text-red-200 text-[10px] font-sans font-bold transition-colors flex-shrink-0"
                title="Emergency Exit Focus (requires reason & 30s wait)"
              >
                Exit
              </button>
            </div>
          )}
          <button
            onClick={toggleFullscreen}
            className="p-2.5 rounded-full bg-black/60 hover:bg-black/85 border border-white/15 text-aether-text hover:text-aether-primary transition-all shadow-lg hover:scale-110 active:scale-95 group flex items-center gap-1.5 cursor-pointer backdrop-blur-sm"
            title="Exit Fullscreen Mode (F)"
          >
            <Minimize2 className="w-4 h-4" />
            <span className="text-[10px] uppercase font-bold tracking-wider opacity-0 group-hover:opacity-100 max-w-0 group-hover:max-w-[100px] transition-all duration-300 overflow-hidden whitespace-nowrap">
              Exit Focus
            </span>
          </button>
        </div>
      )}

      {/* Post-Focus Session Task Review Modal */}
      {pendingSessionReview && (
        <div className="fixed inset-0 z-[120] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none">
          <div className="w-full max-w-sm bg-aether-surface border border-aether-primary/40 rounded-xl shadow-2xl p-6 text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>
            <div className="space-y-1">
              <h2 className="text-base font-bold text-aether-text">Focus Session Complete!</h2>
              <p className="text-xs text-aether-muted leading-relaxed">
                {pendingSessionReview.task ? (
                  <>How did you do on <strong className="text-aether-text">&ldquo;{pendingSessionReview.task}&rdquo;</strong>?</>
                ) : (
                  <>Completed {Math.round(pendingSessionReview.actualSeconds / 60)} min focus block. How did it go?</>
                )}
              </p>
            </div>
            <div className="grid grid-cols-3 gap-2 w-full">
              <button
                type="button"
                onClick={() => reviewSessionOutcome(pendingSessionReview.id, 'done')}
                className="py-2.5 px-2 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-bold flex flex-col items-center gap-1 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" /> Done
              </button>
              <button
                type="button"
                onClick={() => reviewSessionOutcome(pendingSessionReview.id, 'partly')}
                className="py-2.5 px-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/30 text-amber-300 text-xs font-bold flex flex-col items-center gap-1 transition-colors"
              >
                <CircleDot className="w-4 h-4" /> Partly
              </button>
              <button
                type="button"
                onClick={() => reviewSessionOutcome(pendingSessionReview.id, 'not_done')}
                className="py-2.5 px-2 rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-300 text-xs font-bold flex flex-col items-center gap-1 transition-colors"
              >
                <XCircle className="w-4 h-4" /> Not done
              </button>
            </div>
            <button
              type="button"
              onClick={dismissSessionReview}
              className="text-[11px] text-aether-muted hover:text-aether-text transition-colors"
            >
              Skip review
            </button>
          </div>
        </div>
      )}

      {/* Tab-Switch Penalty overlay on return */}
      {tabSwitchAwaySeconds !== null && (
        <div className="fixed inset-0 z-[110] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none">
          <div className="w-full max-w-sm bg-aether-surface border border-amber-500/40 rounded-xl shadow-2xl p-6 text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-amber-500/15 border border-amber-500/30 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-amber-400" />
            </div>
            <div>
              <h2 className="text-base font-bold text-aether-text">Focus Paused — Tab Switch Detected</h2>
              <p className="text-xs text-aether-muted mt-1 leading-relaxed">
                Your focus timer was paused and a distraction was logged when you left this tab.
              </p>
            </div>
            <div className="w-full grid grid-cols-2 gap-2 text-xs">
              <div className="bg-black/25 border border-aether-border/15 rounded-lg p-3">
                <div className="text-[10px] text-aether-muted uppercase font-mono">Time Away</div>
                <div className="text-lg font-black font-mono text-amber-400 mt-0.5">
                  {formatTimeAway(tabSwitchAwaySeconds)}
                </div>
              </div>
              <div className="bg-black/25 border border-aether-border/15 rounded-lg p-3">
                <div className="text-[10px] text-aether-muted uppercase font-mono">Distractions</div>
                <div className="text-lg font-black font-mono text-aether-text mt-0.5">
                  {stats.distractions ?? 0}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2 w-full">
              <button
                onClick={() => {
                  setTabSwitchAwaySeconds(null);
                  if (pomodoro.type === 'focus' && !document.fullscreenElement) {
                    document.documentElement.requestFullscreen().catch(() => {});
                  }
                  startPomodoro();
                }}
                className="flex-1 py-2.5 px-4 text-xs font-bold rounded-lg bg-aether-primary text-white hover:bg-aether-primary-hover transition-colors flex items-center justify-center gap-1.5"
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Resume
              </button>
              <button
                onClick={() => setTabSwitchAwaySeconds(null)}
                className="py-2.5 px-3 text-xs font-semibold rounded-lg bg-black/30 hover:bg-black/50 border border-aether-border/30 text-aether-text transition-colors"
              >
                Stay Paused
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Focus Lock: "Return to focus" overlay if user exits fullscreen during an active focus session */}
      {isFocusLocked && !isFullscreen && !emergencyExitOpen && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-md flex items-center justify-center p-4 select-none">
          <div className="w-full max-w-sm bg-aether-surface border border-aether-primary/40 rounded-xl shadow-2xl p-6 text-center flex flex-col items-center gap-4">
            <div className="w-12 h-12 rounded-full bg-aether-primary/15 border border-aether-primary/30 flex items-center justify-center">
              <Lock className="w-6 h-6 text-aether-primary" />
            </div>
            <div>
              <h2 className="text-base font-bold text-aether-text">Return to Focus</h2>
              <p className="text-xs text-aether-muted mt-1 leading-relaxed">
                Your focus session is still running. Re-enter fullscreen to stay locked in, or pause the timer to unlock your canvas.
              </p>
            </div>
            <div className="text-3xl font-black font-mono text-aether-primary tracking-wider">
              {formatTimer(pomodoro.duration)}
            </div>
            <div className="flex items-center gap-2 w-full">
              <button
                onClick={() => {
                  document.documentElement.requestFullscreen().catch((err) => {
                    console.error("Error re-entering fullscreen:", err);
                  });
                }}
                className="flex-1 py-2.5 px-4 text-xs font-bold rounded-lg bg-aether-primary text-white hover:bg-aether-primary-hover transition-colors flex items-center justify-center gap-1.5"
              >
                <Maximize2 className="w-3.5 h-3.5" /> Return to Focus
              </button>
              <button
                onClick={() => setEmergencyExitOpen(true)}
                className="py-2.5 px-3 text-xs font-semibold rounded-lg bg-red-500/15 hover:bg-red-500/25 border border-red-500/30 text-red-200 transition-colors flex items-center gap-1.5"
              >
                Emergency Exit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Overlay modals */}
      {statsOpen && (
        <Suspense fallback={<OverlayFallback />}>
          <StatsPanel onClose={() => setStatsOpen(false)} />
        </Suspense>
      )}

      {pomodoroOpen && (
        <Suspense fallback={<OverlayFallback />}>
          <PomodoroOverlay
            onClose={() => setPomodoroOpen(false)}
            onRequestEmergencyExit={() => {
              setPomodoroOpen(false);
              setEmergencyExitOpen(true);
            }}
          />
        </Suspense>
      )}

      {emergencyExitOpen && (
        <Suspense fallback={<OverlayFallback />}>
          <EmergencyExitModal
            onCancel={() => setEmergencyExitOpen(false)}
            onConfirmExit={(reason) => {
              emergencyExitFocus(reason);
              setEmergencyExitOpen(false);
              if (document.fullscreenElement) {
                document.exitFullscreen().catch(() => {});
              }
            }}
          />
        </Suspense>
      )}

      {extensionModalOpen && (
        <Suspense fallback={<OverlayFallback />}>
          <ExtensionModal onClose={() => setExtensionModalOpen(false)} />
        </Suspense>
      )}

      {templatesModalOpen && (
        <Suspense fallback={<OverlayFallback />}>
          <TemplatesModal
            canApplyToCurrent={Boolean(activeWS && activeWS.tiles.length === 0)}
            onCreateFromTemplate={(templateId) => {
              createWorkspaceFromTemplate(templateId);
              setTemplatesModalOpen(false);
            }}
            onApplyToCurrent={(templateId) => {
              applyTemplateToActiveWorkspace(templateId);
              setTemplatesModalOpen(false);
            }}
            onClose={() => setTemplatesModalOpen(false)}
          />
        </Suspense>
      )}

      {commandPaletteOpen && (
        <Suspense fallback={<OverlayFallback />}>
          <CommandPalette
            isFocusLocked={isFocusLocked}
            onOpenTemplates={() => setTemplatesModalOpen(true)}
            onOpenAtmosphere={() => {
              setAtmosphereAnchor('navbar');
              setAtmosphereOpen(true);
            }}
            onOpenPomodoro={() => setPomodoroOpen(true)}
            onOpenStats={() => setStatsOpen(true)}
            onOpenFlashcards={() => setFlashcardsOpen(true)}
            onOpenForge={() => setForgeOpen(true)}
            onOpenBackup={() => setBackupModalOpen(true)}
            onOpenExtension={() => setExtensionModalOpen(true)}
            onToggleFullscreen={toggleFullscreen}
            onClose={() => setCommandPaletteOpen(false)}
          />
        </Suspense>
      )}

      {flashcardsOpen && (
        <Suspense fallback={<OverlayFallback />}>
          <FlashcardsModal onClose={() => setFlashcardsOpen(false)} />
        </Suspense>
      )}

      {backupModalOpen && (
        <Suspense fallback={<OverlayFallback />}>
          <BackupModal
            profileId={activeProfile.id}
            profileName={activeProfile.name}
            profileCreatedAt={activeProfile.createdAt}
            isFocusLocked={isFocusLocked}
            onRestored={(restoredMode) => {
              setRestoreNonce((n) => n + 1);
              setViewMode(restoredMode);
            }}
            onClose={() => setBackupModalOpen(false)}
          />
        </Suspense>
      )}

    </div>
  );
}

export default App;
