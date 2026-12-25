import { CloudBoardSnapshot } from '../services/realtimeCollab';
import { SharePermission } from '../types';

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function base64UrlToBytes(b64: string): Uint8Array {
  const norm = b64.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (norm.length % 4)) % 4;
  const bin = atob(norm + '='.repeat(padLen));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

export async function encodeSharePayload(snapshot: CloudBoardSnapshot): Promise<string> {
  const compactNodes = snapshot.nodes.map((n) => ({
    ...n,
    content: n.content?.startsWith('data:image/') && n.content.length > 24000 ? '' : n.content,
  }));
  const payload = {
    b: snapshot.board,
    n: compactNodes,
    c: snapshot.connectors,
    s: snapshot.strokes,
    m: snapshot.comments,
    t: snapshot.updatedAt,
  };
  const jsonBytes = new TextEncoder().encode(JSON.stringify(payload));
  if (typeof CompressionStream !== 'undefined') {
    try {
      const cs = new CompressionStream('deflate-raw');
      const bufPromise = new Response(cs.readable).arrayBuffer();
      const writer = cs.writable.getWriter();
      await writer.write(jsonBytes);
      await writer.close();
      const buf = await bufPromise;
      return `z.${bytesToBase64Url(new Uint8Array(buf))}`;
    } catch {
      // fallback to plain base64url
    }
  }
  return `p.${bytesToBase64Url(jsonBytes)}`;
}

export async function decodeSharePayload(token: string): Promise<CloudBoardSnapshot | null> {
  if (!token) return null;
  try {
    let rawJson = '';
    if (token.startsWith('z.') && typeof DecompressionStream !== 'undefined') {
      const compressed = base64UrlToBytes(token.slice(2));
      const copy = new Uint8Array(compressed.byteLength);
      copy.set(compressed);
      const ds = new DecompressionStream('deflate-raw');
      const bufPromise = new Response(ds.readable).arrayBuffer();
      const writer = ds.writable.getWriter();
      await writer.write(copy);
      await writer.close();
      const buf = await bufPromise;
      rawJson = new TextDecoder().decode(buf);
    } else if (token.startsWith('p.')) {
      rawJson = new TextDecoder().decode(base64UrlToBytes(token.slice(2)));
    } else {
      return null;
    }
    const parsed = JSON.parse(rawJson) as {
      b?: CloudBoardSnapshot['board'];
      n?: CloudBoardSnapshot['nodes'];
      c?: CloudBoardSnapshot['connectors'];
      s?: CloudBoardSnapshot['strokes'];
      m?: CloudBoardSnapshot['comments'];
      t?: number;
    };
    if (!parsed?.b || !Array.isArray(parsed.n)) return null;
    return {
      board: parsed.b,
      nodes: parsed.n,
      connectors: Array.isArray(parsed.c) ? parsed.c : [],
      strokes: Array.isArray(parsed.s) ? parsed.s : [],
      comments: Array.isArray(parsed.m) ? parsed.m : [],
      updatedAt: typeof parsed.t === 'number' ? parsed.t : Date.now(),
    };
  } catch {
    return null;
  }
}

export function buildBoardShareUrl(
  boardId: string,
  permission: SharePermission,
  encodedData?: string,
): string {
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const perm = permission === 'VIEW' ? 'view' : 'edit';
  const base = `${origin}/#/document/${boardId}?share=1&perm=${perm}`;
  return encodedData && encodedData.length < 14000 ? `${base}&d=${encodedData}` : base;
}

export async function copyTextReliable(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await Promise.race([
        navigator.clipboard.writeText(text),
        new Promise((_, reject) => window.setTimeout(() => reject(new Error('clipboard timeout')), 350)),
      ]);
      return true;
    }
  } catch {
    // fallback below
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    ta.style.top = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch {
    return false;
  }
}
