import type { PhoneData, PhoneStorage } from "./types.js";
import { emptyPhoneData } from "./types.js";

const DB_NAME = "gym-phone";
const STORE = "phone";
const STATE_KEY = "state";
const DB_VERSION = 1;

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB open failed"));
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE)) {
        db.createObjectStore(STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
  });
}

function idbGet<T>(db: IDBDatabase, key: string): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const store = tx.objectStore(STORE);
    const request = store.get(key);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB get failed"));
    request.onsuccess = () => resolve(request.result as T | undefined);
  });
}

function idbPut(db: IDBDatabase, key: string, value: unknown): Promise<void> {
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    const store = tx.objectStore(STORE);
    const request = store.put(value, key);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB put failed"));
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("IndexedDB transaction failed"));
  });
}

export function createIndexedDbAdapter(): PhoneStorage {
  let dbPromise: Promise<IDBDatabase> | undefined;

  const db = () => {
    dbPromise ??= openDb();
    return dbPromise;
  };

  return {
    async read() {
      const database = await db();
      const stored = await idbGet<PhoneData>(database, STATE_KEY);
      return stored ?? emptyPhoneData();
    },
    async write(data) {
      const database = await db();
      await idbPut(database, STATE_KEY, data);
    },
  };
}