import { getAllFileEntries, replaceAllFileEntries, type StoredFileEntry } from './db';
import {
  getProfileStorageKey,
  getProfileViewMode,
  setProfileViewMode,
} from './profileStorage';
import { useWorkspaceStore } from '../store/useWorkspace';
import { useProductivityStore, getRemainingPomodoroSeconds } from '../store/useProductivity';
import { useThemeStore, applyThemeToDOM, SYSTEM_THEMES } from '../store/useTheme';
import { useFlashcardsStore } from '../store/useFlashcards';
import type { Workspace } from '../types';

export const BACKUP_FORMAT = 'genztv-backup';
export const BACKUP_SCHEMA_VERSION = 1;
const MAX_SINGLE_FILE_BYTES = 100 * 1024 * 1024; // 100 MB safety cap per embedded file
const MAX_TOTAL_BACKUP_CHARS = 250 * 1024 * 1024; // ~250 MB JSON string cap

const FORBIDDEN_KEY_NAMES = new Set([
  'pinhash',
  'pinsalt',
  'pin',
  'token',
  'accesstoken',
  'refreshtoken',
  'authtoken',
  'idtoken',
  'sessiontoken',
  'logintoken',
  'apikey',
  'secret',
  'password',
]);

const BASE_STORAGE_KEYS = {
  workspace: 'workspace-storage',
  productivity: 'productivity-storage',
  theme: 'theme-storage',
  flashcards: 'flashcards-storage',
} as const;

export interface BackupFileRecord {
  key: string;
  type: string;
  size: number;
  dataBase64: string;
}

export interface GenZtvBackup {
  format: typeof BACKUP_FORMAT;
  schemaVersion: typeof BACKUP_SCHEMA_VERSION;
  exportedAt: number;
  profile: {
    name: string;
    createdAt: number;
  };
  data: {
    workspace: Record<string, unknown> | null;
    productivity: Record<string, unknown> | null;
    theme: Record<string, unknown> | null;
    flashcards?: Record<string, unknown> | null;
    viewMode: 'landing' | 'dashboard';
  };
  files: BackupFileRecord[];
}

export interface BackupSummary {
  profileName: string;
  exportedAt: number;
  workspaceCount: number;
  tileCount: number;
  noteCount: number;
  bookmarkCount: number;
  focusSessionCount: number;
  customThemeCount: number;
  fileCount: number;
  totalFileBytes: number;
}

export interface BackupValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  preview?: BackupSummary;
  backup?: GenZtvBackup;
}

const VALID_TILE_TYPES = new Set([
  'video',
  'pdf',
  'note',
  'image',
  'website',
  'local_video',
  'local_audio',
  'file',
  'code',
]);

const stripForbiddenKeys = (value: unknown, strippedCountRef?: { count: number }): unknown => {
  if (Array.isArray(value)) {
    return value.map((item) => stripForbiddenKeys(item, strippedCountRef));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (FORBIDDEN_KEY_NAMES.has(key.toLowerCase())) {
        if (strippedCountRef) strippedCountRef.count += 1;
        continue;
      }
      out[key] = stripForbiddenKeys(val, strippedCountRef);
    }
    return out;
  }
  return value;
};

const isPlainObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const blobToBase64 = async (blob: Blob): Promise<string> => {
  const buffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    parts.push(String.fromCharCode(...bytes.subarray(i, i + chunkSize)));
  }
  return btoa(parts.join(''));
};

const base64ToBlob = (base64: string, type: string): Blob => {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: type || 'application/octet-stream' });
};

const isValidBase64 = (str: string): boolean => {
  if (str.length === 0) return true;
  if (str.length % 4 !== 0) return false;
  return /^[A-Za-z0-9+/]*={0,2}$/.test(str);
};

