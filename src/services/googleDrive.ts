import { Board, BoardConnector, CanvasComment, CanvasNode, FreehandStroke } from '../types';

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            prompt?: string;
            callback: (resp: {
              access_token?: string;
              expires_in?: number;
              error?: string;
              error_description?: string;
            }) => void;
            error_callback?: (err: { type: string; message?: string }) => void;
          }) => { requestAccessToken: (opts?: { prompt?: string }) => void };
          revoke: (token: string, done: () => void) => void;
        };
      };
    };
  }
}

export interface GoogleUserProfile {
  sub: string;
  email: string;
  name: string;
  picture?: string;
}

export interface DriveBoardFileSummary {
  id: string;
  name: string;
  mimeType?: string;
  modifiedTime: string;
  size?: string;
  parents?: string[];
  webViewLink?: string;
}

export interface DriveFolderItem {
  id: string;
  name: string;
  modifiedTime: string;
  parents?: string[];
}

export interface DriveBoardPayload {
  format: 'atlasboard-drive-v1';
  board: Board;
  nodes: CanvasNode[];
  connectors: BoardConnector[];
  strokes: FreehandStroke[];
  comments?: CanvasComment[];
  syncedAt: number;
}

const CLIENT_ID_STORAGE_KEY = 'atlasboard_google_client_id';
const DRIVE_SESSION_KEY = 'atlasboard_google_drive_session';
const DRIVE_FOLDER_ID_KEY = 'atlasboard_google_drive_folder_id';
const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPES = 'openid email profile https://www.googleapis.com/auth/drive.file';

let gisLoadPromise: Promise<void> | null = null;
const folderLookupInFlight = new Map<string, Promise<string>>();
const boardSaveQueue = new Map<string, Promise<unknown>>();

function driveFolderCacheKey(): string {
  try {
    const raw = sessionStorage.getItem(DRIVE_SESSION_KEY) || localStorage.getItem(DRIVE_SESSION_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as StoredDriveToken;
      if (parsed.email) return `${DRIVE_FOLDER_ID_KEY}_${parsed.email.toLowerCase()}`;
    }
  } catch {
    // ignore
  }
  return DRIVE_FOLDER_ID_KEY;
}

function emitDriveAuthChange(connected: boolean): void {
  try {
    window.dispatchEvent(new CustomEvent('atlasboard-drive-auth', { detail: { connected } }));
  } catch {
    // ignore
  }
}

export function getConfiguredGoogleClientId(): string {
  const fromEnv = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) || '';
  if (fromEnv.trim()) return fromEnv.trim();
  try {
    return (localStorage.getItem(CLIENT_ID_STORAGE_KEY) || '').trim();
  } catch {
    return '';
  }
}

