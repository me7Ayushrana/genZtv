import { create } from 'zustand';
import {
  type LocalProfile,
  loadProfilesRegistry,
  saveProfilesRegistry,
  getActiveProfileId,
  setActiveProfileId,
  hasLegacyLocalStorageData,
  migrateLegacyLocalStorageToProfile,
  generatePinSalt,
  hashPin,
  isValidPin,
} from '../utils/profileStorage';
import { migrateLegacyDBToProfile } from '../utils/db';
import { useWorkspaceStore, resetWorkspaceInMemory } from './useWorkspace';
import { useProductivityStore, resetProductivityInMemory } from './useProductivity';
import { useThemeStore, resetThemeInMemory, applyThemeToDOM, SYSTEM_THEMES } from './useTheme';
import { useFlashcardsStore, resetFlashcardsInMemory } from './useFlashcards';

interface ProfileActionResult {
  ok: boolean;
  error?: string;
  migratedLegacy?: boolean;
}

interface ProfileStoreState {
  profiles: LocalProfile[];
  activeProfileId: string | null;
  hasLegacyData: boolean;

  createProfile: (name: string, pin: string) => Promise<ProfileActionResult>;
  selectProfile: (profileId: string, pin: string) => Promise<ProfileActionResult>;
  logout: () => void;
}

const hydrateStoresForProfile = (profileId: string) => {
  // Pause writes by clearing active ID while resetting in-memory state to defaults
  // so persist never overwrites the target profile's saved data with defaults.
  setActiveProfileId(null);
  resetWorkspaceInMemory();
  resetProductivityInMemory();
  resetThemeInMemory();
  resetFlashcardsInMemory();

  // Now point the profile-scoped storage adapters at the target profile and rehydrate
  setActiveProfileId(profileId);
  useProductivityStore.persist.rehydrate();
  useThemeStore.persist.rehydrate();
  useWorkspaceStore.persist.rehydrate();
  useFlashcardsStore.persist.rehydrate();

  // Apply the rehydrated theme immediately
  const themeState = useThemeStore.getState();
  const activeTheme =
    themeState.themes.find((t) => t.id === themeState.activeThemeId) || SYSTEM_THEMES[0];
  applyThemeToDOM(activeTheme, themeState.customCSS);
};

const initialProfiles = loadProfilesRegistry();
const storedActiveId = getActiveProfileId();
const validInitialActiveId =
  storedActiveId && initialProfiles.some((p) => p.id === storedActiveId) ? storedActiveId : null;

if (storedActiveId && !validInitialActiveId) {
  setActiveProfileId(null);
}

export const useProfileStore = create<ProfileStoreState>()((set, get) => ({
  profiles: initialProfiles,
  activeProfileId: validInitialActiveId,
  hasLegacyData: initialProfiles.length === 0 && hasLegacyLocalStorageData(),

  createProfile: async (rawName, rawPin) => {
    const name = rawName.trim();
    const pin = rawPin.trim();

    if (!name) {
      return { ok: false, error: 'Please enter a profile name.' };
    }
    if (!isValidPin(pin)) {
      return { ok: false, error: 'PIN must be exactly 4 digits.' };
    }

    const existing = get().profiles;
    if (existing.some((p) => p.name.toLowerCase() === name.toLowerCase())) {
      return { ok: false, error: 'A profile with that name already exists.' };
    }

    const id = `profile-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const pinSalt = generatePinSalt();
    const pinHash = await hashPin(pin, pinSalt);

    const newProfile: LocalProfile = {
      id,
      name,
      pinSalt,
      pinHash,
      createdAt: Date.now(),
    };

    const isFirstProfile = existing.length === 0;
    let migratedLegacy = false;

    // Move existing pre-profile data into the first created profile so nothing is lost
    if (isFirstProfile) {
      migratedLegacy = migrateLegacyLocalStorageToProfile(id);
      const migratedFiles = await migrateLegacyDBToProfile(id);
      if (migratedFiles > 0) migratedLegacy = true;
    }

    const nextProfiles = [...existing, newProfile];
    saveProfilesRegistry(nextProfiles);

    hydrateStoresForProfile(id);

    set({
      profiles: nextProfiles,
      activeProfileId: id,
      hasLegacyData: false,
    });

    return { ok: true, migratedLegacy };
  },

  selectProfile: async (profileId, rawPin) => {
    const pin = rawPin.trim();
    const profile = get().profiles.find((p) => p.id === profileId);

    if (!profile) {
      return { ok: false, error: 'Profile not found.' };
    }
    if (!isValidPin(pin)) {
      return { ok: false, error: 'Enter your 4-digit PIN.' };
    }

    const candidateHash = await hashPin(pin, profile.pinSalt);
    if (candidateHash !== profile.pinHash) {
      return { ok: false, error: 'Incorrect PIN. Please try again.' };
    }

    hydrateStoresForProfile(profile.id);
    set({ activeProfileId: profile.id });
    return { ok: true };
  },

  logout: () => {
    // Flush live video playback timestamps & note drafts BEFORE clearing active profile ID
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new Event('genztv:flush-save'));
    }

    // Pause any running timer first while active profile is still set so it persists cleanly
    useProductivityStore.getState().pausePomodoro();

    if (typeof document !== 'undefined' && document.fullscreenElement) {
      document.exitFullscreen().catch(() => {});
    }

    // Clear active profile ID BEFORE resetting in-memory stores so writes are no-ops
    setActiveProfileId(null);
    resetWorkspaceInMemory();
    resetProductivityInMemory();
    resetThemeInMemory();
    resetFlashcardsInMemory();
    // Apply dark theme (SYSTEM_THEMES[1]) so the dark ProfileGate always has crisp light text
    applyThemeToDOM(SYSTEM_THEMES[1] || SYSTEM_THEMES[0], '');

    set({ activeProfileId: null });
  },
}));