export const formatBytes = (bytes: number): string => {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const safeReadParsedStorage = (profileId: string, baseName: string): Record<string, unknown> | null => {
  try {
    const raw = window.localStorage.getItem(getProfileStorageKey(profileId, baseName));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return isPlainObject(parsed) ? (stripForbiddenKeys(parsed) as Record<string, unknown>) : null;
  } catch {
    return null;
  }
};

const computeSummary = (backup: GenZtvBackup): BackupSummary => {
  const wsState = isPlainObject(backup.data.workspace?.state)
    ? backup.data.workspace.state
    : backup.data.workspace;
  const prodState = isPlainObject(backup.data.productivity?.state)
    ? backup.data.productivity.state
    : backup.data.productivity;
  const themeState = isPlainObject(backup.data.theme?.state)
    ? backup.data.theme.state
    : backup.data.theme;

  const workspaces = Array.isArray(wsState?.workspaces) ? wsState.workspaces : [];
  let tileCount = 0;
  let noteCount = 0;
  for (const ws of workspaces) {
    if (isPlainObject(ws) && Array.isArray(ws.tiles)) {
      tileCount += ws.tiles.length;
      for (const t of ws.tiles) {
        if (isPlainObject(t) && t.type === 'note') noteCount += 1;
      }
    }
  }

  const bookmarks = Array.isArray(prodState?.bookmarks) ? prodState.bookmarks : [];
  const focusSessions = Array.isArray(prodState?.focusSessions) ? prodState.focusSessions : [];
  const themes = Array.isArray(themeState?.themes) ? themeState.themes : [];
  const customThemeCount = themes.filter((t) => isPlainObject(t) && !t.isSystem).length;

  const totalFileBytes = backup.files.reduce((sum, f) => sum + (f.size || 0), 0);

  return {
    profileName: backup.profile.name,
    exportedAt: backup.exportedAt,
    workspaceCount: workspaces.length,
    tileCount,
    noteCount,
    bookmarkCount: bookmarks.length,
    focusSessionCount: focusSessions.length,
    customThemeCount,
    fileCount: backup.files.length,
    totalFileBytes,
  };
};

export const getCurrentProfileSummary = async (
  profileId: string,
  profileName: string
): Promise<BackupSummary> => {
  const wsStore = useWorkspaceStore.getState();
  const prodStore = useProductivityStore.getState();
  const themeStore = useThemeStore.getState();
  const files = await getAllFileEntries(profileId);

  let tileCount = 0;
  let noteCount = 0;
  for (const ws of wsStore.workspaces) {
    tileCount += ws.tiles.length;
    for (const t of ws.tiles) {
      if (t.type === 'note') noteCount += 1;
    }
  }

  return {
    profileName,
    exportedAt: Date.now(),
    workspaceCount: wsStore.workspaces.length,
    tileCount,
    noteCount,
    bookmarkCount: prodStore.bookmarks.length,
    focusSessionCount: prodStore.focusSessions.length,
    customThemeCount: themeStore.themes.filter((t) => !t.isSystem).length,
    fileCount: files.length,
    totalFileBytes: files.reduce((sum, f) => sum + f.blob.size, 0),
  };
};

export const buildProfileBackup = async (
  profileId: string,
  profileName: string,
  profileCreatedAt: number
): Promise<GenZtvBackup> => {
  // Flush any pending note/video saves before snapshotting
  window.dispatchEvent(new Event('genztv:flush-save'));

  const fileEntries = await getAllFileEntries(profileId);
  const files: BackupFileRecord[] = [];
  for (const entry of fileEntries) {
    const dataBase64 = await blobToBase64(entry.blob);
    files.push({
      key: entry.key,
      type: entry.blob.type || 'application/octet-stream',
      size: entry.blob.size,
      dataBase64,
    });
  }

  const backup: GenZtvBackup = {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt: Date.now(),
    profile: {
      name: profileName,
      createdAt: profileCreatedAt,
    },
    data: {
      workspace: safeReadParsedStorage(profileId, BASE_STORAGE_KEYS.workspace),
      productivity: safeReadParsedStorage(profileId, BASE_STORAGE_KEYS.productivity),
      theme: safeReadParsedStorage(profileId, BASE_STORAGE_KEYS.theme),
      flashcards: safeReadParsedStorage(profileId, BASE_STORAGE_KEYS.flashcards),
      viewMode: getProfileViewMode(profileId),
    },
    files,
  };

  return stripForbiddenKeys(backup) as GenZtvBackup;
};

export const downloadProfileBackup = async (
  profileId: string,
  profileName: string,
  profileCreatedAt: number
): Promise<{ fileName: string; summary: BackupSummary; byteSize: number }> => {
  const backup = await buildProfileBackup(profileId, profileName, profileCreatedAt);
  const json = JSON.stringify(backup);
  const blob = new Blob([json], { type: 'application/json' });
  const dateStr = new Date(backup.exportedAt).toISOString().slice(0, 10);
  const safeName = profileName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'profile';
  const fileName = `genztv-backup-${safeName}-${dateStr}.json`;

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);

  return { fileName, summary: computeSummary(backup), byteSize: blob.size };
};

