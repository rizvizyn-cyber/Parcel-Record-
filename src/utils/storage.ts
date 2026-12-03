const IDB_NAME = 'parcelProDurableStore';
const IDB_STORE = 'kv';
const IDB_VERSION = 1;

function openIDB(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const request = indexedDB.open(IDB_NAME, IDB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function safeWriteLocal(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export async function mirrorToIDB(key: string, value: string): Promise<void> {
  const db = await openIDB();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      store.put(value, key);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    });
  } catch {
    db.close();
  }
}

export async function readFromIDB(key: string): Promise<string | null> {
  const db = await openIDB();
  if (!db) return null;
  try {
    return await new Promise<string | null>((resolve) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const req = store.get(key);
      req.onsuccess = () => {
        db.close();
        resolve(typeof req.result === 'string' ? req.result : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    });
  } catch {
    db.close();
    return null;
  }
}

export function saveDurable(key: string, value: string): boolean {
  const localOk = safeWriteLocal(key, value);
  void mirrorToIDB(key, value);
  return localOk;
}

export async function requestPersistentStorage(): Promise<boolean> {
  try {
    if (navigator.storage && typeof navigator.storage.persist === 'function') {
      const already = await navigator.storage.persisted();
      if (already) return true;
      return await navigator.storage.persist();
    }
  } catch {
    // Ignore unsupported browsers
  }
  return false;
}

export interface LocalStorageStats {
  appBytes: number;
  totalBytes: number;
  keyCount: number;
  quotaBytes: number;
}

export function getLocalStorageStats(prefixes: string[]): LocalStorageStats {
  const quotaBytes = 5 * 1024 * 1024;
  let appBytes = 0;
  let totalBytes = 0;
  let keyCount = 0;

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key) continue;
      const val = localStorage.getItem(key) || '';
      const bytes = (key.length + val.length) * 2;
      totalBytes += bytes;
      if (prefixes.some((p) => key === p || key.startsWith(p))) {
        appBytes += bytes;
        keyCount += 1;
      }
    }
  } catch {
    // Ignore storage access errors
  }

  return { appBytes, totalBytes, keyCount, quotaBytes };
}

