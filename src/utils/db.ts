import { getActiveProfileId } from './profileStorage';

const LEGACY_DB_NAME = 'aetherdeck-db';
const STORE_NAME = 'files-store';
const DB_VERSION = 1;

export const getProfileDBName = (profileId?: string | null): string => {
  const id = profileId ?? getActiveProfileId();
  return id ? `aetherdeck-db-${id}` : LEGACY_DB_NAME;
};

const openDBByName = (dbName: string): Promise<IDBDatabase> => {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(dbName, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
};

export const initDB = (profileId?: string | null): Promise<IDBDatabase> => {
  return openDBByName(getProfileDBName(profileId));
};

export const saveFileBlob = async (key: string, blob: Blob, profileId?: string | null): Promise<void> => {
  const resolvedId = profileId ?? getActiveProfileId();
  if (!resolvedId) return;
  const db = await initDB(resolvedId);
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite');
    const store = transaction.objectStore(STORE_NAME);
    const request = store.put(blob, key);
    request.onsuccess = () => {
      db.close();
      resolve();
    };
    request.onerror = () => {
      db.close();
      reject(request.error);
    };
  });
};

export const getFileBlob = async (key: string, profileId?: string | null): Promise<Blob | null> => {
  const resolvedId = profileId ?? getActiveProfileId();
  if (!resolvedId) return null;
  try {
    const db = await initDB(resolvedId);
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readonly');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.get(key);
      request.onsuccess = () => {
        db.close();
        resolve(request.result || null);
      };
      request.onerror = () => {
        db.close();
        reject(request.error);
      };
    });
  } catch (err) {
    console.error("IndexedDB error:", err);
    return null;
  }
};

export const deleteFileBlob = async (key: string, profileId?: string | null): Promise<void> => {
  const resolvedId = profileId ?? getActiveProfileId();
  if (!resolvedId) return;
  try {
    const db = await initDB(resolvedId);
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE_NAME, 'readwrite');
      const store = transaction.objectStore(STORE_NAME);
      const request = store.delete(key);
      request.onsuccess = () => {
        db.close();
        resolve();
      };
      request.onerror = () => {
        db.close();
        reject(request.error);
      };
    });
  } catch (err) {
    console.error("IndexedDB error:", err);
  }
};

const readAllEntries = (db: IDBDatabase): Promise<Array<[IDBValidKey, unknown]>> => {
  return new Promise((resolve, reject) => {
    if (!db.objectStoreNames.contains(STORE_NAME)) {
      resolve([]);
      return;
    }
    const tx = db.transaction(STORE_NAME, 'readonly');
    const store = tx.objectStore(STORE_NAME);
    const keysReq = store.getAllKeys();
    const valsReq = store.getAll();
    tx.oncomplete = () => {
      const keys = keysReq.result || [];
      const vals = valsReq.result || [];
      const entries: Array<[IDBValidKey, unknown]> = [];
      for (let i = 0; i < keys.length; i++) {
        entries.push([keys[i], vals[i]]);
      }
      resolve(entries);
    };
    tx.onerror = () => reject(tx.error);
  });
};

export interface StoredFileEntry {
  key: string;
  blob: Blob;
}

export const getAllFileEntries = async (profileId?: string | null): Promise<StoredFileEntry[]> => {
  const resolvedId = profileId ?? getActiveProfileId();
  if (!resolvedId || typeof indexedDB === 'undefined') return [];
  const db = await initDB(resolvedId);
  try {
    const rawEntries = await readAllEntries(db);
    const result: StoredFileEntry[] = [];
    for (const [key, value] of rawEntries) {
      if (typeof key === 'string' && value instanceof Blob) {
        result.push({ key, blob: value });
      }
    }
    return result;
  } finally {
    db.close();
  }
};

export const replaceAllFileEntries = async (
  entries: StoredFileEntry[],
  profileId?: string | null
): Promise<void> => {
  const resolvedId = profileId ?? getActiveProfileId();
  if (!resolvedId || typeof indexedDB === 'undefined') {
    throw new Error('No active profile to restore files into.');
  }
  const db = await initDB(resolvedId);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, 'readwrite');
    const store = tx.objectStore(STORE_NAME);
    store.clear();
    for (const entry of entries) {
      store.put(entry.blob, entry.key);
    }
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Failed to write restored files to IndexedDB.'));
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error('IndexedDB restore transaction was aborted.'));
    };
  });
};

/**
 * Moves any blobs stored in the legacy shared IndexedDB (`aetherdeck-db`)
 * into the first profile's isolated database, then deletes the legacy DB.
 */
export const migrateLegacyDBToProfile = async (profileId: string): Promise<number> => {
  if (typeof indexedDB === 'undefined') return 0;

  try {
    // Check if legacy DB actually exists when supported, avoiding creating an empty DB
    if (typeof indexedDB.databases === 'function') {
      const dbs = await indexedDB.databases();
      if (!dbs.some((info) => info.name === LEGACY_DB_NAME)) {
        return 0;
      }
    }

    const legacyDb = await openDBByName(LEGACY_DB_NAME);
    const entries = await readAllEntries(legacyDb);
    legacyDb.close();

    if (entries.length === 0) {
      indexedDB.deleteDatabase(LEGACY_DB_NAME);
      return 0;
    }

    const targetDb = await openDBByName(getProfileDBName(profileId));
    await new Promise<void>((resolve, reject) => {
      const tx = targetDb.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      for (const [key, value] of entries) {
        store.put(value, key);
      }
      tx.oncomplete = () => {
        targetDb.close();
        resolve();
      };
      tx.onerror = () => {
        targetDb.close();
        reject(tx.error);
      };
    });

    await new Promise<void>((resolve) => {
      const delReq = indexedDB.deleteDatabase(LEGACY_DB_NAME);
      delReq.onsuccess = () => resolve();
      delReq.onerror = () => resolve();
      delReq.onblocked = () => resolve();
    });

    return entries.length;
  } catch (err) {
    console.error('Failed to migrate legacy IndexedDB files:', err);
    return 0;
  }
};
