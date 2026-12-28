import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createProfileScopedStorage } from '../utils/profileStorage';
import {
  createInitialSm2State,
  scheduleNextReview,
  type ReviewRating,
  type Sm2State,
} from '../utils/sm2';

export const DAILY_AI_FLASHCARD_LIMIT = 10;
export const MAX_AI_INPUT_CHARS = 20000;

export interface Flashcard extends Sm2State {
  id: string;
  front: string;
  back: string;
  hint?: string;
  deck: string;
  sourceTitle?: string;
  createdAt: number;
  updatedAt: number;
}

export interface FlashcardDraft {
  front: string;
  back: string;
  hint?: string;
  deck?: string;
  sourceTitle?: string;
}

interface DailyAiUsage {
  date: string; // local YYYY-MM-DD
  count: number;
}

const getTodayLocalKey = (): string => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

interface FlashcardsState {
  cards: Flashcard[];
  dailyAiUsage: DailyAiUsage;

  addCards: (drafts: FlashcardDraft[]) => number;
  updateCard: (id: string, updates: Partial<Pick<Flashcard, 'front' | 'back' | 'hint' | 'deck'>>) => void;
  deleteCard: (id: string) => void;
  reviewCard: (id: string, rating: ReviewRating) => void;
  getDueCards: (now?: number) => Flashcard[];
  getRemainingAiUses: () => number;
  recordAiUsage: () => void;
}

export const useFlashcardsStore = create<FlashcardsState>()(
  persist(
    (set, get) => ({
      cards: [],
      dailyAiUsage: { date: getTodayLocalKey(), count: 0 },

      addCards: (drafts) => {
        const now = Date.now();
        const created: Flashcard[] = [];
        for (const d of drafts) {
          const front = d.front.trim();
          const back = d.back.trim();
          if (!front || !back) continue;
          created.push({
            id: `fc-${now}-${Math.random().toString(36).slice(2, 7)}`,
            front,
            back,
            ...(d.hint?.trim() ? { hint: d.hint.trim() } : {}),
            deck: d.deck?.trim() || 'General',
            ...(d.sourceTitle?.trim() ? { sourceTitle: d.sourceTitle.trim() } : {}),
            ...createInitialSm2State(now),
            createdAt: now,
            updatedAt: now,
          });
        }
        if (created.length === 0) return 0;
        set((state) => ({
          cards: [...created, ...state.cards],
        }));
        return created.length;
      },

      updateCard: (id, updates) =>
        set((state) => ({
          cards: state.cards.map((card) =>
            card.id === id
              ? {
                  ...card,
                  ...updates,
                  updatedAt: Date.now(),
                }
              : card
          ),
        })),

      deleteCard: (id) =>
        set((state) => ({
          cards: state.cards.filter((card) => card.id !== id),
        })),

      reviewCard: (id, rating) =>
        set((state) => ({
          cards: state.cards.map((card) => {
            if (card.id !== id) return card;
            const nextSm2 = scheduleNextReview(card, rating);
            return {
              ...card,
              ...nextSm2,
              updatedAt: Date.now(),
            };
          }),
        })),

      getDueCards: (now = Date.now()) => {
        return get()
          .cards.filter((card) => card.dueAt <= now)
          .sort((a, b) => a.dueAt - b.dueAt);
      },

      getRemainingAiUses: () => {
        const today = getTodayLocalKey();
        const usage = get().dailyAiUsage;
        if (!usage || usage.date !== today) return DAILY_AI_FLASHCARD_LIMIT;
        return Math.max(0, DAILY_AI_FLASHCARD_LIMIT - usage.count);
      },

      recordAiUsage: () =>
        set((state) => {
          const today = getTodayLocalKey();
          const currentCount = state.dailyAiUsage?.date === today ? state.dailyAiUsage.count : 0;
          return {
            dailyAiUsage: { date: today, count: currentCount + 1 },
          };
        }),
    }),
    {
      name: 'aetherdeck-flashcards-storage',
      storage: createProfileScopedStorage('flashcards-storage'),
      version: 1,
    }
  )
);

export const resetFlashcardsInMemory = () => {
  useFlashcardsStore.setState({
    cards: [],
    dailyAiUsage: { date: getTodayLocalKey(), count: 0 },
  });
};
