import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import { dbStore } from '../storage/indexedDb';
import {
  Board,
  BoardConnector,
  CanvasNode,
  FreehandStroke,
  NodeLink,
  generateJoinCode,
  uid,
} from '../types';

export interface AtlasArchiveManifest {
  formatVersion: number;
  exportedAt: number;
  rootBoard: Board;
  childBoards: Board[];
  nodes: CanvasNode[];
  connectors: BoardConnector[];
  strokes: FreehandStroke[];
  links: NodeLink[];
  mediaMeta: Array<{ id: string; mimeType: string; name: string }>;
}

function collectChildBoards(rootId: string, all: Board[]): Board[] {
  const out: Board[] = [];
  const visited = new Set<string>([rootId]);
  const queue = [rootId];
  while (queue.length > 0) {
    const pid = queue.shift()!;
    for (const b of all) {
      if (b.parentBoardId === pid && !visited.has(b.id)) {
        visited.add(b.id);
        out.push(b);
        queue.push(b.id);
      }
    }
  }
  return out;
}

export async function exportBoardAsAtlasZip(board: Board): Promise<Blob> {
  const [allBoards, allNodes, allConns, allStrokes, allLinks] = await Promise.all([
    dbStore.getAllBoards(),
    dbStore.getAllNodes(),
    dbStore.getAllConnectors(),
    dbStore.getAllStrokes(),
    dbStore.getAllLinks(),
  ]);
  const childBoards = collectChildBoards(board.id, allBoards);
  const includedIds = new Set([board.id, ...childBoards.map((b) => b.id)]);

  const nodes = allNodes.filter((n) => includedIds.has(n.boardId));
  const connectors = allConns.filter((c) => includedIds.has(c.boardId));
  const strokes = allStrokes.filter((s) => includedIds.has(s.boardId));
  const links = allLinks.filter((l) => includedIds.has(l.sourceBoardId) || includedIds.has(l.targetBoardId));

  const zip = new JSZip();
  const mediaMeta: Array<{ id: string; mimeType: string; name: string }> = [];
  const seenMedia = new Set<string>();

  for (const n of nodes) {
    if (n.mediaId && !seenMedia.has(n.mediaId)) {
      seenMedia.add(n.mediaId);
      const rec = await dbStore.getMedia(n.mediaId);
      if (rec) {
        mediaMeta.push({ id: rec.id, mimeType: rec.mimeType, name: rec.name });
        zip.file(`media/${rec.id}`, rec.blob);
      }
    }
  }

  const manifest: AtlasArchiveManifest = {
    formatVersion: 1,
    exportedAt: Date.now(),
    rootBoard: board,
    childBoards,
    nodes,
    connectors,
    strokes,
    links,
    mediaMeta,
  };
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));
  return zip.generateAsync({ type: 'blob' });
}

