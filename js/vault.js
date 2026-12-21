// Lokalny Sejf Offline dla aplikacji Szopka (LocalStorage + Shadow Copy + IndexedDB + Kod SZ1:)
// Chroni listy, bazę i historię podczas zakupów w miejscach bez zasięgu.

const DB_NAME = 'SzopkaVaultDB';
const DB_VERSION = 1;
const STORE_NAME = 'snapshots';
const SHADOW_KEY = 'szopka_shadow_v1';

class SzopkaVault {
  constructor() {
    this.dbPromise = null;
    this.persisted = null;
  }

  async requestPersistentStorage() {
    try {
      if (navigator.storage && typeof navigator.storage.persist === 'function') {
        this.persisted = await navigator.storage.persist();
        return this.persisted;
      }
    } catch {}
    return false;
  }

  openDb() {
    if (this.dbPromise) return this.dbPromise;
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);

    this.dbPromise = new Promise(resolve => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  async mirrorSave(stateObj) {
    const serialized = JSON.stringify(stateObj);
    try {
      localStorage.setItem(SHADOW_KEY, serialized);
    } catch {}

    const db = await this.openDb();
    if (!db) return;

    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const now = Date.now();
      store.put({ key: 'latest', savedAt: now, data: serialized });
      const daySlot = 'day-' + new Date().toISOString().slice(0, 10);
      store.put({ key: daySlot, savedAt: now, data: serialized });
    } catch {}
  }

  readShadowSync() {
    try {
      const raw = localStorage.getItem(SHADOW_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  async readLatestFromIdb() {
    const db = await this.openDb();
    if (!db) return null;

    return new Promise(resolve => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const store = tx.objectStore(STORE_NAME);
        const req = store.get('latest');
        req.onsuccess = () => {
          if (req.result && req.result.data) {
            try {
              resolve(JSON.parse(req.result.data));
              return;
            } catch {}
          }
          resolve(null);
        };
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  encodeSaveCode(stateObj) {
    const json = JSON.stringify(stateObj);
    const bytes = new TextEncoder().encode(json);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return 'SZ1:' + btoa(bin);
  }

  decodeSaveCode(codeStr) {
    const trimmed = String(codeStr || '').trim();
    if (!trimmed) throw new Error('Wklejony kod jest pusty.');
    if (trimmed.startsWith('{')) return JSON.parse(trimmed);
    if (!trimmed.startsWith('SZ1:')) {
      throw new Error('Nieprawidłowy format kopii (powinien zaczynać się od SZ1: lub {).');
    }
    const b64 = trimmed.slice(4).replace(/\s+/g, '');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(bytes));
  }
}

export const vault = new SzopkaVault();
