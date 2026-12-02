import { idbReq, idbTxDone, openDb } from './idb';
import { corregirPedidoAdmin } from '@/shared/api/adminOpsApi';

const DB = 'wk-admin-offline';
const STORE = 'corrections';

export type QueuedCorrection = {
  id: string;
  id_pedido: number;
  body: {
    lineas: { id_detalle: number; cantidad_corregida: number }[];
    nota?: string;
  };
  createdAt: number;
  lastError?: string;
};

type Listener = () => void;
const listeners = new Set<Listener>();

function emit() {
  listeners.forEach((fn) => fn());
}

export function subscribeCorrectionQueue(fn: Listener): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function db() {
  return openDb(DB, 1, (database) => {
    if (!database.objectStoreNames.contains(STORE)) {
      database.createObjectStore(STORE, { keyPath: 'id' });
    }
  });
}

export async function enqueueCorrection(
  id_pedido: number,
  body: QueuedCorrection['body'],
): Promise<QueuedCorrection> {
  const item: QueuedCorrection = {
    id: `${id_pedido}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    id_pedido,
    body,
    createdAt: Date.now(),
  };
  const database = await db();
  const tx = database.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).put(item);
  await idbTxDone(tx);
  database.close();
  emit();
  return item;
}

export async function listQueuedCorrections(): Promise<QueuedCorrection[]> {
  try {
    const database = await db();
    const tx = database.transaction(STORE, 'readonly');
    const rows = await idbReq<QueuedCorrection[]>(tx.objectStore(STORE).getAll());
    database.close();
    return (rows ?? []).sort((a, b) => a.createdAt - b.createdAt);
  } catch {
    return [];
  }
}

export async function queuedCorrectionCount(): Promise<number> {
  const rows = await listQueuedCorrections();
  return rows.length;
}

async function removeQueued(id: string): Promise<void> {
  const database = await db();
  const tx = database.transaction(STORE, 'readwrite');
  tx.objectStore(STORE).delete(id);
  await idbTxDone(tx);
  database.close();
  emit();
}

async function markError(id: string, lastError: string): Promise<void> {
  const database = await db();
  const tx = database.transaction(STORE, 'readwrite');
  const store = tx.objectStore(STORE);
  const row = await idbReq<QueuedCorrection | undefined>(store.get(id));
  if (row) {
    store.put({ ...row, lastError });
  }
  await idbTxDone(tx);
  database.close();
  emit();
}

let flushing = false;

/** Envía correcciones pendientes cuando hay red. */
export async function flushCorrectionQueue(): Promise<{ ok: number; fail: number }> {
  if (flushing || !navigator.onLine) return { ok: 0, fail: 0 };
  flushing = true;
  let ok = 0;
  let fail = 0;
  try {
    const pending = await listQueuedCorrections();
    for (const item of pending) {
      try {
        await corregirPedidoAdmin(item.id_pedido, item.body);
        await removeQueued(item.id);
        ok += 1;
      } catch (e) {
        fail += 1;
        await markError(
          item.id,
          e instanceof Error ? e.message : 'No se pudo sincronizar',
        );
      }
    }
  } finally {
    flushing = false;
  }
  return { ok, fail };
}

/**
 * Intenta guardar en red; si no hay conexión o falla de red, encola en IndexedDB.
 * Devuelve `{ queued: true }` si quedó pendiente de sync.
 */
export async function corregirPedidoWithOfflineQueue(
  id_pedido: number,
  body: QueuedCorrection['body'],
): Promise<{ queued: boolean }> {
  if (!navigator.onLine) {
    await enqueueCorrection(id_pedido, body);
    return { queued: true };
  }
  try {
    await corregirPedidoAdmin(id_pedido, body);
    return { queued: false };
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    const looksNetwork =
      e instanceof TypeError ||
      /Failed to fetch|NetworkError|Load failed|timeout|no respondió/i.test(msg);
    if (looksNetwork) {
      await enqueueCorrection(id_pedido, body);
      return { queued: true };
    }
    throw e;
  }
}
