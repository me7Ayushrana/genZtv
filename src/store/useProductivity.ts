import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type { Bookmark, PomodoroState, WatchStats, WatchHistory } from '../types';
import { createProfileScopedStorage } from '../utils/profileStorage';

interface ProductivityState {
  // Pomodoro
  pomodoro: PomodoroState;
  startPomodoro: () => void;
  pausePomodoro: () => void;
  resetPomodoro: () => void;
  tickPomodoro: () => void;
  setPomodoroType: (type: PomodoroState['type']) => void;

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
  distractions: 0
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
        endsAt: null
      },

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
            endsAt: now + remaining * 1000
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
            endsAt: null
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
          } else {
            alert(state.pomodoro.type === 'focus' ? 'Focus block finished! Take a break.' : 'Break finished! Back to focus.');
          }

          // Cycle Pomodoro Types automatically
          let nextType: PomodoroState['type'] = 'focus';
          let duration = 25 * 60;
          if (state.pomodoro.type === 'focus') {
            nextType = 'shortBreak';
            duration = 5 * 60;
          }

          return {
            pomodoro: {
              isActive: false,
              type: nextType,
              duration,
              totalDuration: duration,
              endsAt: null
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
            endsAt: null
          }
        };
      }),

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
        const today = new Date().toISOString().split('T')[0];
        const currentHour = new Date().getHours();
        
        // Calculate Streak
        let nextStreak = state.stats.streak;
        if (state.stats.lastWatchedDate === '') {
          nextStreak = 1;
        } else {
          const lastDate = new Date(state.stats.lastWatchedDate);
          const currentDate = new Date(today);
          const diffTime = Math.abs(currentDate.getTime() - lastDate.getTime());
          const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
          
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
        }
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
    },
    bookmarks: [],
    history: [],
    stats: {
      ...DEFAULT_STATS,
      categories: { ...DEFAULT_STATS.categories },
      peakHours: {},
    },
  });
};
