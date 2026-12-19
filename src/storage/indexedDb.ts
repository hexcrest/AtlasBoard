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
const DB_VERSION = 2;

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
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) {
          db.createObjectStore(s, { keyPath: s === 'prefs' ? 'key' : 'id' });
        }
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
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
    await deleteItem('boards', boardId);
    const [nodes, conns, strokes, snaps] = await Promise.all([
      getAll<CanvasNode>('nodes'),
      getAll<BoardConnector>('connectors'),
      getAll<FreehandStroke>('strokes'),
      getAll<BoardSnapshot>('snapshots'),
    ]);
    await Promise.all([
      ...nodes.filter((n) => n.boardId === boardId).map((n) => deleteItem('nodes', n.id)),
      ...conns.filter((c) => c.boardId === boardId).map((c) => deleteItem('connectors', c.id)),
      ...strokes.filter((s) => s.boardId === boardId).map((s) => deleteItem('strokes', s.id)),
      ...snaps.filter((s) => s.boardId === boardId).map((s) => deleteItem('snapshots', s.id)),
    ]);
  },

  getAllNodes: () => getAll<CanvasNode>('nodes'),
  saveNode: (n: CanvasNode) => putItem('nodes', n),
  deleteNode: async (nodeId: string) => {
    await deleteItem('nodes', nodeId);
    const [conns, links] = await Promise.all([
      getAll<BoardConnector>('connectors'),
      getAll<NodeLink>('links'),
    ]);
    await Promise.all([
      ...conns
        .filter((c) => c.fromNodeId === nodeId || c.toNodeId === nodeId)
        .map((c) => deleteItem('connectors', c.id)),
      ...links
        .filter((l) => l.sourceNodeId === nodeId || l.targetNodeId === nodeId)
        .map((l) => deleteItem('links', l.id)),
    ]);
  },

  getAllConnectors: () => getAll<BoardConnector>('connectors'),
  saveConnector: (c: BoardConnector) => putItem('connectors', c),
  deleteConnector: (id: string) => deleteItem('connectors', id),

  getAllStrokes: () => getAll<FreehandStroke>('strokes'),
  saveStroke: (s: FreehandStroke) => putItem('strokes', s),
  deleteStroke: (id: string) => deleteItem('strokes', id),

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
    const [oldNodes, oldConns, oldStrokes] = await Promise.all([
      getAll<CanvasNode>('nodes'),
      getAll<BoardConnector>('connectors'),
      getAll<FreehandStroke>('strokes'),
    ]);
    await Promise.all([
      ...oldNodes.filter((n) => n.boardId === boardId).map((n) => deleteItem('nodes', n.id)),
      ...oldConns.filter((c) => c.boardId === boardId).map((c) => deleteItem('connectors', c.id)),
      ...oldStrokes.filter((s) => s.boardId === boardId).map((s) => deleteItem('strokes', s.id)),
    ]);
    await Promise.all([
      ...nodes.map((n) => putItem('nodes', n)),
      ...connectors.map((c) => putItem('connectors', c)),
      ...strokes.map((s) => putItem('strokes', s)),
    ]);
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