export function setCustomGoogleClientId(clientId: string): void {
  try {
    const clean = clientId.trim();
    if (clean) localStorage.setItem(CLIENT_ID_STORAGE_KEY, clean);
    else localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function hasGoogleClientId(): boolean {
  return getConfiguredGoogleClientId().length > 10;
}

interface StoredDriveToken {
  accessToken: string;
  expiresAt: number;
  email?: string;
}

export function getValidDriveAccessToken(): string | null {
  try {
    const raw = sessionStorage.getItem(DRIVE_SESSION_KEY) || localStorage.getItem(DRIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDriveToken;
    if (!parsed.accessToken || Date.now() > parsed.expiresAt - 60_000) {
      return null;
    }
    return parsed.accessToken;
  } catch {
    return null;
  }
}

function storeDriveToken(accessToken: string, expiresInSec: number, email?: string) {
  const data: StoredDriveToken = {
    accessToken,
    expiresAt: Date.now() + Math.max(300, expiresInSec || 3600) * 1000,
    email,
  };
  try {
    const serialized = JSON.stringify(data);
    sessionStorage.setItem(DRIVE_SESSION_KEY, serialized);
    localStorage.setItem(DRIVE_SESSION_KEY, serialized);
  } catch {
    // ignore
  }
  emitDriveAuthChange(true);
}

export function clearDriveToken(): void {
  const tok = getValidDriveAccessToken();
  const scopedKey = driveFolderCacheKey();
  try {
    sessionStorage.removeItem(DRIVE_SESSION_KEY);
    localStorage.removeItem(DRIVE_SESSION_KEY);
    localStorage.removeItem(DRIVE_FOLDER_ID_KEY);
    localStorage.removeItem(scopedKey);
  } catch {
    // ignore
  }
  emitDriveAuthChange(false);
  if (tok && window.google?.accounts?.oauth2) {
    try {
      window.google.accounts.oauth2.revoke(tok, () => {});
    } catch {
      // ignore
    }
  }
}

export async function loadGoogleIdentityScript(): Promise<void> {
  if (window.google?.accounts?.oauth2) return;
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    let done = false;
    let pollId: number | null = null;
    const finish = (ok: boolean, err?: Error) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (pollId !== null) {
        clearInterval(pollId);
        pollId = null;
      }
      if (ok) resolve();
      else {
        gisLoadPromise = null;
        reject(err || new Error('Could not load Google Sign-In script.'));
      }
    };

    const timer = window.setTimeout(() => {
      if (window.google?.accounts?.oauth2) {
        finish(true);
      } else {
        finish(false, new Error('Timed out loading Google Sign-In (check network or popup/ad blocker).'));
      }
    }, 8000);

    const existing = document.querySelector(`script[src="${GIS_SCRIPT_URL}"]`) as HTMLScriptElement | null;
    if (existing) {
      if (existing.dataset.gisError === '1') {
        finish(false, new Error('Failed to load Google Sign-In script.'));
        return;
      }
      existing.addEventListener('load', () => finish(true), { once: true });
      existing.addEventListener(
        'error',
        () => {
          existing.dataset.gisError = '1';
          finish(false, new Error('Failed to load Google Sign-In script.'));
        },
        { once: true },
      );
      pollId = window.setInterval(() => {
        if (window.google?.accounts?.oauth2) {
          finish(true);
        }
      }, 150);
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => finish(true);
    script.onerror = () => {
      script.dataset.gisError = '1';
      finish(false, new Error('Could not load Google Identity Services (check network/ad-blocker).'));
    };
    document.head.appendChild(script);
  });
  return gisLoadPromise;
}

export async function signInWithGooglePopup(
  promptMode: 'select_account' | 'consent' | '' = 'select_account',
): Promise<{ accessToken: string; profile: GoogleUserProfile }> {
  const clientId = getConfiguredGoogleClientId();
  if (!clientId) {
    throw new Error('GOOGLE_CLIENT_ID_MISSING');
  }
  await loadGoogleIdentityScript();
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google Identity Services unavailable.');
  }

  const tokenResp = await new Promise<{ accessToken: string; expiresIn: number }>((resolve, reject) => {
    let settled = false;
    const timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        reject(new Error('Google Sign-In popup did not complete or was blocked by the browser.'));
      }
    }, 60_000);

    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPES,
      prompt: promptMode,
      callback: (resp) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        if (resp.error || !resp.access_token) {
          reject(new Error(resp.error_description || resp.error || 'Google Sign-In was cancelled.'));
          return;
        }
        resolve({ accessToken: resp.access_token, expiresIn: resp.expires_in || 3600 });
      },
      error_callback: (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timeoutId);
        const msg =
          err.type === 'popup_failed_to_open'
            ? 'Google Sign-In popup was blocked by your browser — please allow popups for this site and retry.'
            : err.type === 'popup_closed'
              ? 'Google Sign-In popup was closed before signing in.'
              : err.message || `Google Sign-In error (${err.type}).`;
        reject(new Error(msg));
      },
    });
    client.requestAccessToken({ prompt: promptMode });
  });

  const userRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
    headers: { Authorization: `Bearer ${tokenResp.accessToken}` },
  });
  if (!userRes.ok) {
    throw new Error(`Failed to load Google profile (${userRes.status}).`);
  }
  const profile = (await userRes.json()) as GoogleUserProfile;
  storeDriveToken(tokenResp.accessToken, tokenResp.expiresIn, profile.email);
  return { accessToken: tokenResp.accessToken, profile };
}

async function driveFetch(path: string, accessToken: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers || {});
  headers.set('Authorization', `Bearer ${accessToken}`);
  const res = await fetch(`https://www.googleapis.com${path}`, { ...init, headers });
  if (res.status === 401) {
    clearDriveToken();
    throw new Error('Google Drive session expired. Click Sign in with Google to reconnect.');
  }
  return res;
}