export async function importBoardFromAtlasZip(file: File, ownerId?: string): Promise<Board | null> {
  const zip = await JSZip.loadAsync(file);
  const manifestFile = zip.file('manifest.json');
  if (!manifestFile) return null;
  const manifest = JSON.parse(await manifestFile.async('string')) as AtlasArchiveManifest;
  if (!manifest || !manifest.rootBoard?.id || !Array.isArray(manifest.nodes)) {
    throw new Error('Invalid .atlas archive manifest.');
  }

  const boardIdMap = new Map<string, string>();
  const allImportedBoards = [manifest.rootBoard, ...(manifest.childBoards ?? [])];
  for (const b of allImportedBoards) boardIdMap.set(b.id, uid());

  const nodeIdMap = new Map<string, string>();
  for (const n of manifest.nodes) nodeIdMap.set(n.id, uid());

  const mediaIdMap = new Map<string, string>();
  for (const meta of manifest.mediaMeta ?? []) {
    const entry = zip.file(`media/${meta.id}`);
    if (entry) {
      const ab = await entry.async('arraybuffer');
      const newMediaId = uid();
      mediaIdMap.set(meta.id, newMediaId);
      await dbStore.saveMedia({
        id: newMediaId,
        mimeType: meta.mimeType,
        name: meta.name,
        blob: new Blob([ab], { type: meta.mimeType }),
        createdAt: Date.now(),
      });
    }
  }

  const now = Date.now();
  for (let i = 0; i < allImportedBoards.length; i++) {
    const oldB = allImportedBoards[i];
    await dbStore.saveBoard({
      ...oldB,
      id: boardIdMap.get(oldB.id)!,
      ownerId: ownerId || oldB.ownerId,
      title: i === 0 ? `${oldB.title} (Imported)` : oldB.title,
      parentBoardId: oldB.parentBoardId ? boardIdMap.get(oldB.parentBoardId) ?? null : null,
      parentNodeId: oldB.parentNodeId ? nodeIdMap.get(oldB.parentNodeId) ?? null : null,
      driveFileId: undefined,
      driveFolderId: undefined,
      joinCode: generateJoinCode(),
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const oldN of manifest.nodes) {
    await dbStore.saveNode({
      ...oldN,
      id: nodeIdMap.get(oldN.id)!,
      boardId: boardIdMap.get(oldN.boardId) ?? boardIdMap.get(manifest.rootBoard.id)!,
      subBoardId: oldN.subBoardId ? boardIdMap.get(oldN.subBoardId) ?? null : null,
      mediaId: oldN.mediaId ? mediaIdMap.get(oldN.mediaId) ?? null : null,
      createdAt: now,
      updatedAt: now,
    });
  }

  for (const oldC of manifest.connectors ?? []) {
    const f = nodeIdMap.get(oldC.fromNodeId);
    const t = nodeIdMap.get(oldC.toNodeId);
    if (!f || !t) continue;
    await dbStore.saveConnector({
      ...oldC,
      id: uid(),
      boardId: boardIdMap.get(oldC.boardId) ?? boardIdMap.get(manifest.rootBoard.id)!,
      fromNodeId: f,
      toNodeId: t,
    });
  }

  for (const oldS of manifest.strokes ?? []) {
    await dbStore.saveStroke({
      ...oldS,
      id: uid(),
      boardId: boardIdMap.get(oldS.boardId) ?? boardIdMap.get(manifest.rootBoard.id)!,
      createdAt: now,
    });
  }

  for (const oldL of manifest.links ?? []) {
    const sn = nodeIdMap.get(oldL.sourceNodeId);
    const tn = nodeIdMap.get(oldL.targetNodeId);
    const sb = boardIdMap.get(oldL.sourceBoardId);
    const tb = boardIdMap.get(oldL.targetBoardId);
    if (sn && tn && sb && tb) {
      await dbStore.saveLink({
        ...oldL,
        id: uid(),
        sourceNodeId: sn,
        targetNodeId: tn,
        sourceBoardId: sb,
        targetBoardId: tb,
        createdAt: now,
      });
    }
  }

  const rootId = boardIdMap.get(manifest.rootBoard.id)!;
  const boards = await dbStore.getAllBoards();
  return boards.find((b) => b.id === rootId) ?? null;
}

export function exportBoardAsMarkdown(
  board: Board,
  nodes: CanvasNode[],
  connectors: BoardConnector[]
): string {
  const lines: string[] = [`# ${board.title}`, ''];
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const sorted = [...nodes].sort(
    (a, b) => (a.slideOrder ?? 9999) - (b.slideOrder ?? 9999) || a.y - b.y || a.x - b.x
  );

  for (const n of sorted) {
    lines.push(`## ${n.title || n.type}`);
    lines.push(`*Type: ${n.type} | Status: ${n.kanbanStatus}*`);
    if (n.tags.length > 0) lines.push(`Tags: ${n.tags.map((t) => `\`#${t}\``).join(', ')}`);
    lines.push('');
    if (n.type === 'CODE') {
      const matches = n.content.match(/`+/g) || [];
      const maxLen = matches.reduce((m, s) => Math.max(m, s.length), 2);
      const fence = '`'.repeat(Math.max(3, maxLen + 1));
      lines.push(`${fence}${n.codeLanguage}`);
      lines.push(n.content);
      lines.push(fence);
    } else if (n.content.trim() && !(n.type === 'IMAGE' && n.content.startsWith('data:image/'))) {
      lines.push(n.content);
    }
    if (n.checklist.length > 0) {
      lines.push('');
      for (const item of n.checklist) {
        lines.push(`- [${item.checked ? 'x' : ' '}] ${item.text}`);
      }
    }
    lines.push('');
  }

  if (connectors.length > 0) {
    lines.push('## Connections');
    for (const c of connectors) {
      const f = byId.get(c.fromNodeId)?.title || c.fromNodeId;
      const t = byId.get(c.toNodeId)?.title || c.toNodeId;
      lines.push(`- **${f}** -> **${t}**${c.label ? ` — "${c.label}"` : ''}`);
    }
  }
  return lines.join('\n');
}

