import type { LocalPhotoBatchItem } from '../types';

const DB_NAME = 'gestao360_event_photos_local_v1';
const DB_VERSION = 1;
const STORE_NAME = 'photo_batches';

export interface StoredLocalPhotoRecord {
  id: string;
  projectId: string;
  fileName: string;
  blob: Blob;
  naturalWidth: number;
  naturalHeight: number;
  offsetX: number;
  offsetY: number;
  zoom: number;
  copies: number;
  storagePath?: string | null;
  uploadedBy?: string | null;
  synced?: boolean;
  createdAt: number;
}

// Fallback em memória caso IndexedDB não esteja disponível (ex.: ambientes de teste ou modo privado restrito)
const memoryFallback = new Map<string, StoredLocalPhotoRecord>();

function hasIndexedDb(): boolean {
  return typeof indexedDB !== 'undefined';
}

function openPhotoDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
        store.createIndex('by_project', 'projectId', { unique: false });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Erro ao abrir IndexedDB local.'));
  });
}

/**
 * Carrega todas as fotos salvas localmente para o evento informado.
 * Cria Object URLs prontas para renderização em Canvas.
 */
export async function loadSavedLocalPhotoBatch(projectId: string): Promise<LocalPhotoBatchItem[]> {
  let records: StoredLocalPhotoRecord[] = [];

  if (!hasIndexedDb()) {
    records = Array.from(memoryFallback.values()).filter((r) => r.projectId === projectId);
  } else {
    try {
      const db = await openPhotoDb();
      records = await new Promise<StoredLocalPhotoRecord[]>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const index = tx.objectStore(STORE_NAME).index('by_project');
        const req = index.getAll(projectId);
        req.onsuccess = () => resolve((req.result || []) as StoredLocalPhotoRecord[]);
        req.onerror = () => reject(req.error);
      });
      db.close();
    } catch (err) {
      console.warn('[Eventos/Fotos] Erro ao ler IndexedDB, usando fallback em memória:', err);
      records = Array.from(memoryFallback.values()).filter((r) => r.projectId === projectId);
    }
  }

  return records
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((r) => ({
      id: r.id,
      fileName: r.fileName,
      objectUrl: URL.createObjectURL(r.blob),
      naturalWidth: r.naturalWidth,
      naturalHeight: r.naturalHeight,
      offsetX: r.offsetX,
      offsetY: r.offsetY,
      zoom: r.zoom,
      copies: r.copies,
      storagePath: r.storagePath ?? null,
      uploadedBy: r.uploadedBy ?? null,
      synced: r.synced ?? false,
    }));
}

/**
 * Busca apenas o Blob salvo em cache local pelo ID da foto (evita re-download).
 */
export async function getLocalPhotoBlobById(id: string): Promise<Blob | null> {
  if (!hasIndexedDb()) {
    return memoryFallback.get(id)?.blob ?? null;
  }

  try {
    const db = await openPhotoDb();
    const rec = await new Promise<StoredLocalPhotoRecord | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(id);
      req.onsuccess = () => resolve(req.result as StoredLocalPhotoRecord | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return rec?.blob ?? null;
  } catch {
    return memoryFallback.get(id)?.blob ?? null;
  }
}

/**
 * Salva uma foto recém-adicionada (Blob + enquadramento) localmente no navegador.
 */
export async function saveLocalPhotoRecord(
  projectId: string,
  item: LocalPhotoBatchItem,
  blob: Blob
): Promise<void> {
  const record: StoredLocalPhotoRecord = {
    id: item.id,
    projectId,
    fileName: item.fileName,
    blob,
    naturalWidth: item.naturalWidth,
    naturalHeight: item.naturalHeight,
    offsetX: item.offsetX,
    offsetY: item.offsetY,
    zoom: item.zoom,
    copies: item.copies,
    storagePath: item.storagePath ?? null,
    uploadedBy: item.uploadedBy ?? null,
    synced: item.synced ?? false,
    createdAt: Date.now(),
  };

  if (!hasIndexedDb()) {
    memoryFallback.set(record.id, record);
    return;
  }

  try {
    const db = await openPhotoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('[Eventos/Fotos] Erro ao salvar foto no IndexedDB:', err);
    memoryFallback.set(record.id, record);
  }
}

/**
 * Atualiza apenas os ajustes (posição, zoom e cópias) de uma foto já salva localmente.
 */
export async function updateLocalPhotoRecordMeta(
  id: string,
  patch: Pick<Partial<LocalPhotoBatchItem>, 'offsetX' | 'offsetY' | 'zoom' | 'copies'>
): Promise<void> {
  if (!hasIndexedDb()) {
    const existing = memoryFallback.get(id);
    if (existing) {
      memoryFallback.set(id, { ...existing, ...patch });
    }
    return;
  }

  try {
    const db = await openPhotoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const getReq = store.get(id);
      getReq.onsuccess = () => {
        const existing = getReq.result as StoredLocalPhotoRecord | undefined;
        if (existing) {
          store.put({
            ...existing,
            ...patch,
          });
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('[Eventos/Fotos] Erro ao atualizar metadados da foto no IndexedDB:', err);
  }
}

/**
 * Remove uma única foto salva localmente.
 */
export async function deleteLocalPhotoRecord(id: string): Promise<void> {
  memoryFallback.delete(id);
  if (!hasIndexedDb()) return;

  try {
    const db = await openPhotoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('[Eventos/Fotos] Erro ao remover foto do IndexedDB:', err);
  }
}

/**
 * Exclui TODAS as fotos salvas localmente de um evento específico.
 */
export async function clearSavedLocalPhotoBatch(projectId: string): Promise<void> {
  for (const [key, rec] of memoryFallback.entries()) {
    if (rec.projectId === projectId) {
      memoryFallback.delete(key);
    }
  }

  if (!hasIndexedDb()) return;

  try {
    const db = await openPhotoDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const index = store.index('by_project');
      const cursorReq = index.openKeyCursor(projectId);
      cursorReq.onsuccess = () => {
        const cursor = cursorReq.result;
        if (cursor) {
          store.delete(cursor.primaryKey);
          cursor.continue();
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch (err) {
    console.warn('[Eventos/Fotos] Erro ao limpar lote do IndexedDB:', err);
  }
}
