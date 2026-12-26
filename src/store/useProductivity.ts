import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  Bookmark,
  PomodoroState,
  WatchStats,
  WatchHistory,
  FocusSessionRecord,
  TaskOutcome,
} from '../types';
import { createProfileScopedStorage } from '../utils/profileStorage';

export const getLocalDateKey = (date = new Date()): string => {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const addLocalDays = (date: Date, deltaDays: number): Date => {
  const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  next.setDate(next.getDate() + deltaDays);
  return next;
};

/**
 * Counts consecutive local calendar days where focus seconds met/exceeded the daily goal.
 * If today has not yet met the goal, preserves the streak ending yesterday until midnight.
 */
export const computeFocusStreak = (
  dailyFocusSeconds: Record<string, number> = {},
  goalMinutes = 60,
  now = new Date()
): number => {
  const targetSeconds = Math.max(1, goalMinutes) * 60;
  const todayKey = getLocalDateKey(now);
  const todayMet = (dailyFocusSeconds[todayKey] ?? 0) >= targetSeconds;

  let streak = 0;
  let cursor = todayMet ? now : addLocalDays(now, -1);

  for (let i = 0; i < 3650; i++) {
    const key = getLocalDateKey(cursor);
    if ((dailyFocusSeconds[key] ?? 0) >= targetSeconds) {
      streak += 1;
      cursor = addLocalDays(cursor, -1);
    } else {
      break;
    }
  }

  return streak;
};

export const getDailyFocusProgress = (stats: WatchStats, now = new Date()) => {
  const goalMinutes = Math.max(1, stats.dailyFocusGoalMinutes ?? 60);
  const goalSeconds = goalMinutes * 60;
  const todayKey = getLocalDateKey(now);
  const todaySeconds = stats.dailyFocusSeconds?.[todayKey] ?? 0;
  const todayMinutes = Math.floor(todaySeconds / 60);
  const percent = Math.min(100, Math.round((todaySeconds / goalSeconds) * 100));
  const met = todaySeconds >= goalSeconds;
  const streak = computeFocusStreak(stats.dailyFocusSeconds, goalMinutes, now);
  return { goalMinutes, goalSeconds, todaySeconds, todayMinutes, percent, met, streak, todayKey };
};

export interface WeeklyDayBucket {
  dateKey: string;
  label: string;
  focusSeconds: number;
  goalMet: boolean;
}

export const getWeeklyFocusReport = (
  focusSessions: FocusSessionRecord[] = [],
  stats: WatchStats,
  now = new Date()
) => {
  const goalMinutes = Math.max(1, stats.dailyFocusGoalMinutes ?? 60);
  const goalSeconds = goalMinutes * 60;
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

  const days: WeeklyDayBucket[] = [];
  const validDateKeys = new Set<string>();

  for (let i = 6; i >= 0; i--) {
    const d = addLocalDays(now, -i);
    const key = getLocalDateKey(d);
    validDateKeys.add(key);
    const focusSeconds = stats.dailyFocusSeconds?.[key] ?? 0;
    days.push({
      dateKey: key,
      label: i === 0 ? 'Today' : dayNames[d.getDay()],
      focusSeconds,
      goalMet: focusSeconds >= goalSeconds,
    });
  }

  const weekSessions = focusSessions.filter((s) => validDateKeys.has(s.localDate));
  const totalFocusSeconds = Math.max(
    days.reduce((sum, day) => sum + day.focusSeconds, 0),
    weekSessions.reduce((sum, s) => sum + (s.actualSeconds || 0), 0)
  );
  const totalDistractions = weekSessions.reduce((sum, s) => sum + (s.distractions || 0), 0);

  let doneCount = 0;
  let partlyCount = 0;
  let notDoneCount = 0;
  let earlyExitCount = 0;
  const hourBuckets: Record<number, number> = {};

  for (const s of weekSessions) {
    if (s.outcome === 'done') doneCount += 1;
    else if (s.outcome === 'partly') partlyCount += 1;
    else if (s.outcome === 'not_done') notDoneCount += 1;
    if (s.exitedEarly) earlyExitCount += 1;
    const h = typeof s.hour === 'number' ? s.hour : new Date(s.startedAt).getHours();
    hourBuckets[h] = (hourBuckets[h] || 0) + (s.actualSeconds || 0);
  }

  const reviewedCount = doneCount + partlyCount + notDoneCount;
  const completionRate =
    reviewedCount > 0 ? Math.round(((doneCount + partlyCount * 0.5) / reviewedCount) * 100) : null;

  const formatHour = (h: number) => {
    const ampm = h >= 12 ? 'PM' : 'AM';
    const hr = h % 12 || 12;
    return `${hr} ${ampm}`;
  };

  const bestHours = Object.entries(hourBuckets)
    .map(([hourStr, seconds]) => ({
      hour: parseInt(hourStr, 10),
      label: formatHour(parseInt(hourStr, 10)),
      minutes: Math.round(seconds / 60),
      seconds,
    }))
    .filter((b) => b.seconds > 0)
    .sort((a, b) => b.seconds - a.seconds)
    .slice(0, 3);

  return {
    days,
    totalSessions: weekSessions.length,
    totalFocusSeconds,
    totalDistractions,
    doneCount,
    partlyCount,
    notDoneCount,
    earlyExitCount,
    reviewedCount,
    completionRate,
    bestHours,
    weekSessions,
    goalSeconds,
  };
};

interface ProductivityState {
  // Pomodoro
  pomodoro: PomodoroState;
  startPomodoro: () => void;
  startFocusWithTask: (task: string, durationMinutes?: number) => void;
  setFocusDurationMinutes: (minutes: number) => void;
  pausePomodoro: () => void;
  resetPomodoro: () => void;
  tickPomodoro: () => void;
  setPomodoroType: (type: PomodoroState['type']) => void;

  // Focus Sessions (Tasks, Outcomes, Weekly Report)
  focusSessions: FocusSessionRecord[];
  pendingSessionReview: FocusSessionRecord | null;
  reviewSessionOutcome: (sessionId: string, outcome: TaskOutcome) => void;
  dismissSessionReview: () => void;
  emergencyExitFocus: (reason: string) => void;

  // Daily Goals & Streaks
  setDailyFocusGoalMinutes: (minutes: number) => void;

  // Focus Site Blocker (per-profile list synced to Chrome extension during focus)
  blockedSites: string[];
  addBlockedSite: (domain: string) => void;
  removeBlockedSite: (domain: string) => void;

  // Bookmarks
  bookmarks: Bookmark[];
  addBookmark: (videoId: string, videoTitle: string, timestamp: number, note: string) => void;
  removeBookmark: (id: string) => void;

  // History & Statistics
  history: WatchHistory[];
  stats: WatchStats;
  addHistoryLog: (title: string, url: string, duration: number) => void;
  trackWatchSeconds: (seconds: number, category?: string) => void;
  logDistraction: () => void;
}

const DEFAULT_STATS: WatchStats = {
  totalTime: 0,
  videoCount: 0,
  categories: {
    'Coding & Dev': 0,
    'Music / Lofi': 0,
    'Education': 0,
    'Entertainment': 0,
    'Other': 0
  },
  peakHours: {},
  streak: 0,
  lastWatchedDate: '',
  distractions: 0,
  dailyFocusGoalMinutes: 60,
  dailyFocusSeconds: {},
  focusStreak: 0,
  lastGoalMetDate: ''
};

const getDefaultDurationForType = (type: PomodoroState['type']): number => {
  if (type === 'shortBreak') return 5 * 60;
  if (type === 'longBreak') return 15 * 60;
  return 25 * 60;
};

export const getRemainingPomodoroSeconds = (pomodoro: PomodoroState, now = Date.now()): number => {
  if (pomodoro.isActive && typeof pomodoro.endsAt === 'number') {
    return Math.max(0, Math.ceil((pomodoro.endsAt - now) / 1000));
  }
  return Math.max(0, Math.round(pomodoro.duration));
};

export const useProductivityStore = create<ProductivityState>()(
  persist(
    (set) => ({
      // Pomodoro States
      pomodoro: {
        isActive: false,
        type: 'focus',
        duration: 25 * 60,
        totalDuration: 25 * 60,
        endsAt: null,
        currentTask: '',
        currentSessionStartedAt: null,
        currentSessionDistractions: 0
      },

      focusSessions: [],
      pendingSessionReview: null,

      startPomodoro: () => set((state) => {
        const remaining =
          state.pomodoro.duration > 0
            ? state.pomodoro.duration
            : getDefaultDurationForType(state.pomodoro.type);
        const now = Date.now();
        return {
          pomodoro: {
            ...state.pomodoro,
            isActive: true,
            duration: remaining,
            totalDuration: state.pomodoro.duration > 0 ? state.pomodoro.totalDuration : remaining,
            endsAt: now + remaining * 1000,
            currentSessionStartedAt: state.pomodoro.currentSessionStartedAt ?? now,
            currentSessionDistractions: state.pomodoro.currentSessionDistractions ?? 0
          }
        };
      }),

      startFocusWithTask: (task, durationMinutes) => set((state) => {
        const mins =
          typeof durationMinutes === 'number' && !isNaN(durationMinutes)
            ? Math.max(1, Math.min(180, Math.round(durationMinutes)))
            : Math.max(1, Math.round((state.pomodoro.duration || 25 * 60) / 60));
        const duration = mins * 60;
        const now = Date.now();
        return {
          pomodoro: {
            isActive: true,
            type: 'focus',
            duration,
            totalDuration: duration,
            endsAt: now + duration * 1000,
            currentTask: task.trim(),
            currentSessionStartedAt: now,
            currentSessionDistractions: 0
          }
        };
      }),

      setFocusDurationMinutes: (minutes) => set((state) => {
        if (state.pomodoro.isActive || state.pomodoro.type !== 'focus') return {};
        const clamped = Math.max(1, Math.min(180, Math.round(minutes)));
        const secs = clamped * 60;
        return {
          pomodoro: {
            ...state.pomodoro,
            duration: secs,
            totalDuration: secs,
            endsAt: null
          }
        };
      }),

      pausePomodoro: () => set((state) => {
        const remaining = getRemainingPomodoroSeconds(state.pomodoro);
        return {
          pomodoro: {
            ...state.pomodoro,
            isActive: false,
            duration: remaining,
            endsAt: null
          }
        };
      }),

      resetPomodoro: () => set((state) => {
        const duration = getDefaultDurationForType(state.pomodoro.type);
        return {
          pomodoro: {
            ...state.pomodoro,
            isActive: false,
            duration,
            totalDuration: duration,
            endsAt: null,
            currentSessionStartedAt: null,
            currentSessionDistractions: 0
          }
        };
      }),

      tickPomodoro: () => set((state) => {
        if (!state.pomodoro.isActive) return {};
        const now = Date.now();
        const endsAt =
          typeof state.pomodoro.endsAt === 'number'
            ? state.pomodoro.endsAt
            : now + Math.max(0, state.pomodoro.duration) * 1000;
        const nextDuration = Math.max(0, Math.ceil((endsAt - now) / 1000));
        
        if (nextDuration <= 0) {
          // Play a native sound trigger on completion
          try {
            const context = new (window.AudioContext || (window as any).webkitAudioContext)();
            const osc = context.createOscillator();
            const gain = context.createGain();
            osc.connect(gain);
            gain.connect(context.destination);
            osc.frequency.value = 880; // High frequency beep
            gain.gain.setValueAtTime(0, context.currentTime);
            gain.gain.linearRampToValueAtTime(0.3, context.currentTime + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + 0.5);
            osc.start(context.currentTime);
            osc.stop(context.currentTime + 0.5);
          } catch (e) {
            console.warn("Audio Context playback not allowed by policy yet");
          }

          // Trigger screen notification
          if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
            new Notification(
              state.pomodoro.type === 'focus' 
                ? 'Time to Rest!' 
                : 'Back to Work!',
              { body: state.pomodoro.type === 'focus' ? 'Take a 5-minute break.' : 'Start your focus block.' }
            );
          }

          const wasFocus = state.pomodoro.type === 'focus';
          let nextFocusSessions = state.focusSessions;
          let nextPendingReview = state.pendingSessionReview;
          let nextStats = state.stats;

          if (wasFocus) {
            const finishedDate = new Date(now);
            const localDate = getLocalDateKey(finishedDate);
            const record: FocusSessionRecord = {
              id: `fs-${now}-${Math.random().toString(36).slice(2, 6)}`,
              task: state.pomodoro.currentTask || '',
              plannedSeconds: state.pomodoro.totalDuration,
              actualSeconds: state.pomodoro.totalDuration,
              startedAt: state.pomodoro.currentSessionStartedAt ?? now - state.pomodoro.totalDuration * 1000,
              endedAt: now,
              localDate,
              hour: finishedDate.getHours(),
              distractions: state.pomodoro.currentSessionDistractions ?? 0,
            };
            nextFocusSessions = [record, ...state.focusSessions].slice(0, 200);
            nextPendingReview = record;

            // Update local daily focus total & recalculate goal-based streak
            const goalMinutes = state.stats.dailyFocusGoalMinutes ?? 60;
            const prevDaily = state.stats.dailyFocusSeconds || {};
            const updatedTodaySecs = (prevDaily[localDate] ?? 0) + state.pomodoro.totalDuration;
            const nextDaily = { ...prevDaily, [localDate]: updatedTodaySecs };
            const nextFocusStreak = computeFocusStreak(nextDaily, goalMinutes, finishedDate);
            const metToday = updatedTodaySecs >= goalMinutes * 60;

            nextStats = {
              ...state.stats,
              dailyFocusSeconds: nextDaily,
              focusStreak: nextFocusStreak,
              lastGoalMetDate: metToday ? localDate : (state.stats.lastGoalMetDate || ''),
            };
          }

          // Cycle Pomodoro Types automatically
          let nextType: PomodoroState['type'] = 'focus';
          let duration = 25 * 60;
          if (wasFocus) {
            nextType = 'shortBreak';
            duration = 5 * 60;
          }

          return {
            focusSessions: nextFocusSessions,
            pendingSessionReview: nextPendingReview,
            stats: nextStats,
            pomodoro: {
              isActive: false,
              type: nextType,
              duration,
              totalDuration: duration,
              endsAt: null,
              currentTask: '',
              currentSessionStartedAt: null,
              currentSessionDistractions: 0
            }
          };
        }

        if (nextDuration === state.pomodoro.duration && endsAt === state.pomodoro.endsAt) {
          return {};
        }

        return {
          pomodoro: {
            ...state.pomodoro,
            duration: nextDuration,
            endsAt
          }
        };
      }),

      setPomodoroType: (type) => set(() => {
        const duration = getDefaultDurationForType(type);
        return {
          pomodoro: {
            isActive: false,
            type,
            duration,
            totalDuration: duration,
            endsAt: null,
            currentTask: '',
            currentSessionStartedAt: null,
            currentSessionDistractions: 0
          }
        };
      }),

      reviewSessionOutcome: (sessionId, outcome) => set((state) => ({
        focusSessions: state.focusSessions.map((s) =>
          s.id === sessionId ? { ...s, outcome } : s
        ),
        pendingSessionReview:
          state.pendingSessionReview?.id === sessionId ? null : state.pendingSessionReview
      })),

      dismissSessionReview: () => set({ pendingSessionReview: null }),

      emergencyExitFocus: (reason) => set((state) => {
        const now = Date.now();
        const remaining = getRemainingPomodoroSeconds(state.pomodoro, now);
        const actualSeconds = Math.max(0, state.pomodoro.totalDuration - remaining);
        const finishedDate = new Date(now);
        const localDate = getLocalDateKey(finishedDate);

        const record: FocusSessionRecord = {
          id: `fs-exit-${now}-${Math.random().toString(36).slice(2, 6)}`,
          task: state.pomodoro.currentTask || '',
          plannedSeconds: state.pomodoro.totalDuration,
          actualSeconds,
          startedAt: state.pomodoro.currentSessionStartedAt ?? now - actualSeconds * 1000,
          endedAt: now,
          localDate,
          hour: finishedDate.getHours(),
          distractions: state.pomodoro.currentSessionDistractions ?? 0,
          outcome: 'not_done',
          exitedEarly: true,
          exitReason: reason.trim(),
        };

        const defaultFocusDuration = getDefaultDurationForType('focus');
        return {
          focusSessions: [record, ...state.focusSessions].slice(0, 200),
          pendingSessionReview: null,
          pomodoro: {
            isActive: false,
            type: 'focus',
            duration: defaultFocusDuration,
            totalDuration: defaultFocusDuration,
            endsAt: null,
            currentTask: '',
            currentSessionStartedAt: null,
            currentSessionDistractions: 0,
          },
        };
      }),

      setDailyFocusGoalMinutes: (minutes) => set((state) => {
        const clamped = Math.max(5, Math.min(720, Math.round(minutes)));
        const daily = state.stats.dailyFocusSeconds || {};
        const todayKey = getLocalDateKey();
        const metToday = (daily[todayKey] ?? 0) >= clamped * 60;
        const focusStreak = computeFocusStreak(daily, clamped);
        return {
          stats: {
            ...state.stats,
            dailyFocusGoalMinutes: clamped,
            focusStreak,
            lastGoalMetDate: metToday ? todayKey : state.stats.lastGoalMetDate,
          }
        };
      }),

      // Focus Site Blocker list (persisted per profile)
      blockedSites: [],

      addBlockedSite: (raw) => set((state) => {
        let domain = raw.trim().toLowerCase();
        if (!domain) return {};
        try {
          if (/^https?:\/\//i.test(domain)) {
            domain = new URL(domain).hostname.toLowerCase();
          }
        } catch {
          return {};
        }
        domain = domain.replace(/^www\./, '').replace(/\.+$/, '');
        if (!/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/.test(domain)) {
          return {};
        }
        if ((state.blockedSites || []).includes(domain)) return {};
        return { blockedSites: [...(state.blockedSites || []), domain] };
      }),

      removeBlockedSite: (domain) => set((state) => ({
        blockedSites: (state.blockedSites || []).filter((d) => d !== domain),
      })),

      // Clip Bookmarks
      bookmarks: [],

      addBookmark: (videoId, videoTitle, timestamp, note) => set((state) => {
        const newBookmark: Bookmark = {
          id: `bookmark-${Date.now()}`,
          videoId,
          videoTitle,
          timestamp,
          note,
          createdAt: Date.now()
        };
        return { bookmarks: [newBookmark, ...state.bookmarks] };
      }),

      removeBookmark: (id) => set((state) => ({
        bookmarks: state.bookmarks.filter((b) => b.id !== id)
      })),

      // Watch History and Analytics
      history: [],
      stats: DEFAULT_STATS,

      addHistoryLog: (title, url, duration) => set((state) => {
        const log: WatchHistory = {
          id: `history-${Date.now()}`,
          title,
          url,
          watchedAt: Date.now(),
          duration
        };
        return {
          history: [log, ...state.history].slice(0, 50), // Cap at 50 logs
          stats: {
            ...state.stats,
            videoCount: state.stats.videoCount + 1
          }
        };
      }),

      trackWatchSeconds: (seconds, category = 'Other') => set((state) => {
        const now = new Date();
        const today = getLocalDateKey(now);
        const currentHour = now.getHours();
        
        // Calculate local watch streak (separate from goal-based focusStreak)
        let nextStreak = state.stats.streak;
        if (state.stats.lastWatchedDate === '') {
          nextStreak = 1;
        } else {
          const [ly, lm, ld] = state.stats.lastWatchedDate.split('-').map(Number);
          const lastLocal = new Date(ly, (lm || 1) - 1, ld || 1);
          const todayLocal = new Date(now.getFullYear(), now.getMonth(), now.getDate());
          const diffDays = Math.round((todayLocal.getTime() - lastLocal.getTime()) / (1000 * 60 * 60 * 24));
          
          if (diffDays === 1) {
            nextStreak += 1;
          } else if (diffDays > 1) {
            nextStreak = 1; // Reset streak if missed a day
          }
        }

        // Peak Hours map
        const nextHours = { ...state.stats.peakHours };
        nextHours[currentHour] = (nextHours[currentHour] || 0) + seconds;

        // Categories map
        const nextCategories = { ...state.stats.categories };
        nextCategories[category] = (nextCategories[category] || 0) + seconds;

        return {
          stats: {
            ...state.stats,
            totalTime: state.stats.totalTime + seconds,
            categories: nextCategories,
            peakHours: nextHours,
            streak: nextStreak,
            lastWatchedDate: today
          }
        };
      }),

      logDistraction: () => set((state) => ({
        stats: {
          ...state.stats,
          distractions: (state.stats.distractions ?? 0) + 1
        },
        pomodoro:
          state.pomodoro.type === 'focus'
            ? {
                ...state.pomodoro,
                currentSessionDistractions: (state.pomodoro.currentSessionDistractions ?? 0) + 1
              }
            : state.pomodoro
      }))
    }),
    {
      name: 'aetherdeck-productivity-storage',
      storage: createProfileScopedStorage('productivity-storage'),
      onRehydrateStorage: () => (state) => {
        // Auto-resume: always restore timer PAUSED with accurate remaining time
        if (state && (state.pomodoro.isActive || typeof state.pomodoro.endsAt === 'number')) {
          const remaining = getRemainingPomodoroSeconds(state.pomodoro);
          state.pomodoro = {
            ...state.pomodoro,
            isActive: false,
            duration: remaining,
            endsAt: null
          };
          queueMicrotask(() => {
            useProductivityStore.setState((s) => ({
              pomodoro: {
                ...s.pomodoro,
                isActive: false,
                duration: remaining,
                endsAt: null
              }
            }));
          });
        }
      }
    }
  )
);

export const resetProductivityInMemory = () => {
  useProductivityStore.setState({
    pomodoro: {
      isActive: false,
      type: 'focus',
      duration: 25 * 60,
      totalDuration: 25 * 60,
      endsAt: null,
      currentTask: '',
      currentSessionStartedAt: null,
      currentSessionDistractions: 0,
    },
    focusSessions: [],
    pendingSessionReview: null,
    blockedSites: [],
    bookmarks: [],
    history: [],
    stats: {
      ...DEFAULT_STATS,
      categories: { ...DEFAULT_STATS.categories },
      peakHours: {},
      dailyFocusSeconds: {},
    },
  });
};
