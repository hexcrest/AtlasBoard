import {
  AiSettings,
  Board,
  BoardConnector,
  BoardSnapshot,
  CanvasNode,
  Folder,
  FreehandStroke,
  MediaRecord,
  NodeLink,
  UserAccount,
} from '../types';

const DB_NAME = 'atlasboard_offline_db';
const DB_VERSION = 3;

const STORES = [
  'users',
  'folders',
  'boards',
  'nodes',
  'connectors',
  'strokes',
  'links',
  'snapshots',
  'media',
  'prefs',
] as const;

type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;

function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      const tx = req.transaction;
      for (const s of STORES) {
        let store: IDBObjectStore;
        if (!db.objectStoreNames.contains(s)) {
          store = db.createObjectStore(s, { keyPath: s === 'prefs' ? 'key' : 'id' });
        } else if (tx) {
          store = tx.objectStore(s);
        } else {
          continue;
        }
        if ((s === 'nodes' || s === 'connectors' || s === 'strokes' || s === 'snapshots') && !store.indexNames.contains('by_board')) {
          store.createIndex('by_board', 'boardId', { unique: false });
        }
      }
    };
    req.onblocked = () => {
      dbPromise = null;
      reject(new Error('IndexedDB upgrade blocked by another open tab.'));
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      db.onclose = () => {
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

async function getAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve(req.result as T[]);
    req.onerror = () => reject(req.error);
  });
}

async function getByKey<T>(store: StoreName, key: string): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function putItem<T>(store: StoreName, item: T): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function deleteItem(store: StoreName, key: string): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function getAllByBoard<T>(store: 'nodes' | 'connectors' | 'strokes' | 'snapshots', boardId: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const objStore = tx.objectStore(store);
    if (objStore.indexNames.contains('by_board')) {
      const req = objStore.index('by_board').getAll(IDBKeyRange.only(boardId));
      req.onsuccess = () => resolve(req.result as T[]);
      req.onerror = () => reject(req.error);
    } else {
      const req = objStore.getAll();
      req.onsuccess = () => resolve((req.result as Array<T & { boardId?: string }>).filter((x) => x.boardId === boardId));
      req.onerror = () => reject(req.error);
    }
  });
}

