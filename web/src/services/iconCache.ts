/**
 * Icon cache: data URIs are already compressed PNG/WebP from native code.
 * IndexedDB keeps them across launcher restarts; a Map covers private mode
 * and the test environment where IndexedDB is missing.
 */
const DB_NAME = 'aurora-icons';
const STORE = 'icons';
const MAX_ENTRIES = 400;

const memory = new Map<string, string>();
let dbPromise: Promise<IDBDatabase | null> | null = null;

function openDb(): Promise<IDBDatabase | null> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (typeof indexedDB === 'undefined') {
      resolve(null);
      return;
    }
    try {
      const request = indexedDB.open(DB_NAME, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE);
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
  return dbPromise;
}

export async function getCachedIcon(packageName: string): Promise<string | null> {
  if (memory.has(packageName)) return memory.get(packageName) ?? null;
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).get(packageName);
      request.onsuccess = () => {
        const value = typeof request.result === 'string' ? request.result : null;
        if (value) memory.set(packageName, value);
        resolve(value);
      };
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function putCachedIcon(packageName: string, dataUrl: string): Promise<void> {
  memory.set(packageName, dataUrl);
  if (memory.size > MAX_ENTRIES) {
    const oldest = memory.keys().next().value;
    if (oldest) memory.delete(oldest);
  }
  const db = await openDb();
  if (!db) return;
  try {
    db.transaction(STORE, 'readwrite').objectStore(STORE).put(dataUrl, packageName);
  } catch {
    // Quota or private mode: memory cache still works.
  }
}

export function clearIconMemoryCache(): void {
  memory.clear();
}