export async function ensureAtlasBoardFolder(accessToken: string): Promise<string> {
  const cacheKey = driveFolderCacheKey();
  const inFlight = folderLookupInFlight.get(cacheKey);
  if (inFlight) return inFlight;

  const job = (async () => {
    try {
      const cached = localStorage.getItem(cacheKey);
      if (cached) {
        const checkRes = await driveFetch(
          `/drive/v3/files/${encodeURIComponent(cached)}?fields=id,trashed`,
          accessToken,
        );
        if (checkRes.ok) {
          const meta = (await checkRes.json()) as { id: string; trashed?: boolean };
          if (meta.id && !meta.trashed) return meta.id;
        }
      }
    } catch {
      // fallback to search
    }

    const query = encodeURIComponent(
      "name='AtlasBoard' and mimeType='application/vnd.google-apps.folder' and 'root' in parents and trashed=false",
    );
    const listRes = await driveFetch(`/drive/v3/files?q=${query}&fields=files(id,name)&spaces=drive`, accessToken);
    if (!listRes.ok) {
      throw new Error(`Google Drive folder lookup failed (${listRes.status}).`);
    }
    const listJson = (await listRes.json()) as { files?: { id: string; name: string }[] };
    if (listJson.files && listJson.files.length > 0) {
      const folderId = listJson.files[0].id;
      try {
        localStorage.setItem(cacheKey, folderId);
      } catch {
        // ignore
      }
      return folderId;
    }

    const createRes = await driveFetch('/drive/v3/files?fields=id', accessToken, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'AtlasBoard',
        mimeType: 'application/vnd.google-apps.folder',
        parents: ['root'],
      }),
    });
    if (!createRes.ok) {
      throw new Error(`Could not create AtlasBoard folder in Google Drive (${createRes.status}).`);
    }
    const created = (await createRes.json()) as { id: string };
    try {
      localStorage.setItem(cacheKey, created.id);
    } catch {
      // ignore
    }
    return created.id;
  })().finally(() => {
    folderLookupInFlight.delete(cacheKey);
  });

  folderLookupInFlight.set(cacheKey, job);
  return job;
}

export async function listDriveBoards(accessToken: string): Promise<DriveBoardFileSummary[]> {
  await ensureAtlasBoardFolder(accessToken);
  const query = encodeURIComponent("trashed=false and appProperties has { key='atlasBoardId' }");
  const allFiles: DriveBoardFileSummary[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: query,
      orderBy: 'modifiedTime desc',
      fields: 'nextPageToken,files(id,name,mimeType,modifiedTime,size,parents,webViewLink)',
      pageSize: '100',
    });
    if (pageToken) params.set('pageToken', pageToken);
    const res = await driveFetch(`/drive/v3/files?${params.toString()}`, accessToken);
    if (!res.ok) {
      throw new Error(`Failed to list Google Drive boards (${res.status}).`);
    }
    const json = (await res.json()) as { files?: DriveBoardFileSummary[]; nextPageToken?: string };
    for (const f of json.files || []) {
      if (f.name.endsWith('.atlas.json')) allFiles.push(f);
    }
    pageToken = json.nextPageToken;
  } while (pageToken);
  return allFiles;
}

export async function listDriveFolderContents(
  accessToken: string,
  parentFolderId?: string,
): Promise<{ rootFolderId: string; currentFolderId: string; folders: DriveFolderItem[]; files: DriveBoardFileSummary[] }> {
  const rootFolderId = await ensureAtlasBoardFolder(accessToken);
  const currentFolderId = parentFolderId || rootFolderId;
  const query = encodeURIComponent(`'${currentFolderId}' in parents and trashed=false`);
  const res = await driveFetch(
    `/drive/v3/files?q=${query}&orderBy=folder,modifiedTime desc&fields=files(id,name,mimeType,modifiedTime,size,parents,webViewLink)&pageSize=200`,
    accessToken,
  );
  if (!res.ok) {
    throw new Error(`Failed to list Google Drive folder (${res.status}).`);
  }
  const json = (await res.json()) as { files?: DriveBoardFileSummary[] };
  const all = json.files || [];
  return {
    rootFolderId,
    currentFolderId,
    folders: all
      .filter((f) => f.mimeType === 'application/vnd.google-apps.folder')
      .map((f) => ({ id: f.id, name: f.name, modifiedTime: f.modifiedTime, parents: f.parents })),
    files: all.filter((f) => f.mimeType !== 'application/vnd.google-apps.folder'),
  };
}

export async function createDriveFolder(
  accessToken: string,
  name: string,
  parentFolderId?: string,
): Promise<DriveFolderItem> {
  const parent = parentFolderId || (await ensureAtlasBoardFolder(accessToken));
  const res = await driveFetch('/drive/v3/files?fields=id,name,modifiedTime,parents', accessToken, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: name.trim() || 'New Folder',
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parent],
    }),
  });
  if (!res.ok) {
    throw new Error(`Could not create Drive folder (${res.status}).`);
  }
  return (await res.json()) as DriveFolderItem;
}

export async function renameDriveItem(accessToken: string, fileId: string, newName: string): Promise<void> {
  const res = await driveFetch(`/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,name`, accessToken, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: newName.trim() }),
  });
  if (!res.ok) {
    throw new Error(`Could not rename Drive item (${res.status}).`);
  }
}