export async function exportBoardAsPng(
  board: Board,
  nodes: CanvasNode[],
  connectors: BoardConnector[],
  strokes: FreehandStroke[],
  darkTheme: boolean
): Promise<Blob> {
  const strokeXs = strokes.flatMap((s) => s.points.map((p) => p.x));
  const strokeYs = strokes.flatMap((s) => s.points.map((p) => p.y));
  const allXs = [...nodes.map((n) => n.x), ...nodes.map((n) => n.x + n.width), ...strokeXs];
  const allYs = [...nodes.map((n) => n.y), ...nodes.map((n) => n.y + n.height), ...strokeYs];
  const minX = (allXs.length ? Math.min(...allXs) : 0) - 80;
  const minY = (allYs.length ? Math.min(...allYs) : 0) - 80;
  const maxX = (allXs.length ? Math.max(...allXs) : 900) + 80;
  const maxY = (allYs.length ? Math.max(...allYs) : 650) + 80;
  const worldW = Math.max(900, Math.ceil(maxX - minX));
  const worldH = Math.max(650, Math.ceil(maxY - minY));
  const scale = Math.min(1, 3600 / worldW, 2400 / worldH);
  const w = Math.max(1, Math.ceil(worldW * scale));
  const h = Math.max(1, Math.ceil(worldH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable for PNG export.');
  ctx.fillStyle = darkTheme ? '#1E1F22' : '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.scale(scale, scale);
  ctx.translate(-minX, -minY);

  const byId = new Map(nodes.map((n) => [n.id, n]));
  ctx.lineWidth = 2.2;
  for (const c of connectors) {
    const a = byId.get(c.fromNodeId);
    const b = byId.get(c.toNodeId);
    if (!a || !b) continue;
    ctx.strokeStyle = c.colorHex || '#334155';
    ctx.beginPath();
    ctx.moveTo(a.x + a.width / 2, a.y + a.height / 2);
    ctx.lineTo(b.x + b.width / 2, b.y + b.height / 2);
    ctx.stroke();
  }

  for (const s of strokes) {
    if (s.points.length < 2) continue;
    ctx.strokeStyle = s.colorHex;
    ctx.globalAlpha = s.isHighlighter ? 0.35 : 0.9;
    ctx.lineWidth = s.strokeWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(s.points[0].x, s.points[0].y);
    for (let i = 1; i < s.points.length; i++) ctx.lineTo(s.points[i].x, s.points[i].y);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  for (const n of nodes) {
    if (n.type === 'DIVIDER') {
      ctx.fillStyle = n.borderColorHex || '#334155';
      if (n.dividerOrientation === 'VERTICAL') ctx.fillRect(n.x + n.width / 2 - 1, n.y, 2, n.height);
      else ctx.fillRect(n.x, n.y + n.height / 2 - 1, n.width, 2);
      continue;
    }
    if (n.type === 'TEXT') {
      ctx.fillStyle = n.textColorHex || (darkTheme ? '#F1F5F9' : '#282C33');
      ctx.font = `${n.fontWeight === 'bold' ? 'bold ' : ''}${n.fontSize ?? 14}px sans-serif`;
      ctx.fillText(n.title || '', n.x + 8, n.y + 24);
      continue;
    }
    const isSticky = n.type === 'NOTE' && !!n.stickyFillHex;
    ctx.fillStyle = isSticky ? n.stickyFillHex! : n.type === 'SHAPE' ? (n.fillHex || '#FFFFFF') : (darkTheme ? '#2B2D31' : '#FFFFFF');
    ctx.strokeStyle = n.type === 'SHAPE' ? (n.borderColorHex || '#334155') : '#CBD5E1';
    ctx.lineWidth = 1.75;
    roundRect(ctx, n.x, n.y, n.width, n.height, n.type === 'SHAPE' && n.shapeKind === 'CIRCLE' ? Math.min(n.width, n.height) / 2 : 10);
    ctx.fill();
    ctx.stroke();
    if (n.type !== 'SHAPE' && !isSticky && n.type !== 'FRAME') {
      ctx.fillStyle = n.colorHex;
      roundRect(ctx, n.x, n.y, n.width, 28, 10);
      ctx.fill();
    }
    ctx.fillStyle = darkTheme && !isSticky && n.type !== 'SHAPE' ? '#F1F5F9' : '#0F172A';
    ctx.font = 'bold 13px sans-serif';
    const displayTitle = n.title && n.title !== 'Double-click to edit sticky note' ? n.title : '';
    ctx.fillText(displayTitle.slice(0, 34), n.x + 12, n.y + (n.type === 'SHAPE' ? n.height / 2 + 4 : 20));
    const displayBody = n.content && !n.content.startsWith('data:image/') && n.content !== 'Double-click to edit sticky note'
      ? n.content.replace(/\n/g, ' ')
      : '';
    if (displayBody && n.type !== 'SHAPE') {
      ctx.font = '12px sans-serif';
      ctx.fillText(displayBody.slice(0, 44), n.x + 12, n.y + 50);
    }
  }

  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('PNG export failed: browser returned empty blob.'));
    }, 'image/png'),
  );
}

