import React, { useState, useEffect } from 'react';
import { useProductivityStore, getDailyFocusProgress } from '../../store/useProductivity';
import {
  subscribeExtensionState,
  pingExtension,
  getExtensionState,
  type ExtensionState,
} from '../../utils/extensionBridge';
import { Play, Pause, RotateCcw, X, Clock, Brain, Coffee, Target, Flame, ShieldBan, Plus } from 'lucide-react';

interface PomodoroOverlayProps {
  onClose: () => void;
  onRequestEmergencyExit?: () => void;
}

const DURATION_PRESETS = [15, 25, 45, 60];

export const PomodoroOverlay: React.FC<PomodoroOverlayProps> = ({
  onClose,
  onRequestEmergencyExit,
}) => {
  const { 
    pomodoro, 
    stats,
    blockedSites = [],
    addBlockedSite,
    removeBlockedSite,
    startPomodoro, 
    startFocusWithTask,
    setFocusDurationMinutes,
    pausePomodoro, 
    resetPomodoro, 
    setPomodoroType 
  } = useProductivityStore();
  const goalProgress = getDailyFocusProgress(stats);

  const [siteInput, setSiteInput] = useState('');
  const [siteError, setSiteError] = useState('');
  const [extState, setExtState] = useState<ExtensionState>(() => getExtensionState());

  useEffect(() => {
    const unsubscribe = subscribeExtensionState(setExtState);
    pingExtension();
    return unsubscribe;
  }, []);

  const isFocusLocked = pomodoro.isActive && pomodoro.type === 'focus';

  const handleAddSite = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = siteInput.trim();
    if (!trimmed) return;
    const beforeLen = blockedSites.length;
    addBlockedSite(trimmed);
    // Validate domain format locally for crisp feedback
    const cleaned = trimmed
      .toLowerCase()
      .replace(/^https?:\/\//i, '')
      .split('/')[0]
      .replace(/^www\./, '');
    if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(cleaned)) {
      setSiteError('Enter a valid domain (e.g. instagram.com).');
      return;
    }
    if (blockedSites.includes(cleaned) && beforeLen === blockedSites.length) {
      setSiteError('Already in list.');
      return;
    }
    setSiteError('');
    setSiteInput('');
  };

  const [taskInput, setTaskInput] = useState(pomodoro.currentTask || '');
  const [customMins, setCustomMins] = useState(
    String(Math.max(1, Math.round((pomodoro.totalDuration || 25 * 60) / 60)))
  );

  useEffect(() => {
    if (pomodoro.type === 'focus' && !pomodoro.isActive) {
      setCustomMins(String(Math.max(1, Math.round((pomodoro.duration || 25 * 60) / 60))));
    }
  }, [pomodoro.type, pomodoro.isActive, pomodoro.duration]);

  const formatTimer = (secs: number) => {
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const getPercentage = () => {
    if (!pomodoro.totalDuration) return 0;
    return ((pomodoro.totalDuration - pomodoro.duration) / pomodoro.totalDuration) * 100;
  };

  const isFreshFocus =
    pomodoro.type === 'focus' &&
    !pomodoro.isActive &&
    !pomodoro.currentSessionStartedAt;

  const handleSelectPreset = (mins: number) => {
    setCustomMins(String(mins));
    setFocusDurationMinutes(mins);
  };

  const handleCustomMinsChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 3);
    setCustomMins(digits);
    const parsed = parseInt(digits, 10);
    if (!isNaN(parsed) && parsed >= 1 && parsed <= 180) {
      setFocusDurationMinutes(parsed);
    }
  };

  const handleStartFocus = (skipTask: boolean) => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    }
    const mins = parseInt(customMins, 10);
    startFocusWithTask(skipTask ? '' : taskInput, isNaN(mins) ? undefined : mins);
    onClose();
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 select-none">
      
      {/* Modal Container */}
      <div className="w-full max-w-sm bg-aether-surface border border-aether-border/30 rounded-xl shadow-2xl flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="p-4 border-b border-aether-border/15 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-aether-primary" />
            <h2 className="text-xs font-bold text-aether-primary tracking-widest uppercase">
              Focus Clock
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 text-aether-muted hover:text-aether-text transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body Content */}
        <div className="p-6 flex flex-col items-center justify-center space-y-6">
          
          {/* Mode Switchers */}
          <div className="grid grid-cols-3 gap-1 bg-black/25 p-1 rounded-lg border border-aether-border/10 w-full text-xs">
            <button
              onClick={() => setPomodoroType('focus')}
              className={`py-1.5 rounded transition-all font-semibold flex items-center justify-center gap-1 ${
                pomodoro.type === 'focus'
                  ? 'bg-aether-primary text-white'
                  : 'text-aether-muted hover:text-aether-text'
              }`}
            >
              <Brain className="w-3.5 h-3.5" /> Focus
            </button>
            <button
              onClick={() => setPomodoroType('shortBreak')}
              className={`py-1.5 rounded transition-all font-semibold flex items-center justify-center gap-1 ${
                pomodoro.type === 'shortBreak'
                  ? 'bg-aether-primary text-white'
                  : 'text-aether-muted hover:text-aether-text'
              }`}
            >
              <Coffee className="w-3.5 h-3.5" /> Break
            </button>
            <button
              onClick={() => setPomodoroType('longBreak')}
                  className={`py-1.5 rounded transition-all font-medium flex items-center justify-center gap-1 ${
                    pomodoro.type === 'longBreak'
                      ? 'bg-aether-primary text-white'
                      : 'text-aether-muted hover:text-aether-text'
                  }`}
            >
              <Coffee className="w-3.5 h-3.5" /> Long Break
            </button>
          </div>

          {/* Circular Countdown Progress Ring */}
          <div className="relative w-48 h-48 flex items-center justify-center">
            {/* SVG Progress Circle */}
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="96"
                cy="96"
                r="80"
                className="stroke-white/5 fill-none"
                strokeWidth="6"
              />
              <circle
                cx="96"
                cy="96"
                r="80"
                className="stroke-aether-primary fill-none transition-all duration-300"
                strokeWidth="6"
                strokeDasharray={2 * Math.PI * 80}
                strokeDashoffset={2 * Math.PI * 80 * (1 - getPercentage() / 100)}
                strokeLinecap="round"
              />
            </svg>

            {/* Floating Timer Text */}
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
              <span className="text-[10px] text-aether-muted uppercase font-mono tracking-widest">
                {pomodoro.type === 'focus' ? 'Focus Session' : 'Relax & Rest'}
              </span>
              <span className="text-3xl font-black font-mono text-aether-text mt-1 select-all">
                {formatTimer(pomodoro.duration)}
              </span>
            </div>
          </div>

          {/* Pre-focus Task & Duration Picker (skip allowed) */}
          {isFreshFocus && (
            <div className="w-full space-y-3 bg-black/20 border border-aether-border/15 rounded-lg p-3">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold uppercase tracking-wider text-aether-muted flex items-center gap-1">
                  <Target className="w-3 h-3 text-aether-primary" />
                  Session Task (optional)
                </label>
                <input
                  type="text"
                  maxLength={80}
                  placeholder="e.g. Finish React hooks notes..."
                  value={taskInput}
                  onChange={(e) => setTaskInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleStartFocus(false);
                  }}
                  className="w-full px-2.5 py-1.5 text-xs rounded bg-black/40 border border-aether-border/25 text-aether-text placeholder-aether-muted/60 focus:outline-none focus:border-aether-primary"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-aether-muted">
                  Duration (minutes)
                </span>
                <div className="flex items-center gap-1.5">
                  {DURATION_PRESETS.map((mins) => {
                    const active = parseInt(customMins, 10) === mins;
                    return (
                      <button
                        key={mins}
                        type="button"
                        onClick={() => handleSelectPreset(mins)}
                        className={`flex-1 py-1 text-[11px] font-mono font-bold rounded border transition-colors ${
                          active
                            ? 'bg-aether-primary/20 border-aether-primary text-aether-primary'
                            : 'bg-black/30 border-aether-border/20 text-aether-muted hover:text-aether-text'
                        }`}
                      >
                        {mins}m
                      </button>
                    );
                  })}
                  <input
                    type="text"
                    inputMode="numeric"
                    value={customMins}
                    onChange={(e) => handleCustomMinsChange(e.target.value)}
                    className="w-12 py-1 px-1.5 text-center text-[11px] font-mono rounded bg-black/40 border border-aether-border/25 text-aether-text focus:outline-none focus:border-aether-primary"
                    title="Custom minutes (1–180)"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Active / paused session task badge */}
          {!isFreshFocus && pomodoro.type === 'focus' && pomodoro.currentTask && (
            <div className="w-full px-3 py-2 rounded-lg bg-aether-primary/10 border border-aether-primary/25 text-xs text-aether-text flex items-center gap-2">
              <Target className="w-3.5 h-3.5 text-aether-primary flex-shrink-0" />
              <span className="truncate font-medium">{pomodoro.currentTask}</span>
            </div>
          )}

          {/* Controls Trigger Buttons */}
          <div className="flex flex-col gap-2 w-full">
            <div className="flex items-center gap-2 w-full">
              <button
                onClick={() => {
                  if (pomodoro.isActive && pomodoro.type === 'focus' && onRequestEmergencyExit) {
                    onRequestEmergencyExit();
                  } else if (pomodoro.isActive) {
                    pausePomodoro();
                  } else if (isFreshFocus) {
                    handleStartFocus(false);
                  } else {
                    if (pomodoro.type === 'focus' && !document.fullscreenElement) {
                      document.documentElement.requestFullscreen().catch(() => {});
                    }
                    startPomodoro();
                  }
                }}
                className={`flex-1 py-2 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-md ${
                  pomodoro.isActive && pomodoro.type === 'focus'
                    ? 'bg-red-500/20 hover:bg-red-500/30 border border-red-500/40 text-red-200'
                    : 'bg-aether-primary text-white hover:bg-aether-primary-hover'
                }`}
              >
                {pomodoro.isActive ? (
                  pomodoro.type === 'focus' ? (
                    <>Emergency Exit</>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" /> Pause Timer
                    </>
                  )
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" /> {isFreshFocus ? 'Start Focus' : 'Resume Timer'}
                  </>
                )}
              </button>
              <button
                onClick={() => {
                  if (pomodoro.isActive && pomodoro.type === 'focus' && onRequestEmergencyExit) {
                    onRequestEmergencyExit();
                  } else {
                    resetPomodoro();
                  }
                }}
                className="px-3.5 py-2 rounded-lg bg-black/25 hover:bg-black/35 border border-aether-border/15 text-aether-text hover:text-aether-primary transition-colors"
                title={pomodoro.isActive && pomodoro.type === 'focus' ? 'Emergency Exit Focus' : 'Reset Timer'}
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
            {isFreshFocus && taskInput.trim().length === 0 && (
              <button
                type="button"
                onClick={() => handleStartFocus(true)}
                className="w-full py-1.5 text-[11px] font-medium rounded-lg text-aether-muted hover:text-aether-text hover:bg-white/5 transition-colors"
              >
                Skip task &amp; start immediately
              </button>
            )}
          </div>

          {/* Compact Daily Goal Progress */}
          <div className="w-full space-y-1.5 pt-2 border-t border-aether-border/10">
            <div className="flex items-center justify-between text-[10px] font-mono text-aether-muted">
              <span>Today: {goalProgress.todayMinutes}/{goalProgress.goalMinutes}m</span>
              <span className="inline-flex items-center gap-1 text-orange-400 font-bold">
                <Flame className="w-3 h-3" /> {goalProgress.streak}d streak
              </span>
            </div>
            <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
              <div
                style={{ width: `${goalProgress.percent}%` }}
                className={`h-full rounded-full transition-all duration-300 ${
                  goalProgress.met ? 'bg-emerald-400' : 'bg-aether-primary'
                }`}
              />
            </div>
          </div>

          {/* Focus Site Blocker (blocks only while focus is running via Chrome extension) */}
          <div className="w-full space-y-2 pt-2 border-t border-aether-border/10">
            <div className="flex items-center justify-between text-[10px]">
              <span className="font-bold uppercase tracking-wider text-aether-muted flex items-center gap-1">
                <ShieldBan className="w-3 h-3 text-aether-primary" /> Focus Site Blocker
              </span>
              <span
                className={`font-mono text-[9px] px-1.5 py-0.5 rounded-full border ${
                  extState.installed
                    ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                    : 'bg-white/5 border-white/10 text-aether-muted'
                }`}
              >
                {extState.installed ? 'Extension ready' : 'Needs extension'}
              </span>
            </div>

            {!isFocusLocked && (
              <form onSubmit={handleAddSite} className="flex gap-1.5">
                <input
                  type="text"
                  placeholder="Block site (e.g. instagram.com)"
                  value={siteInput}
                  onChange={(e) => {
                    setSiteInput(e.target.value);
                    if (siteError) setSiteError('');
                  }}
                  className="flex-1 min-w-0 px-2 py-1 text-[11px] rounded bg-black/40 border border-aether-border/25 text-aether-text placeholder-aether-muted/60 focus:outline-none focus:border-aether-primary"
                />
                <button
                  type="submit"
                  className="px-2 py-1 rounded bg-white/10 hover:bg-white/20 text-aether-text text-[11px] font-bold flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" /> Add
                </button>
              </form>
            )}
            {siteError && <p className="text-[10px] text-red-400">{siteError}</p>}

            {blockedSites.length > 0 && (
              <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                {blockedSites.map((domain) => (
                  <span
                    key={domain}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/35 border border-aether-border/20 text-[10px] font-mono text-aether-text"
                  >
                    {domain}
                    {!isFocusLocked && (
                      <button
                        type="button"
                        onClick={() => removeBlockedSite(domain)}
                        className="hover:text-red-400"
                        title={`Remove ${domain}`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* Instruction helper */}
          <p className="text-[10px] text-aether-muted text-center leading-normal max-w-[200px]">
            * Focus block auto-pauses active Youtube tabs upon tab switching (Smart Pause enabled).
          </p>

        </div>

      </div>

    </div>
  );
};
