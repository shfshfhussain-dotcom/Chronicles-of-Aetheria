import { sanitizeAccountVault } from './cloudSyncLogic';
import { AccountVaultData, SaveSlotData } from './types';

const DB_NAME = 'aetheria_chronicles_db';
const STORE_NAME = 'saves';
const LS_PREFIX = 'aetheria_save_';
const LS_VAULT_PREFIX = 'aetheria_account_vault_';

function openDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'slotId' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function saveGameSlotSync(data: SaveSlotData): SaveSlotData {
  const payload: SaveSlotData = { ...data, savedAt: new Date().toISOString() };
  try {
    localStorage.setItem(LS_PREFIX + payload.slotId, JSON.stringify(payload));
  } catch {
    // Ignore storage quota errors
  }
  return payload;
}

export function loadLatestSaveSync(): SaveSlotData | null {
  const slotIds = ['autosave', 'slot_1', 'slot_2', 'slot_3'];
  const results: SaveSlotData[] = [];
  for (const id of slotIds) {
    try {
      const raw = localStorage.getItem(LS_PREFIX + id);
      if (raw) results.push(JSON.parse(raw) as SaveSlotData);
    } catch {
      // Ignore corrupt save entry
    }
  }
  results.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  return results[0] || null;
}

export async function saveGameSlot(data: SaveSlotData): Promise<boolean> {
  const payload = saveGameSlotSync(data);

  const db = await openDb();
  if (!db) return true;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(payload);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function loadGameSlot(slotId: string): Promise<SaveSlotData | null> {
  const db = await openDb();
  if (db) {
    const idbRes = await new Promise<SaveSlotData | null>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(slotId);
        req.onsuccess = () => resolve((req.result as SaveSlotData) || null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    if (idbRes) return idbRes;
  }

  try {
    const raw = localStorage.getItem(LS_PREFIX + slotId);
    return raw ? (JSON.parse(raw) as SaveSlotData) : null;
  } catch {
    return null;
  }
}

export async function listSaveSlots(): Promise<SaveSlotData[]> {
  const slotIds = ['autosave', 'slot_1', 'slot_2', 'slot_3'];
  const results: SaveSlotData[] = [];
  for (const id of slotIds) {
    const s = await loadGameSlot(id);
    if (s) results.push(s);
  }
  return results.sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

export async function deleteSaveSlot(slotId: string): Promise<void> {
  try {
    localStorage.removeItem(LS_PREFIX + slotId);
  } catch {
    // ignore
  }
  const db = await openDb();
  if (!db) return;
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(slotId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}

export function saveLocalAccountVault(vault: AccountVaultData, scopeKey = 'local'): AccountVaultData {
  const clean = sanitizeAccountVault(vault, scopeKey);
  try {
    localStorage.setItem(LS_VAULT_PREFIX + scopeKey, JSON.stringify(clean));
    localStorage.setItem(LS_VAULT_PREFIX + 'latest', JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
  return clean;
}

export function loadLocalAccountVault(scopeKey = 'local'): AccountVaultData | null {
  try {
    const raw =
      localStorage.getItem(LS_VAULT_PREFIX + scopeKey) ||
      localStorage.getItem(LS_VAULT_PREFIX + 'latest');
    if (!raw) return null;
    return sanitizeAccountVault(JSON.parse(raw) as Partial<AccountVaultData>, scopeKey);
  } catch {
    return null;
  }
}