export function exportBoardAsPdf(board: Board, nodes: CanvasNode[]): Blob {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
  doc.setFillColor(30, 31, 34);
  doc.rect(0, 0, 842, 595, 'F');
  doc.setTextColor(241, 245, 249);
  doc.setFontSize(18);
  doc.text(board.title, 40, 44);

  let y = 80;
  doc.setFontSize(11);
  for (const n of nodes) {
    if (y > 540) {
      doc.addPage();
      doc.setFillColor(30, 31, 34);
      doc.rect(0, 0, 842, 595, 'F');
      y = 50;
    }
    doc.setTextColor(56, 189, 248);
    doc.text(`[${n.type}] ${n.title}`, 40, y);
    y += 16;
    doc.setTextColor(203, 213, 225);
    const cleanBody = n.content && !n.content.startsWith('data:image/') ? n.content : '-';
    const wrapped = doc.splitTextToSize(cleanBody, 740) as string[];
    for (const line of wrapped) {
      if (y > 560) {
        doc.addPage();
        doc.setFillColor(30, 31, 34);
        doc.rect(0, 0, 842, 595, 'F');
        y = 50;
      }
      doc.text(line, 52, y);
      y += 14;
    }
    y += 10;
  }
  return doc.output('blob');
}

export function triggerDownload(blobOrText: Blob | string, filename: string, mime = 'text/plain') {
  const blob = typeof blobOrText === 'string' ? new Blob([blobOrText], { type: mime }) : blobOrText;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
