import { createClient, RealtimeChannel, SupabaseClient } from '@supabase/supabase-js';
import {
  Board,
  BoardConnector,
  CanvasComment,
  CanvasNode,
  CollabTimerState,
  EmojiReactionEvent,
  FreehandStroke,
  RemoteCursor,
} from '../types';

export interface CloudBoardSnapshot {
  board: Board;
  nodes: CanvasNode[];
  connectors: BoardConnector[];
  strokes: FreehandStroke[];
  comments: CanvasComment[];
  updatedAt: number;
}

const SUPABASE_URL_KEY = 'atlasboard_supabase_url';
const SUPABASE_ANON_KEY = 'atlasboard_supabase_anon_key';

let cachedClient: SupabaseClient | null = null;
let cachedConfigSig = '';

export function getSupabaseConfig(): { url: string; anonKey: string } {
  const envUrl = ((import.meta.env.VITE_SUPABASE_URL as string | undefined) || '').trim();
  const envKey = ((import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '').trim();
  if (envUrl && envKey) {
    return { url: envUrl, anonKey: envKey };
  }
  try {
    return {
      url: (localStorage.getItem(SUPABASE_URL_KEY) || '').trim(),
      anonKey: (localStorage.getItem(SUPABASE_ANON_KEY) || '').trim(),
    };
  } catch {
    return { url: '', anonKey: '' };
  }
}

export function setCustomSupabaseConfig(url: string, anonKey: string): void {
  try {
    if (url.trim()) localStorage.setItem(SUPABASE_URL_KEY, url.trim());
    else localStorage.removeItem(SUPABASE_URL_KEY);
    if (anonKey.trim()) localStorage.setItem(SUPABASE_ANON_KEY, anonKey.trim());
    else localStorage.removeItem(SUPABASE_ANON_KEY);
    cachedClient = null;
    cachedConfigSig = '';
  } catch {
    // ignore
  }
}

export function isSupabaseConfigured(): boolean {
  const { url, anonKey } = getSupabaseConfig();
  return url.startsWith('http') && anonKey.length > 20;
}

export function getSupabaseClient(): SupabaseClient | null {
  const { url, anonKey } = getSupabaseConfig();
  if (!url.startsWith('http') || anonKey.length <= 20) return null;
  const sig = `${url}|${anonKey}`;
  if (cachedClient && cachedConfigSig === sig) return cachedClient;
  cachedClient = createClient(url, anonKey, {
    realtime: { params: { eventsPerSecond: 20 } },
  });
  cachedConfigSig = sig;
  return cachedClient;
}

export async function publishBoardToCloud(snapshot: CloudBoardSnapshot): Promise<boolean> {
  const client = getSupabaseClient();
  if (!client) return false;
  try {
    const { error } = await client.from('atlas_boards').upsert(
      {
        id: snapshot.board.id,
        join_code: snapshot.board.joinCode || null,
        owner_id: snapshot.board.ownerId,
        owner_name: snapshot.board.workspace || 'AtlasBoard User',
        title: snapshot.board.title,
        shared: !!snapshot.board.shared,
        snapshot,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'id' },
    );
    return !error;
  } catch {
    return false;
  }
}

export async function fetchSharedBoardFromCloud(idOrJoinCode: string): Promise<CloudBoardSnapshot | null> {
  const client = getSupabaseClient();
  if (!client) return null;
  const clean = idOrJoinCode.trim();
  if (!clean) return null;
  try {
    // Match exact board id or 6-digit join code
    const byId = await client.from('atlas_boards').select('snapshot').eq('id', clean).maybeSingle();
    if (byId.data?.snapshot) return byId.data.snapshot as CloudBoardSnapshot;

    const byCode = await client.from('atlas_boards').select('snapshot').eq('join_code', clean).maybeSingle();
    if (byCode.data?.snapshot) return byCode.data.snapshot as CloudBoardSnapshot;
    return null;
  } catch {
    return null;
  }
}

export interface CollabCallbacks {
  onCursorsChange: (cursors: RemoteCursor[]) => void;
  onReaction: (reaction: EmojiReactionEvent) => void;
  onTimerSync: (timer: CollabTimerState) => void;
  onBoardPatch: (snapshot: CloudBoardSnapshot, senderId: string) => void;
  onCommentAdded: (comment: CanvasComment, senderId: string) => void;
  onPeerCountChange: (count: number) => void;
}

export class CollabRoomSession {
  readonly boardId: string;
  readonly clientId: string;
  readonly userName: string;
  readonly userColor: string;
  private channel: RealtimeChannel | null = null;
  private supabaseClient: ReturnType<typeof getSupabaseClient> = null;
  private broadcastChannel: BroadcastChannel | null = null;
  private remoteCursors = new Map<string, RemoteCursor>();
  private localPeers = new Set<string>();
  private callbacks: CollabCallbacks;
  private pruneTimer: number | null = null;
  private mode: 'supabase' | 'local-tab' = 'local-tab';

  constructor(
    boardId: string,
    clientId: string,
    userName: string,
    userColor: string,
    callbacks: CollabCallbacks,
  ) {
    this.boardId = boardId;
    this.clientId = clientId;
    this.userName = userName;
    this.userColor = userColor;
    this.callbacks = callbacks;
  }

  getConnectionMode(): 'supabase' | 'local-tab' {
    return this.mode;
  }

  connect(): void {
    const supabase = getSupabaseClient();
    if (supabase) {
      this.mode = 'supabase';
      this.supabaseClient = supabase;
      const channel = supabase.channel(`atlasboard:${this.boardId}`, {
        config: { presence: { key: this.clientId } },
      });

      channel
        .on('presence', { event: 'sync' }, () => {
          const state = channel.presenceState();
          const count = Object.keys(state).length;
          this.callbacks.onPeerCountChange(Math.max(1, count));
        })
        .on('broadcast', { event: 'cursor' }, ({ payload }) => {
          const msg = payload as RemoteCursor | null | undefined;
          if (!msg || msg.clientId === this.clientId) return;
          this.remoteCursors.set(msg.clientId, { ...msg, updatedAt: Date.now() });
          this.emitCursors();
        })
        .on('broadcast', { event: 'reaction' }, ({ payload }) => {
          const ev = payload as (EmojiReactionEvent & { senderId?: string }) | null | undefined;
          if (!ev || ev.senderId === this.clientId) return;
          this.callbacks.onReaction(ev);
        })
        .on('broadcast', { event: 'timer' }, ({ payload }) => {
          const msg = payload as (CollabTimerState & { senderId?: string }) | null | undefined;
          if (!msg || msg.senderId === this.clientId) return;
          this.callbacks.onTimerSync(msg);
        })
        .on('broadcast', { event: 'board_patch' }, ({ payload }) => {
          const msg = payload as { snapshot: CloudBoardSnapshot; senderId: string } | null | undefined;
          if (!msg || !msg.snapshot || msg.senderId === this.clientId) return;
          this.callbacks.onBoardPatch(msg.snapshot, msg.senderId);
        })
        .on('broadcast', { event: 'comment' }, ({ payload }) => {
          const msg = payload as { comment: CanvasComment; senderId: string } | null | undefined;
          if (!msg || !msg.comment || msg.senderId === this.clientId) return;
          this.callbacks.onCommentAdded(msg.comment, msg.senderId);
        })
        .subscribe(async (status) => {
          if (status === 'SUBSCRIBED') {
            await channel.track({ name: this.userName, color: this.userColor, joinedAt: Date.now() });
          }
        });

      this.channel = channel;
    }

    // Always also attach local multi-tab BroadcastChannel so multi-tab collaboration works seamlessly
    if (typeof BroadcastChannel !== 'undefined') {
      const bc = new BroadcastChannel(`atlasboard_tab_${this.boardId}`);
      bc.onmessage = (e) => {
        const msg = e.data;
        if (!msg || msg.senderId === this.clientId) return;
        if (msg.senderId) this.localPeers.add(msg.senderId);
        if (msg.type === 'cursor' && msg.payload) {
          this.remoteCursors.set(msg.payload.clientId, { ...msg.payload, updatedAt: Date.now() });
          this.emitCursors();
        } else if (msg.type === 'reaction' && msg.payload) {
          this.callbacks.onReaction(msg.payload);
        } else if (msg.type === 'timer' && msg.payload) {
          this.callbacks.onTimerSync(msg.payload);
        } else if (msg.type === 'board_patch' && msg.payload) {
          this.callbacks.onBoardPatch(msg.payload, msg.senderId);
        } else if (msg.type === 'comment' && msg.payload) {
          this.callbacks.onCommentAdded(msg.payload, msg.senderId);
        } else if (msg.type === 'hello') {
          bc.postMessage({ type: 'hello_ack', senderId: this.clientId });
          if (this.mode === 'local-tab') {
            this.callbacks.onPeerCountChange(Math.max(1, this.localPeers.size + 1));
          }
        } else if (msg.type === 'hello_ack') {
          if (this.mode === 'local-tab') {
            this.callbacks.onPeerCountChange(Math.max(1, this.localPeers.size + 1));
          }
        } else if (msg.type === 'bye' && msg.senderId) {
          this.localPeers.delete(msg.senderId);
          this.remoteCursors.delete(msg.senderId);
          this.emitCursors();
        }
      };
      bc.postMessage({ type: 'hello', senderId: this.clientId });
      this.broadcastChannel = bc;
    }

    this.pruneTimer = window.setInterval(() => {
      const now = Date.now();
      let changed = false;
      for (const [id, cursor] of this.remoteCursors.entries()) {
        if (now - cursor.updatedAt > 9000) {
          this.remoteCursors.delete(id);
          this.localPeers.delete(id);
          changed = true;
        }
      }
      if (changed) this.emitCursors();
    }, 2500);
  }

  private emitCursors(): void {
    this.callbacks.onCursorsChange(Array.from(this.remoteCursors.values()));
    if (this.mode === 'local-tab') {
      const count = Math.max(this.remoteCursors.size, this.localPeers.size) + 1;
      this.callbacks.onPeerCountChange(Math.max(1, count));
    }
  }

  sendCursor(x: number, y: number, laserTrail?: { x: number; y: number; t: number }[]): void {
    const payload: RemoteCursor = {
      clientId: this.clientId,
      name: this.userName,
      color: this.userColor,
      x,
      y,
      laserTrail,
      updatedAt: Date.now(),
    };
    this.channel?.send({ type: 'broadcast', event: 'cursor', payload });
    this.broadcastChannel?.postMessage({ type: 'cursor', senderId: this.clientId, payload });
  }

  sendReaction(reaction: EmojiReactionEvent): void {
    const payload = { ...reaction, senderId: this.clientId };
    this.channel?.send({ type: 'broadcast', event: 'reaction', payload });
    this.broadcastChannel?.postMessage({ type: 'reaction', senderId: this.clientId, payload: reaction });
  }

  sendTimer(timer: CollabTimerState): void {
    const payload = { ...timer, senderId: this.clientId };
    this.channel?.send({ type: 'broadcast', event: 'timer', payload });
    this.broadcastChannel?.postMessage({ type: 'timer', senderId: this.clientId, payload: timer });
  }

  sendBoardPatch(snapshot: CloudBoardSnapshot): void {
    const payload = { snapshot, senderId: this.clientId };
    this.channel?.send({ type: 'broadcast', event: 'board_patch', payload });
    this.broadcastChannel?.postMessage({ type: 'board_patch', senderId: this.clientId, payload: snapshot });
  }

  sendComment(comment: CanvasComment): void {
    const payload = { comment, senderId: this.clientId };
    this.channel?.send({ type: 'broadcast', event: 'comment', payload });
    this.broadcastChannel?.postMessage({ type: 'comment', senderId: this.clientId, payload: comment });
  }

  disconnect(): void {
    if (this.pruneTimer !== null) {
      clearInterval(this.pruneTimer);
      this.pruneTimer = null;
    }
    if (this.channel) {
      const client = this.supabaseClient || getSupabaseClient();
      if (client) client.removeChannel(this.channel);
      this.channel = null;
      this.supabaseClient = null;
    }
    if (this.broadcastChannel) {
      try {
        this.broadcastChannel.postMessage({ type: 'bye', senderId: this.clientId });
      } catch {
        // ignore closed channel
      }
      this.broadcastChannel.close();
      this.broadcastChannel = null;
    }
    this.remoteCursors.clear();
    this.localPeers.clear();
  }
}
