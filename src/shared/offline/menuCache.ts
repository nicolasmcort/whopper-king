import { idbReq, idbTxDone, openDb } from './idb';
import type { MenuItem } from '@/shared/api/clientApi';

const DB = 'wk-client-cache';
const STORE = 'menu';
const KEY = 'latest';

async function db() {
  return openDb(DB, 1, (database) => {
    if (!database.objectStoreNames.contains(STORE)) {
      database.createObjectStore(STORE);
    }
  });
}

export async function saveMenuOffline(items: MenuItem[]): Promise<void> {
  try {
    const database = await db();
    const tx = database.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(
      { items, savedAt: Date.now() },
      KEY,
    );
    await idbTxDone(tx);
    database.close();
  } catch {
    /* IDB no disponible: sin persistencia offline */
  }
}

export async function loadMenuOffline(): Promise<MenuItem[] | null> {
  try {
    const database = await db();
    const tx = database.transaction(STORE, 'readonly');
    const row = await idbReq<{ items: MenuItem[]; savedAt: number } | undefined>(
      tx.objectStore(STORE).get(KEY),
    );
    database.close();
    return row?.items?.length ? row.items : null;
  } catch {
    return null;
  }
}