export async function moveDriveItem(
  accessToken: string,
  fileId: string,
  targetFolderId: string,
  currentParentIds?: string[],
): Promise<void> {
  const removeParents = (currentParentIds || []).filter((p) => p !== targetFolderId).join(',');
  const params = new URLSearchParams({ addParents: targetFolderId, fields: 'id,parents' });
  if (removeParents) params.set('removeParents', removeParents);
  const res = await driveFetch(`/drive/v3/files/${encodeURIComponent(fileId)}?${params.toString()}`, accessToken, {
    method: 'PATCH',
  });
  if (!res.ok) {
    throw new Error(`Could not move Drive item (${res.status}).`);
  }
}

export async function loadBoardFromDrive(accessToken: string, fileId: string): Promise<DriveBoardPayload> {
  const res = await driveFetch(`/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`, accessToken);
  if (!res.ok) {
    throw new Error(`Failed to read board from Google Drive (${res.status}).`);
  }
  const payload = (await res.json()) as DriveBoardPayload;
  if (!payload || typeof payload !== 'object' || !payload.board?.id || !Array.isArray(payload.nodes)) {
    throw new Error('Selected Google Drive file is not a valid AtlasBoard document.');
  }
  payload.board = { ...payload.board, driveFileId: fileId };
  payload.connectors = Array.isArray(payload.connectors) ? payload.connectors : [];
  payload.strokes = Array.isArray(payload.strokes) ? payload.strokes : [];
  return payload;
}

async function performSaveBoardToDrive(
  accessToken: string,
  payload: Omit<DriveBoardPayload, 'format' | 'syncedAt'>,
): Promise<{ fileId: string; syncedAt: number }> {
  const rootFolderId = await ensureAtlasBoardFolder(accessToken);
  const targetFolderId = payload.board.driveFolderId || rootFolderId;
  const syncedAt = Date.now();
  const bodyObj: DriveBoardPayload = {
    format: 'atlasboard-drive-v1',
    ...payload,
    syncedAt,
  };
  const safeTitle = (payload.board.title || 'Untitled').replace(/[\\/:*?"<>|]/g, '_');
  const fileName = `${safeTitle} [${payload.board.id.slice(0, 8)}].atlas.json`;

  const boundary = 'atlasboard_drive_boundary_' + Math.random().toString(36).slice(2);
  const existingFileId = payload.board.driveFileId;

  const metadata: Record<string, unknown> = {
    name: fileName,
    mimeType: 'application/json',
    appProperties: {
      atlasBoardId: payload.board.id,
    },
  };
  if (!existingFileId) {
    metadata.parents = [targetFolderId];
  }

  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(bodyObj)}\r\n` +
    `--${boundary}--`;

  let parentQuery = '';
  if (existingFileId && payload.board.driveFolderId) {
    try {
      const metaRes = await driveFetch(`/drive/v3/files/${encodeURIComponent(existingFileId)}?fields=parents`, accessToken);
      if (metaRes.ok) {
        const meta = (await metaRes.json()) as { parents?: string[] };
        const curParents = meta.parents || [];
        if (!curParents.includes(targetFolderId)) {
          const qp = new URLSearchParams({ addParents: targetFolderId });
          if (curParents.length) qp.set('removeParents', curParents.join(','));
          parentQuery = `&${qp.toString()}`;
        }
      }
    } catch {
      // ignore optional parent move lookup error
    }
  }

  const url = existingFileId
    ? `/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id${parentQuery}`
    : `/upload/drive/v3/files?uploadType=multipart&fields=id`;

  const res = await driveFetch(url, accessToken, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body: multipartBody,
  });

  if (!res.ok) {
    if (existingFileId && res.status === 404) {
      const retryPayload = {
        ...payload,
        board: { ...payload.board, driveFileId: undefined },
      };
      return performSaveBoardToDrive(accessToken, retryPayload);
    }
    throw new Error(`Google Drive save failed (${res.status}).`);
  }

  const result = (await res.json()) as { id: string };
  return { fileId: result.id, syncedAt };
}

export async function saveBoardToDrive(
  accessToken: string,
  payload: Omit<DriveBoardPayload, 'format' | 'syncedAt'>,
): Promise<{ fileId: string; syncedAt: number }> {
  const prev = boardSaveQueue.get(payload.board.id) || Promise.resolve();
  const next = prev.catch(() => {}).then(() => performSaveBoardToDrive(accessToken, payload));
  boardSaveQueue.set(payload.board.id, next);
  try {
    return await next;
  } finally {
    if (boardSaveQueue.get(payload.board.id) === next) {
      boardSaveQueue.delete(payload.board.id);
    }
  }
}

export async function deleteDriveBoardFile(accessToken: string, fileId: string): Promise<void> {
  const res = await driveFetch(`/drive/v3/files/${encodeURIComponent(fileId)}`, accessToken, {
    method: 'DELETE',
  });
  if (!res.ok && res.status !== 404) {
    throw new Error(`Could not delete Drive item (${res.status}).`);
  }
}