export const parseAndValidateBackup = async (file: File): Promise<BackupValidationResult> => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!file.name.toLowerCase().endsWith('.json') && file.type && !file.type.includes('json')) {
    errors.push('Please select a valid .json genZtv backup file.');
    return { ok: false, errors, warnings };
  }

  if (file.size > MAX_TOTAL_BACKUP_CHARS) {
    errors.push(`Backup file is too large (${formatBytes(file.size)}). Maximum supported size is 250 MB.`);
    return { ok: false, errors, warnings };
  }

  let rawText = '';
  try {
    rawText = await file.text();
  } catch {
    errors.push('Could not read the selected file.');
    return { ok: false, errors, warnings };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    errors.push('The file is not valid JSON.');
    return { ok: false, errors, warnings };
  }

  if (!isPlainObject(parsed)) {
    errors.push('Backup root must be a JSON object.');
    return { ok: false, errors, warnings };
  }

  if (parsed.format !== BACKUP_FORMAT) {
    errors.push('Unrecognized file format. This is not a genZtv backup file.');
    return { ok: false, errors, warnings };
  }

  if (parsed.schemaVersion !== BACKUP_SCHEMA_VERSION) {
    errors.push(`Unsupported backup version (${String(parsed.schemaVersion)}). Expected version ${BACKUP_SCHEMA_VERSION}.`);
    return { ok: false, errors, warnings };
  }

  const strippedRef = { count: 0 };
  const cleaned = stripForbiddenKeys(parsed, strippedRef) as Record<string, unknown>;
  if (strippedRef.count > 0) {
    warnings.push(`Ignored ${strippedRef.count} sensitive field(s) (PIN hash/token) found in the backup file.`);
  }

  // Validate profile metadata
  const profileObj = isPlainObject(cleaned.profile) ? cleaned.profile : null;
  const profileName =
    typeof profileObj?.name === 'string' && profileObj.name.trim()
      ? profileObj.name.trim()
      : 'Imported Profile';
  const profileCreatedAt =
    typeof profileObj?.createdAt === 'number' && Number.isFinite(profileObj.createdAt)
      ? profileObj.createdAt
      : Date.now();

  const exportedAt =
    typeof cleaned.exportedAt === 'number' && Number.isFinite(cleaned.exportedAt)
      ? cleaned.exportedAt
      : Date.now();

  // Validate data payload
  const dataObj = isPlainObject(cleaned.data) ? cleaned.data : null;
  if (!dataObj) {
    errors.push('Backup is missing its "data" payload.');
    return { ok: false, errors, warnings };
  }

  const validatePersistEnvelope = (
    raw: unknown,
    label: string
  ): Record<string, unknown> | null => {
    if (raw === null || raw === undefined) return null;
    if (!isPlainObject(raw)) {
      errors.push(`Invalid ${label} data section.`);
      return null;
    }
    if ('state' in raw && !isPlainObject(raw.state)) {
      errors.push(`Invalid ${label} state structure.`);
      return null;
    }
    return raw;
  };

  const workspace = validatePersistEnvelope(dataObj.workspace, 'workspace');
  const productivity = validatePersistEnvelope(dataObj.productivity, 'productivity');
  const theme = validatePersistEnvelope(dataObj.theme, 'theme');
  const flashcards = validatePersistEnvelope(dataObj.flashcards, 'flashcards');

  if (workspace) {
    const wsState = isPlainObject(workspace.state) ? workspace.state : workspace;
    if ('workspaces' in wsState) {
      if (!Array.isArray(wsState.workspaces)) {
        errors.push('Workspace list must be an array.');
      } else {
        for (const ws of wsState.workspaces) {
          if (!isPlainObject(ws) || typeof ws.id !== 'string' || typeof ws.name !== 'string') {
            errors.push('One or more workspaces in the backup are malformed.');
            break;
          }
          if (!Array.isArray(ws.tiles)) {
            errors.push(`Workspace "${ws.name}" has an invalid tiles list.`);
            break;
          }
          for (const tile of ws.tiles as Workspace['tiles']) {
            if (
              !isPlainObject(tile) ||
              typeof tile.id !== 'string' ||
              typeof tile.type !== 'string' ||
              !VALID_TILE_TYPES.has(tile.type)
            ) {
              warnings.push(`Workspace "${ws.name}" contains an unknown or invalid tile type.`);
              break;
            }
          }
        }
      }
    }
  } else {
    warnings.push('Backup does not contain workspace data; existing workspaces will stay unchanged.');
  }

  const viewMode: 'landing' | 'dashboard' =
    dataObj.viewMode === 'dashboard' ? 'dashboard' : 'landing';

  // Validate IndexedDB file entries
  const validatedFiles: BackupFileRecord[] = [];
  if (!Array.isArray(cleaned.files)) {
    errors.push('Backup is missing a valid "files" array.');
  } else {
    for (let i = 0; i < cleaned.files.length; i++) {
      const f = cleaned.files[i];
      if (!isPlainObject(f) || typeof f.key !== 'string' || !f.key.trim()) {
        errors.push(`File entry #${i + 1} is missing a valid key.`);
        break;
      }
      if (typeof f.dataBase64 !== 'string' || !isValidBase64(f.dataBase64)) {
        errors.push(`File "${f.key}" contains invalid binary data.`);
        break;
      }
      const approxBytes = Math.floor((f.dataBase64.length * 3) / 4);
      if (approxBytes > MAX_SINGLE_FILE_BYTES) {
        errors.push(`File "${f.key}" exceeds the 100 MB per-file import cap.`);
        break;
      }
      validatedFiles.push({
        key: f.key,
        type: typeof f.type === 'string' && f.type ? f.type : 'application/octet-stream',
        size: typeof f.size === 'number' && Number.isFinite(f.size) && f.size >= 0 ? f.size : approxBytes,
        dataBase64: f.dataBase64,
      });
    }
  }

  if (errors.length > 0) {
    return { ok: false, errors, warnings };
  }

  const sanitizedBackup: GenZtvBackup = {
    format: BACKUP_FORMAT,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    profile: { name: profileName, createdAt: profileCreatedAt },
    data: { workspace, productivity, theme, flashcards, viewMode },
    files: validatedFiles,
  };

  return {
    ok: true,
    errors: [],
    warnings,
    preview: computeSummary(sanitizedBackup),
    backup: sanitizedBackup,
  };
};