async function putBatch<T>(store: StoreName, items: T[]): Promise<void> {
  if (items.length === 0) return;
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const objStore = tx.objectStore(store);
    for (const item of items) objStore.put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const dbStore = {
  getAllUsers: () => getAll<UserAccount>('users'),
  getUserById: (id: string) => getByKey<UserAccount>('users', id),
  saveUser: (u: UserAccount) => putItem('users', u),

  getAllFolders: () => getAll<Folder>('folders'),
  saveFolder: (f: Folder) => putItem('folders', f),
  deleteFolder: (id: string) => deleteItem('folders', id),

  getAllBoards: () => getAll<Board>('boards'),
  saveBoard: (b: Board) => putItem('boards', b),
  deleteBoard: async (boardId: string) => {
    const [allBoards, allNodes, allConns, allStrokes, allSnaps, allLinks] = await Promise.all([
      getAll<Board>('boards'),
      getAll<CanvasNode>('nodes'),
      getAll<BoardConnector>('connectors'),
      getAll<FreehandStroke>('strokes'),
      getAll<BoardSnapshot>('snapshots'),
      getAll<NodeLink>('links'),
    ]);
    const deleteIds = new Set<string>([boardId]);
    const queue = [boardId];
    while (queue.length > 0) {
      const pid = queue.shift()!;
      for (const b of allBoards) {
        if (b.parentBoardId === pid && !deleteIds.has(b.id)) {
          deleteIds.add(b.id);
          queue.push(b.id);
        }
      }
    }
    const referencedMediaElsewhere = new Set(
      allNodes.filter((n) => !deleteIds.has(n.boardId) && n.mediaId).map((n) => n.mediaId!),
    );
    const orphanMediaIds = new Set(
      allNodes
        .filter((n) => deleteIds.has(n.boardId) && n.mediaId && !referencedMediaElsewhere.has(n.mediaId))
        .map((n) => n.mediaId!),
    );

    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const stores: StoreName[] = ['boards', 'nodes', 'connectors', 'strokes', 'snapshots', 'links', 'media', 'prefs'];
      const tx = db.transaction(stores, 'readwrite');
      for (const bid of deleteIds) {
        tx.objectStore('boards').delete(bid);
        tx.objectStore('prefs').delete(`comments_${bid}`);
      }
      for (const n of allNodes) if (deleteIds.has(n.boardId)) tx.objectStore('nodes').delete(n.id);
      for (const c of allConns) if (deleteIds.has(c.boardId)) tx.objectStore('connectors').delete(c.id);
      for (const s of allStrokes) if (deleteIds.has(s.boardId)) tx.objectStore('strokes').delete(s.id);
      for (const sn of allSnaps) if (deleteIds.has(sn.boardId)) tx.objectStore('snapshots').delete(sn.id);
      for (const l of allLinks) {
        if (deleteIds.has(l.sourceBoardId) || deleteIds.has(l.targetBoardId)) {
          tx.objectStore('links').delete(l.id);
        }
      }
      for (const mid of orphanMediaIds) tx.objectStore('media').delete(mid);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  getAllNodes: () => getAll<CanvasNode>('nodes'),
  getNodesByBoard: (boardId: string) => getAllByBoard<CanvasNode>('nodes', boardId),
  saveNode: (n: CanvasNode) => putItem('nodes', n),
  saveNodesBatch: (items: CanvasNode[]) => putBatch('nodes', items),
  deleteNode: async (nodeId: string) => {
    const [allNodes, conns, links] = await Promise.all([
      getAll<CanvasNode>('nodes'),
      getAll<BoardConnector>('connectors'),
      getAll<NodeLink>('links'),
    ]);
    const target = allNodes.find((n) => n.id === nodeId);
    const orphanMedia =
      target?.mediaId && !allNodes.some((n) => n.id !== nodeId && n.mediaId === target.mediaId)
        ? target.mediaId
        : null;
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['nodes', 'connectors', 'links', 'media'], 'readwrite');
      tx.objectStore('nodes').delete(nodeId);
      for (const c of conns) {
        if (c.fromNodeId === nodeId || c.toNodeId === nodeId) tx.objectStore('connectors').delete(c.id);
      }
      for (const l of links) {
        if (l.sourceNodeId === nodeId || l.targetNodeId === nodeId) tx.objectStore('links').delete(l.id);
      }
      if (orphanMedia) tx.objectStore('media').delete(orphanMedia);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  getAllConnectors: () => getAll<BoardConnector>('connectors'),
  getConnectorsByBoard: (boardId: string) => getAllByBoard<BoardConnector>('connectors', boardId),
  saveConnector: (c: BoardConnector) => putItem('connectors', c),
  deleteConnector: (id: string) => deleteItem('connectors', id),

  getAllStrokes: () => getAll<FreehandStroke>('strokes'),
  getStrokesByBoard: (boardId: string) => getAllByBoard<FreehandStroke>('strokes', boardId),
  saveStroke: (s: FreehandStroke) => putItem('strokes', s),
  deleteStroke: (id: string) => deleteItem('strokes', id),

  getBoardContent: async (boardId: string) => {
    const [nodes, connectors, strokes] = await Promise.all([
      getAllByBoard<CanvasNode>('nodes', boardId),
      getAllByBoard<BoardConnector>('connectors', boardId),
      getAllByBoard<FreehandStroke>('strokes', boardId),
    ]);
    return { nodes, connectors, strokes };
  },

  getAllLinks: () => getAll<NodeLink>('links'),
  saveLink: (l: NodeLink) => putItem('links', l),
  deleteLink: (id: string) => deleteItem('links', id),

  getAllSnapshots: () => getAll<BoardSnapshot>('snapshots'),
  saveSnapshot: (s: BoardSnapshot) => putItem('snapshots', s),
  deleteSnapshot: (id: string) => deleteItem('snapshots', id),

  saveMedia: (m: MediaRecord) => putItem('media', m),
  getMedia: (id: string) => getByKey<MediaRecord>('media', id),
  getAllMedia: () => getAll<MediaRecord>('media'),

  getPref: async <T>(key: string): Promise<T | undefined> => {
    const rec = await getByKey<{ key: string; value: T }>('prefs', key);
    return rec?.value;
  },
  setPref: <T>(key: string, value: T) => putItem('prefs', { key, value }),

  replaceBoardContent: async (
    boardId: string,
    nodes: CanvasNode[],
    connectors: BoardConnector[],
    strokes: FreehandStroke[]
  ) => {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['nodes', 'connectors', 'strokes'], 'readwrite');
      const deleteBoardRecords = (storeName: 'nodes' | 'connectors' | 'strokes') =>
        new Promise<void>((res, rej) => {
          const store = tx.objectStore(storeName);
          if (store.indexNames.contains('by_board')) {
            const req = store.index('by_board').getAllKeys(IDBKeyRange.only(boardId));
            req.onsuccess = () => {
              for (const k of req.result) store.delete(k);
              res();
            };
            req.onerror = () => rej(req.error);
          } else {
            const req = store.getAll();
            req.onsuccess = () => {
              for (const row of req.result as Array<{ id: string; boardId: string }>) {
                if (row.boardId === boardId) store.delete(row.id);
              }
              res();
            };
            req.onerror = () => rej(req.error);
          }
        });

      Promise.all([
        deleteBoardRecords('nodes'),
        deleteBoardRecords('connectors'),
        deleteBoardRecords('strokes'),
      ])
        .then(() => {
          const nStore = tx.objectStore('nodes');
          const cStore = tx.objectStore('connectors');
          const sStore = tx.objectStore('strokes');
          for (const n of nodes) nStore.put(n);
          for (const c of connectors) cStore.put(c);
          for (const s of strokes) sStore.put(s);
        })
        .catch(reject);

      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },

  clearUserWorkspaceData: async (): Promise<void> => {
    const allPrefs = await getAll<{ key: string; value: unknown }>('prefs');
    const commentKeys = allPrefs.filter((p) => p.key.startsWith('comments_')).map((p) => p.key);
    const db = await openDb();
    const storesToClear: StoreName[] = [
      'folders',
      'boards',
      'nodes',
      'connectors',
      'strokes',
      'links',
      'snapshots',
      'media',
    ];
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction([...storesToClear, 'prefs'], 'readwrite');
      for (const s of storesToClear) {
        tx.objectStore(s).clear();
      }
      const prefStore = tx.objectStore('prefs');
      for (const k of commentKeys) prefStore.delete(k);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  },
};

export const DEFAULT_AI_SETTINGS: AiSettings = {
  mode: 'DISABLED',
  onDeviceModelId: 'SmolLM2-360M-Instruct-q4f16_1-MLC',
  localServerPreset: 'OLLAMA',
  localServerUrl: 'http://localhost:11434/v1',
  localServerModel: '',
  cloudPreset: 'OPENAI',
  cloudBaseUrl: 'https://api.openai.com/v1',
  cloudModel: 'gpt-4o-mini',
};

export function saveApiKeyLocal(preset: string, apiKey: string): void {
  try {
    if (!apiKey) {
      localStorage.removeItem(`atlasboard_api_key_${preset}`);
    } else {
      localStorage.setItem(`atlasboard_api_key_${preset}`, apiKey);
    }
  } catch {
    // ignore storage quota errors
  }
}

export function loadApiKeyLocal(preset: string): string {
  try {
    return localStorage.getItem(`atlasboard_api_key_${preset}`) ?? '';
  } catch {
    return '';
  }
}
