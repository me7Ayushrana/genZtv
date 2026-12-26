import React, { useState } from 'react';
import {
  useProductivityStore,
  getDailyFocusProgress,
  getWeeklyFocusReport,
} from '../../store/useProductivity';
import { formatTime } from '../../utils/urlHelper';
import { 
  BarChart2, Flame, Clock, X, Calendar, MonitorPlay, AlertTriangle, Target, CheckCircle2, TrendingUp 
} from 'lucide-react';

interface StatsPanelProps {
  onClose: () => void;
}

const GOAL_PRESETS = [30, 60, 90, 120];

const formatMinutesLabel = (seconds: number) => {
  const hrs = Math.floor(seconds / 3600);
  const mins = Math.round((seconds % 3600) / 60);
  if (hrs > 0) return `${hrs}h ${mins}m`;
  return `${mins}m`;
};

export const StatsPanel: React.FC<StatsPanelProps> = ({ onClose }) => {
  const { stats, history, focusSessions, setDailyFocusGoalMinutes } = useProductivityStore();
  const goalProgress = getDailyFocusProgress(stats);
  const weeklyReport = getWeeklyFocusReport(focusSessions, stats);
  const [goalInput, setGoalInput] = useState(String(goalProgress.goalMinutes));

  const handleGoalChange = (val: string) => {
    const digits = val.replace(/\D/g, '').slice(0, 3);
    setGoalInput(digits);
    const parsed = parseInt(digits, 10);
    if (!isNaN(parsed) && parsed >= 5 && parsed <= 720) {
      setDailyFocusGoalMinutes(parsed);
    }
  };

  const totalHrs = Math.floor(stats.totalTime / 3600);
  const totalMins = Math.floor((stats.totalTime % 3600) / 60);

  // Category percentage calculation helper
  const getCategoryPercent = (seconds: number) => {
    if (stats.totalTime === 0) return '0%';
    return `${Math.round((seconds / stats.totalTime) * 100)}%`;
  };

  // Find peak hour
  const getPeakHourLabel = () => {
    let peakHour = -1;
    let maxSeconds = 0;
    
    Object.entries(stats.peakHours).forEach(([hourStr, val]) => {
      const valNumber = val as number;
      if (valNumber > maxSeconds) {
        maxSeconds = valNumber;
        peakHour = parseInt(hourStr);
      }
    });

    if (peakHour === -1) return 'No watch data';
    const ampm = peakHour >= 12 ? 'PM' : 'AM';
    const hr = peakHour % 12 || 12;
    return `${hr} ${ampm} (${Math.round(maxSeconds / 60)} mins)`;
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 z-50 select-none">
      
      {/* Modal Container */}
      <div className="w-full max-w-2xl bg-aether-surface border border-aether-border/30 rounded-xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
        
        {/* Header */}
        <div className="p-4 border-b border-aether-border/15 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <BarChart2 className="w-5 h-5 text-aether-primary" />
            <h2 className="text-sm font-bold text-aether-primary tracking-widest uppercase">
              Productivity Watch Stats
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded hover:bg-white/10 text-aether-muted hover:text-aether-text transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6 scrollbar-thin select-text">
          
          {/* Daily Focus Goal & Progress Bar */}
          <div className="bg-black/25 border border-aether-border/15 rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Target className="w-4 h-4 text-aether-primary" />
                <span className="text-xs font-bold uppercase tracking-wider text-aether-text">
                  Daily Focus Goal
                </span>
                {goalProgress.met && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-bold text-emerald-300">
                    <CheckCircle2 className="w-3 h-3" /> Goal Met
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {GOAL_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setGoalInput(String(mins));
                      setDailyFocusGoalMinutes(mins);
                    }}
                    className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border transition-colors ${
                      goalProgress.goalMinutes === mins
                        ? 'bg-aether-primary/20 border-aether-primary text-aether-primary'
                        : 'bg-black/30 border-aether-border/20 text-aether-muted hover:text-aether-text'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
                <input
                  type="text"
                  inputMode="numeric"
                  value={goalInput}
                  onChange={(e) => handleGoalChange(e.target.value)}
                  className="w-12 px-1.5 py-0.5 text-center rounded bg-black/40 border border-aether-border/25 text-[10px] font-mono text-aether-text focus:outline-none focus:border-aether-primary"
                  title="Custom daily focus target in minutes (5–720)"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="h-2.5 w-full bg-white/10 rounded-full overflow-hidden">
                <div
                  style={{ width: `${goalProgress.percent}%` }}
                  className={`h-full rounded-full transition-all duration-500 ${
                    goalProgress.met ? 'bg-emerald-400' : 'bg-aether-primary'
                  }`}
                />
              </div>
              <div className="flex items-center justify-between text-[11px] font-mono text-aether-muted">
                <span>
                  <strong className="text-aether-text">{goalProgress.todayMinutes}</strong> / {goalProgress.goalMinutes} min today ({goalProgress.percent}%)
                </span>
                <span className="text-[10px]">
                  Local date: {goalProgress.todayKey}
                </span>
              </div>
            </div>
          </div>

          {/* Top Quick Stats row */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            {/* Total Duration */}
            <div className="bg-black/20 border border-aether-border/10 p-3 rounded-lg flex flex-col items-center justify-center text-center">
              <Clock className="w-5 h-5 text-aether-primary mb-1 stroke-1" />
              <span className="text-[10px] text-aether-muted uppercase font-mono tracking-wider">Total Time</span>
              <span className="text-sm font-bold text-aether-text mt-0.5">
                {totalHrs > 0 ? `${totalHrs}h ` : ''}{totalMins}m
              </span>
            </div>

            {/* Focus Streak (counts only when daily goal is met) */}
            <div
              className="bg-black/20 border border-aether-border/10 p-3 rounded-lg flex flex-col items-center justify-center text-center"
              title="Consecutive local days meeting your daily focus goal"
            >
              <Flame className="w-5 h-5 text-orange-400 mb-1 stroke-1 animate-pulse" />
              <span className="text-[10px] text-aether-muted uppercase font-mono tracking-wider">Focus Streak</span>
              <span className="text-sm font-bold text-orange-400 mt-0.5">{goalProgress.streak} {goalProgress.streak === 1 ? 'Day' : 'Days'}</span>
            </div>

            {/* Video counts */}
            <div className="bg-black/20 border border-aether-border/10 p-3 rounded-lg flex flex-col items-center justify-center text-center">
              <MonitorPlay className="w-5 h-5 text-aether-primary mb-1 stroke-1" />
              <span className="text-[10px] text-aether-muted uppercase font-mono tracking-wider">Videos Played</span>
              <span className="text-sm font-bold text-aether-text mt-0.5">{stats.videoCount}</span>
            </div>

            {/* Distractions */}
            <div className="bg-black/20 border border-aether-border/10 p-3 rounded-lg flex flex-col items-center justify-center text-center">
              <AlertTriangle className="w-5 h-5 text-amber-400 mb-1 stroke-1" />
              <span className="text-[10px] text-aether-muted uppercase font-mono tracking-wider">Distractions</span>
              <span className="text-sm font-bold text-amber-400 mt-0.5">{stats.distractions ?? 0}</span>
            </div>
          </div>

          {/* Weekly Focus Report (Last 7 local days) */}
          <div className="space-y-4 pt-4 border-t border-aether-border/10">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold text-aether-primary uppercase tracking-wider flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5" /> Weekly Report (Last 7 Days)
              </h3>
              <span className="text-[10px] font-mono text-aether-muted">
                {weeklyReport.totalSessions} {weeklyReport.totalSessions === 1 ? 'session' : 'sessions'}
                {weeklyReport.earlyExitCount > 0 ? ` · ${weeklyReport.earlyExitCount} early ${weeklyReport.earlyExitCount === 1 ? 'exit' : 'exits'}` : ''}
              </span>
            </div>

            {/* 4 Key Weekly Metrics */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="bg-black/25 border border-aether-border/10 rounded-lg p-3">
                <div className="text-[9px] font-mono uppercase text-aether-muted">Focus Time</div>
                <div className="text-sm font-bold text-aether-text mt-0.5">
                  {formatMinutesLabel(weeklyReport.totalFocusSeconds)}
                </div>
              </div>
              <div className="bg-black/25 border border-aether-border/10 rounded-lg p-3">
                <div className="text-[9px] font-mono uppercase text-aether-muted">Distractions</div>
                <div className="text-sm font-bold text-amber-400 mt-0.5">
                  {weeklyReport.totalDistractions}
                </div>
              </div>
              <div className="bg-black/25 border border-aether-border/10 rounded-lg p-3">
                <div className="text-[9px] font-mono uppercase text-aether-muted">Completion Rate</div>
                <div className="text-sm font-bold text-emerald-400 mt-0.5">
                  {weeklyReport.completionRate !== null ? `${weeklyReport.completionRate}%` : '—'}
                </div>
                {weeklyReport.reviewedCount > 0 && (
                  <div className="text-[9px] text-aether-muted font-mono mt-0.5">
                    {weeklyReport.doneCount}D · {weeklyReport.partlyCount}P · {weeklyReport.notDoneCount}N
                  </div>
                )}
              </div>
              <div className="bg-black/25 border border-aether-border/10 rounded-lg p-3">
                <div className="text-[9px] font-mono uppercase text-aether-muted">Best Hours</div>
                <div className="text-xs font-bold text-aether-text mt-0.5 truncate">
                  {weeklyReport.bestHours.length > 0
                    ? weeklyReport.bestHours.map((b) => b.label).join(', ')
                    : '—'}
                </div>
              </div>
            </div>

            {/* 7-Day Focus Bar Chart */}
            <div className="bg-black/20 border border-aether-border/10 rounded-lg p-3 space-y-2">
              <div className="flex items-center justify-between text-[10px] text-aether-muted font-mono">
                <span>Daily Focus Minutes</span>
                <span>Target: {goalProgress.goalMinutes}m</span>
              </div>
              <div className="h-20 flex items-end gap-2 pt-3">
                {(() => {
                  const maxSecs = Math.max(
                    weeklyReport.goalSeconds,
                    ...weeklyReport.days.map((d) => d.focusSeconds)
                  );
                  return weeklyReport.days.map((day) => {
                    const pct = maxSecs > 0 ? (day.focusSeconds / maxSecs) * 100 : 0;
                    const mins = Math.round(day.focusSeconds / 60);
                    return (
                      <div key={day.dateKey} className="flex-1 flex flex-col items-center gap-1 h-full justify-end">
                        <div className="w-full flex-1 flex items-end">
                          <div
                            style={{ height: `${Math.max(day.focusSeconds > 0 ? 8 : 3, pct)}%` }}
                            title={`${day.dateKey}: ${mins} min${day.goalMet ? ' (goal met)' : ''}`}
                            className={`w-full rounded-t transition-all duration-300 ${
                              day.goalMet
                                ? 'bg-emerald-400'
                                : day.focusSeconds > 0
                                ? 'bg-aether-primary'
                                : 'bg-white/10'
                            }`}
                          />
                        </div>
                        <span className="text-[9px] font-mono text-aether-muted">
                          {day.label}
                        </span>
                      </div>
                    );
                  });
                })()}
              </div>
            </div>

            {/* Recent Focus Sessions (with task outcome & early-exit tags) */}
            {weeklyReport.weekSessions.length > 0 && (
              <div className="space-y-1.5 max-h-40 overflow-y-auto scrollbar-thin pr-1">
                {weeklyReport.weekSessions.slice(0, 5).map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-3 p-2 rounded bg-black/25 border border-aether-border/10 text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-aether-text truncate">
                        {s.task || 'Untitled focus session'}
                      </div>
                      <div className="text-[10px] text-aether-muted font-mono">
                        {s.localDate} · {Math.round(s.actualSeconds / 60)}m · {s.distractions} distractions
                        {s.exitedEarly && s.exitReason ? ` · Exit: ${s.exitReason}` : ''}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase flex-shrink-0 border ${
                        s.exitedEarly
                          ? 'bg-red-500/15 border-red-500/30 text-red-300'
                          : s.outcome === 'done'
                          ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-300'
                          : s.outcome === 'partly'
                          ? 'bg-amber-500/15 border-amber-500/30 text-amber-300'
                          : s.outcome === 'not_done'
                          ? 'bg-red-500/15 border-red-500/30 text-red-300'
                          : 'bg-white/5 border-white/10 text-aether-muted'
                      }`}
                    >
                      {s.exitedEarly ? 'Early exit' : s.outcome ? s.outcome.replace('_', ' ') : 'Unrated'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Charts area */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-4 border-t border-aether-border/10">
            {/* Category breakdown list */}
            <div className="space-y-3.5">
              <h3 className="text-xs font-bold text-aether-primary uppercase tracking-wider">
                Category Distribution
              </h3>
              <div className="space-y-2.5">
                {Object.entries(stats.categories).map(([cat, val]) => {
                  const percent = getCategoryPercent(val);
                  return (
                    <div key={cat} className="space-y-1 text-xs">
                      <div className="flex justify-between font-medium">
                        <span className="text-aether-text/80">{cat}</span>
                        <span className="font-mono text-[10px] text-aether-muted">
                          {percent} ({Math.round(val / 60)} mins)
                        </span>
                      </div>
                      <div className="h-1.5 w-full bg-white/10 rounded-full overflow-hidden">
                        <div
                          style={{ width: percent }}
                          className="h-full bg-aether-primary rounded-full"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Peak Hour indicators */}
            <div className="space-y-4">
              <div>
                <h3 className="text-xs font-bold text-aether-primary uppercase tracking-wider mb-2">
                  Peak Watching Hour
                </h3>
                <div className="p-3 bg-black/25 rounded-lg border border-aether-border/10 flex items-center gap-3">
                  <Calendar className="w-7 h-7 text-aether-primary stroke-1" />
                  <div>
                    <div className="text-[10px] text-aether-muted font-semibold uppercase tracking-wider">Hour block</div>
                    <div className="text-xs font-bold text-aether-text mt-0.5">{getPeakHourLabel()}</div>
                  </div>
                </div>
              </div>

              {/* Peak Hour Bar chart preview */}
              <div className="space-y-2">
                <span className="text-[10px] font-bold text-aether-muted uppercase tracking-wider">
                  24-Hour Activity Map
                </span>
                <div className="h-16 flex items-end gap-1.5 px-2 bg-black/15 rounded-lg border border-aether-border/10 pt-4">
                  {Array.from({ length: 24 }).map((_, hour) => {
                    const val = stats.peakHours[hour] || 0;
                    const maxVal = Math.max(...Object.values(stats.peakHours).concat([1]));
                    const pct = (val / maxVal) * 100;
                    
                    return (
                      <div
                        key={hour}
                        style={{ height: `${Math.max(5, pct)}%` }}
                        title={`${hour % 12 || 12} ${hour >= 12 ? 'PM' : 'AM'}: ${Math.round(val / 60)} mins`}
                        className={`flex-1 rounded-t-sm transition-all duration-300 ${
                          val > 0 ? 'bg-aether-primary' : 'bg-white/5'
                        }`}
                      />
                    );
                  })}
                </div>
                <div className="flex justify-between text-[9px] text-aether-muted font-mono px-1">
                  <span>12 AM</span>
                  <span>12 PM</span>
                  <span>11 PM</span>
                </div>
              </div>
            </div>
          </div>

          {/* Watch History List */}
          <div className="space-y-3 pt-4 border-t border-aether-border/10">
            <h3 className="text-xs font-bold text-aether-primary uppercase tracking-wider">
              Recent Watch History (Last 10)
            </h3>
            <div className="space-y-1.5 max-h-48 overflow-y-auto scrollbar-thin pr-1">
              {history.length === 0 ? (
                <div className="text-center py-4 text-xs text-aether-muted italic">
                  No video playback history logged yet.
                </div>
              ) : (
                history.slice(0, 10).map((log) => (
                  <div
                    key={log.id}
                    className="flex justify-between items-center p-2.5 rounded bg-black/25 border border-aether-border/5 hover:border-aether-border/20 transition-colors text-xs"
                  >
                    <div className="min-w-0 pr-4">
                      <div className="font-semibold text-aether-text truncate">{log.title}</div>
                      <div className="text-[10px] text-aether-muted mt-0.5 truncate">{log.url}</div>
                    </div>
                    <div className="text-right flex-shrink-0 font-mono text-[10px] text-aether-muted">
                      <div>{formatTime(log.duration)}</div>
                      <div className="mt-0.5">{new Date(log.watchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};
