import { createJSONStorage, type StateStorage } from 'zustand/middleware';

export interface LocalProfile {
  id: string;
  name: string;
  pinSalt: string;
  pinHash: string;
  createdAt: number;
}

export const PROFILES_REGISTRY_KEY = 'aetherdeck-profiles';
export const ACTIVE_PROFILE_KEY = 'aetherdeck-active-profile-id';
export const LEGACY_MIGRATED_KEY = 'aetherdeck-legacy-migrated';

export const LEGACY_KEYS = {
  workspace: 'aetherdeck-workspace-storage',
  productivity: 'aetherdeck-productivity-storage',
  theme: 'aetherdeck-theme-storage',
  viewMode: 'aetherdeck-view-mode',
} as const;

export const getProfileStorageKey = (profileId: string, baseName: string): string => {
  return `aetherdeck-profile:${profileId}:${baseName}`;
};

export const getActiveProfileId = (): string | null => {
  try {
    return window.localStorage.getItem(ACTIVE_PROFILE_KEY) || null;
  } catch {
    return null;
  }
};

export const setActiveProfileId = (profileId: string | null): void => {
  try {
    if (profileId) {
      window.localStorage.setItem(ACTIVE_PROFILE_KEY, profileId);
    } else {
      window.localStorage.removeItem(ACTIVE_PROFILE_KEY);
    }
  } catch {
    // ignore storage errors
  }
};

export const loadProfilesRegistry = (): LocalProfile[] => {
  try {
    const raw = window.localStorage.getItem(PROFILES_REGISTRY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveProfilesRegistry = (profiles: LocalProfile[]): void => {
  try {
    window.localStorage.setItem(PROFILES_REGISTRY_KEY, JSON.stringify(profiles));
  } catch {
    // ignore storage errors
  }
};

export const getProfileViewMode = (profileId: string | null): 'landing' | 'dashboard' => {
  if (!profileId) return 'landing';
  try {
    const saved = window.localStorage.getItem(getProfileStorageKey(profileId, 'view-mode'));
    return saved === 'dashboard' ? 'dashboard' : 'landing';
  } catch {
    return 'landing';
  }
};

export const setProfileViewMode = (profileId: string | null, mode: 'landing' | 'dashboard'): void => {
  if (!profileId) return;
  try {
    window.localStorage.setItem(getProfileStorageKey(profileId, 'view-mode'), mode);
  } catch {
    // ignore storage errors
  }
};

export const hasLegacyLocalStorageData = (): boolean => {
  try {
    if (window.localStorage.getItem(LEGACY_MIGRATED_KEY) === 'true') {
      return false;
    }
    return Object.values(LEGACY_KEYS).some((key) => window.localStorage.getItem(key) !== null);
  } catch {
    return false;
  }
};

/**
 * Moves all pre-profile localStorage keys into the first created profile
 * and removes the legacy keys so data is never lost or duplicated.
 */
export const migrateLegacyLocalStorageToProfile = (profileId: string): boolean => {
  let migratedAny = false;
  try {
    const mapping: Array<[string, string]> = [
      [LEGACY_KEYS.workspace, getProfileStorageKey(profileId, 'workspace-storage')],
      [LEGACY_KEYS.productivity, getProfileStorageKey(profileId, 'productivity-storage')],
      [LEGACY_KEYS.theme, getProfileStorageKey(profileId, 'theme-storage')],
      [LEGACY_KEYS.viewMode, getProfileStorageKey(profileId, 'view-mode')],
    ];

    for (const [legacyKey, targetKey] of mapping) {
      const existing = window.localStorage.getItem(legacyKey);
      if (existing !== null) {
        if (window.localStorage.getItem(targetKey) === null) {
          window.localStorage.setItem(targetKey, existing);
        }
        window.localStorage.removeItem(legacyKey);
        migratedAny = true;
      }
    }

    window.localStorage.setItem(LEGACY_MIGRATED_KEY, 'true');
  } catch (err) {
    console.error('Failed to migrate legacy localStorage data:', err);
  }
  return migratedAny;
};

/**
 * Zustand StateStorage adapter that scopes reads/writes to the active profile.
 * While no profile is active, reads return null and writes/removals are no-ops
 * so logging out can never overwrite any profile's data.
 */
export const createProfileScopedStorage = (baseName: string) => {
  const adapter: StateStorage = {
    getItem: () => {
      const profileId = getActiveProfileId();
      if (!profileId) return null;
      try {
        return window.localStorage.getItem(getProfileStorageKey(profileId, baseName));
      } catch {
        return null;
      }
    },
    setItem: (_name, value) => {
      const profileId = getActiveProfileId();
      if (!profileId) return;
      try {
        window.localStorage.setItem(getProfileStorageKey(profileId, baseName), value);
      } catch {
        // ignore storage errors
      }
    },
    removeItem: () => {
      const profileId = getActiveProfileId();
      if (!profileId) return;
      try {
        window.localStorage.removeItem(getProfileStorageKey(profileId, baseName));
      } catch {
        // ignore storage errors
      }
    },
  };

  return createJSONStorage(() => adapter);
};

// Pure-JS SHA-256 fallback only used if crypto.subtle is unavailable (e.g. plain HTTP LAN origin)
const fallbackSha256Hex = (input: string): string => {
  const bytes = new TextEncoder().encode(input);
  const K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  const H = new Uint32Array([
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
  ]);
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(bytes);
  padded[bytes.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);

  const w = new Uint32Array(64);
  const rotr = (n: number, b: number) => (n >>> b) | (n << (32 - b));

  for (let i = 0; i < paddedLen; i += 64) {
    for (let t = 0; t < 16; t++) w[t] = view.getUint32(i + t * 4, false);
    for (let t = 16; t < 64; t++) {
      const s0 = rotr(w[t - 15], 7) ^ rotr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
      const s1 = rotr(w[t - 2], 17) ^ rotr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
      w[t] = (w[t - 16] + s0 + w[t - 7] + s1) >>> 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let t = 0; t < 64; t++) {
      const S1 = rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25);
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + K[t] + w[t]) >>> 0;
      const S0 = rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22);
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + temp1) >>> 0;
      d = c; c = b; b = a; a = (temp1 + temp2) >>> 0;
    }
    H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0;
    H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
    H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0;
    H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
  }

  return Array.from(H)
    .map((v) => v.toString(16).padStart(8, '0'))
    .join('');
};

export const generatePinSalt = (): string => {
  const bytes = new Uint8Array(16);
  if (window.crypto && window.crypto.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
};

export const hashPin = async (pin: string, salt: string): Promise<string> => {
  const payload = `${salt}:${pin}`;
  if (window.crypto?.subtle?.digest) {
    const encoded = new TextEncoder().encode(payload);
    const buffer = await window.crypto.subtle.digest('SHA-256', encoded);
    return Array.from(new Uint8Array(buffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return fallbackSha256Hex(payload);
};

export const isValidPin = (pin: string): boolean => /^\d{4}$/.test(pin);