export const applyProfileBackup = async (
  profileId: string,
  backup: GenZtvBackup
): Promise<{ viewMode: 'landing' | 'dashboard' }> => {
  // Decode all blobs BEFORE mutating anything
  const decodedEntries: StoredFileEntry[] = backup.files.map((f) => ({
    key: f.key,
    blob: base64ToBlob(f.dataBase64, f.type),
  }));

  // Snapshot existing localStorage keys so we can roll back if IndexedDB write fails
  const keys = {
    workspace: getProfileStorageKey(profileId, BASE_STORAGE_KEYS.workspace),
    productivity: getProfileStorageKey(profileId, BASE_STORAGE_KEYS.productivity),
    theme: getProfileStorageKey(profileId, BASE_STORAGE_KEYS.theme),
    flashcards: getProfileStorageKey(profileId, BASE_STORAGE_KEYS.flashcards),
    viewMode: getProfileStorageKey(profileId, 'view-mode'),
  };
  const previous = {
    workspace: window.localStorage.getItem(keys.workspace),
    productivity: window.localStorage.getItem(keys.productivity),
    theme: window.localStorage.getItem(keys.theme),
    flashcards: window.localStorage.getItem(keys.flashcards),
    viewMode: window.localStorage.getItem(keys.viewMode),
  };

  // Pause any running timer inside restored productivity data (respects auto-resume rule)
  let preparedProductivity = backup.data.productivity;
  if (preparedProductivity) {
    const cloned = JSON.parse(JSON.stringify(preparedProductivity)) as Record<string, unknown>;
    const pState = isPlainObject(cloned.state) ? cloned.state : cloned;
    if (isPlainObject(pState.pomodoro)) {
      const remaining = getRemainingPomodoroSeconds(
        pState.pomodoro as unknown as Parameters<typeof getRemainingPomodoroSeconds>[0]
      );
      pState.pomodoro = {
        ...pState.pomodoro,
        isActive: false,
        duration: remaining,
        endsAt: null,
      };
    }
    pState.pendingSessionReview = null;
    preparedProductivity = cloned;
  }

  try {
    // 1. Replace IndexedDB files first (atomic transaction)
    await replaceAllFileEntries(decodedEntries, profileId);

    // 2. Write profile-scoped localStorage keys (NEVER touches PIN hashes or active profile)
    if (backup.data.workspace) {
      window.localStorage.setItem(keys.workspace, JSON.stringify(backup.data.workspace));
    }
    if (preparedProductivity) {
      window.localStorage.setItem(keys.productivity, JSON.stringify(preparedProductivity));
    }
    if (backup.data.theme) {
      window.localStorage.setItem(keys.theme, JSON.stringify(backup.data.theme));
    }
    if (backup.data.flashcards) {
      window.localStorage.setItem(keys.flashcards, JSON.stringify(backup.data.flashcards));
    }
    setProfileViewMode(profileId, backup.data.viewMode);
  } catch (err) {
    // Roll back localStorage on failure
    const restoreOrRemove = (k: string, val: string | null) => {
      if (val === null) window.localStorage.removeItem(k);
      else window.localStorage.setItem(k, val);
    };
    restoreOrRemove(keys.workspace, previous.workspace);
    restoreOrRemove(keys.productivity, previous.productivity);
    restoreOrRemove(keys.theme, previous.theme);
    restoreOrRemove(keys.flashcards, previous.flashcards);
    restoreOrRemove(keys.viewMode, previous.viewMode);
    throw err;
  }

  // 3. Rehydrate all Zustand stores & reapply theme cleanly
  useProductivityStore.persist.rehydrate();
  useThemeStore.persist.rehydrate();
  useWorkspaceStore.persist.rehydrate();
  useFlashcardsStore.persist.rehydrate();

  const themeState = useThemeStore.getState();
  const activeTheme =
    themeState.themes.find((t) => t.id === themeState.activeThemeId) || SYSTEM_THEMES[0];
  applyThemeToDOM(activeTheme, themeState.customCSS);

  // Force any mounted media/file viewers to reload from IndexedDB
  window.dispatchEvent(new Event('genztv:backup-restored'));

  return { viewMode: backup.data.viewMode };
};
