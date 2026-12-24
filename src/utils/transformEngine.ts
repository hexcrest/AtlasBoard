import {
  BoardConnector,
  CanvasNode,
  ConnectorStyle,
  PortSide,
  TransformKind,
  uid,
} from '../types';

export interface TransformResult {
  updatedNodes: CanvasNode[];
  newConnectors: BoardConnector[];
  orderedSlideNodeIds: string[];
}

const BRANCH_COLORS = ['#F59E0B', '#8B5CF6', '#38BDF8', '#FB7185', '#10B981'];

export function portNormal(port: PortSide): { x: number; y: number } {
  switch (port) {
    case 'TOP':
      return { x: 0, y: -1 };
    case 'RIGHT':
      return { x: 1, y: 0 };
    case 'BOTTOM':
      return { x: 0, y: 1 };
    case 'LEFT':
      return { x: -1, y: 0 };
  }
}

export function buildOrthogonalPath(
  sx: number,
  sy: number,
  fromPort: PortSide,
  ex: number,
  ey: number,
  toPort: PortSide,
  zoom = 1,
): { d: string; mx: number; my: number } {
  const n1 = portNormal(fromPort);
  const n2 = portNormal(toPort);
  const dist = Math.hypot(ex - sx, ey - sy);
  const lead = Math.min(28 * Math.max(0.6, zoom), Math.max(12 * zoom, dist * 0.25));
  const p1x = sx + n1.x * lead;
  const p1y = sy + n1.y * lead;
  const p2x = ex + n2.x * lead;
  const p2y = ey + n2.y * lead;

  const sameAxisH = n1.x !== 0 && n2.x !== 0;
  const sameAxisV = n1.y !== 0 && n2.y !== 0;

  if (sameAxisH) {
    const facing = (ex - sx) * n1.x > lead * 1.4 && n1.x === -n2.x;
    if (facing) {
      const midX = (sx + ex) / 2;
      return {
        d: `M ${sx} ${sy} L ${midX} ${sy} L ${midX} ${ey} L ${ex} ${ey}`,
        mx: midX,
        my: (sy + ey) / 2,
      };
    }
    const detourY = (p1y + p2y) / 2;
    return {
      d: `M ${sx} ${sy} L ${p1x} ${sy} L ${p1x} ${detourY} L ${p2x} ${detourY} L ${p2x} ${ey} L ${ex} ${ey}`,
      mx: (p1x + p2x) / 2,
      my: detourY,
    };
  }

  if (sameAxisV) {
    const facing = (ey - sy) * n1.y > lead * 1.4 && n1.y === -n2.y;
    if (facing) {
      const midY = (sy + ey) / 2;
      return {
        d: `M ${sx} ${sy} L ${sx} ${midY} L ${ex} ${midY} L ${ex} ${ey}`,
        mx: (sx + ex) / 2,
        my: midY,
      };
    }
    const detourX = (p1x + p2x) / 2;
    return {
      d: `M ${sx} ${sy} L ${sx} ${p1y} L ${detourX} ${p1y} L ${detourX} ${p2y} L ${ex} ${p2y} L ${ex} ${ey}`,
      mx: detourX,
      my: (p1y + p2y) / 2,
    };
  }

  // Perpendicular ports (one horizontal, one vertical)
  if (n1.x !== 0) {
    const forwardX = (ex - sx) * n1.x >= lead * 0.5;
    const forwardY = (sy - ey) * n2.y >= lead * 0.5;
    if (forwardX && forwardY) {
      return {
        d: `M ${sx} ${sy} L ${ex} ${sy} L ${ex} ${ey}`,
        mx: (sx + ex) / 2,
        my: (sy + ey) / 2,
      };
    }
    return {
      d: `M ${sx} ${sy} L ${p1x} ${sy} L ${p1x} ${p2y} L ${ex} ${p2y} L ${ex} ${ey}`,
      mx: (p1x + ex) / 2,
      my: p2y,
    };
  } else {
    const forwardY = (ey - sy) * n1.y >= lead * 0.5;
    const forwardX = (sx - ex) * n2.x >= lead * 0.5;
    if (forwardY && forwardX) {
      return {
        d: `M ${sx} ${sy} L ${sx} ${ey} L ${ex} ${ey}`,
        mx: (sx + ex) / 2,
        my: (sy + ey) / 2,
      };
    }
    return {
      d: `M ${sx} ${sy} L ${sx} ${p1y} L ${p2x} ${p1y} L ${p2x} ${ey} L ${ex} ${ey}`,
      mx: p2x,
      my: (p1y + ey) / 2,
    };
  }
}

export function portWorldPosition(node: CanvasNode, port: PortSide): { x: number; y: number } {
  let lx = node.x + node.width / 2;
  let ly = node.y + node.height / 2;
  switch (port) {
    case 'TOP':
      lx = node.x + node.width / 2;
      ly = node.y;
      break;
    case 'RIGHT':
      lx = node.type === 'SHAPE' && node.shapeKind === 'TRIANGLE' ? node.x + node.width * 0.75 : node.x + node.width;
      ly = node.y + node.height / 2;
      break;
    case 'BOTTOM':
      lx = node.x + node.width / 2;
      ly = node.type === 'SHAPE' && node.shapeKind === 'CALLOUT' ? node.y + node.height * 0.72 : node.y + node.height;
      break;
    case 'LEFT':
      lx = node.type === 'SHAPE' && node.shapeKind === 'TRIANGLE' ? node.x + node.width * 0.25 : node.x;
      ly = node.y + node.height / 2;
      break;
  }
  if (!node.rotation) return { x: lx, y: ly };
  const cx = node.x + node.width / 2;
  const cy = node.y + node.height / 2;
  const rad = (node.rotation * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = lx - cx;
  const dy = ly - cy;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos,
  };
}

export function computeConnectorPath(
  sx: number,
  sy: number,
  fromPort: PortSide,
  ex: number,
  ey: number,
  toPort: PortSide,
  style: ConnectorStyle,
  zoom = 1,
): { d: string; mx: number; my: number } {
  if (style === 'ORTHOGONAL') {
    return buildOrthogonalPath(sx, sy, fromPort, ex, ey, toPort, zoom);
  }
  if (style === 'STRAIGHT') {
    return {
      d: `M ${sx} ${sy} L ${ex} ${ey}`,
      mx: (sx + ex) / 2,
      my: (sy + ey) / 2,
    };
  }
  if (style === 'CYCLICAL') {
    const dx = ex - sx;
    const dy = ey - sy;
    const len = Math.max(1, Math.hypot(dx, dy));
    const arc = Math.max(40, len * 0.45);
    const cx = (sx + ex) / 2 - (dy / len) * arc;
    const cy = (sy + ey) / 2 + (dx / len) * arc;
    return {
      d: `M ${sx} ${sy} Q ${cx} ${cy}, ${ex} ${ey}`,
      mx: 0.25 * sx + 0.5 * cx + 0.25 * ex,
      my: 0.25 * sy + 0.5 * cy + 0.25 * ey,
    };
  }
  if (style === 'SKETCH') {
    const dx = ex - sx;
    const dy = ey - sy;
    const midX = (sx + ex) / 2;
    const midY = (sy + ey) / 2;
    const wobbleX = dy * 0.08;
    const wobbleY = -dx * 0.08;
    return {
      d: `M ${sx} ${sy} Q ${midX + wobbleX} ${midY + wobbleY}, ${ex} ${ey}`,
      mx: 0.25 * sx + 0.5 * (midX + wobbleX) + 0.25 * ex,
      my: 0.25 * sy + 0.5 * (midY + wobbleY) + 0.25 * ey,
    };
  }
  // BEZIER
  const dist = Math.max(36 * zoom, Math.hypot(ex - sx, ey - sy) * 0.42);
  const n1 = portNormal(fromPort);
  const n2 = portNormal(toPort);
  const c1x = sx + n1.x * dist;
  const c1y = sy + n1.y * dist;
  const c2x = ex + n2.x * dist;
  const c2y = ey + n2.y * dist;
  return {
    d: `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${ex} ${ey}`,
    mx: 0.125 * sx + 0.375 * c1x + 0.375 * c2x + 0.125 * ex,
    my: 0.125 * sy + 0.375 * c1y + 0.375 * c2y + 0.125 * ey,
  };
}

export function bestPorts(from: CanvasNode, to: CanvasNode): [PortSide, PortSide] {
  const dx = to.x + to.width / 2 - (from.x + from.width / 2);
  const dy = to.y + to.height / 2 - (from.y + from.height / 2);
  if (Math.abs(dx) >= Math.abs(dy)) {
    return dx >= 0 ? ['RIGHT', 'LEFT'] : ['LEFT', 'RIGHT'];
  }
  return dy >= 0 ? ['BOTTOM', 'TOP'] : ['TOP', 'BOTTOM'];
}

export function transformSelectionOffline(
  kind: TransformKind,
  boardId: string,
  selected: CanvasNode[],
  existingConnectors: BoardConnector[]
): TransformResult {
  if (selected.length < 2) {
    return { updatedNodes: selected, newConnectors: [], orderedSlideNodeIds: [] };
  }
  if (kind === 'MIND_MAP') return toMindMap(boardId, selected);
  if (kind === 'FLOWCHART') return toFlowchart(boardId, selected, existingConnectors);
  return toPresentation(selected);
}

function toMindMap(boardId: string, selected: CanvasNode[]): TransformResult {
  const centerX = selected.reduce((a, n) => a + n.x + n.width / 2, 0) / selected.length;
  const centerY = selected.reduce((a, n) => a + n.y + n.height / 2, 0) / selected.length;

  const root = [...selected].sort(
    (a, b) => b.title.length + b.content.length / 4 - (a.title.length + a.content.length / 4)
  )[0];
  const branches = selected.filter((n) => n.id !== root.id);
  const now = Date.now();

  const placedRoot: CanvasNode = {
    ...root,
    x: centerX - root.width / 2,
    y: centerY - root.height / 2,
    colorHex: '#F59E0B',
    updatedAt: now,
  };

  const radiusX = Math.max(350, root.width / 2 + 270);
  const radiusY = Math.max(270, root.height / 2 + 210) + branches.length * 16;

  const updatedNodes: CanvasNode[] = [placedRoot];
  const newConnectors: BoardConnector[] = [];

  branches.forEach((node, idx) => {
    const angle = (2 * Math.PI * idx) / branches.length - Math.PI / 2;
    const tx = centerX + Math.cos(angle) * radiusX;
    const ty = centerY + Math.sin(angle) * radiusY;
    const color = BRANCH_COLORS[(idx + 1) % BRANCH_COLORS.length];

    const placed: CanvasNode = {
      ...node,
      x: tx - node.width / 2,
      y: ty - node.height / 2,
      colorHex: color,
      updatedAt: now,
    };
    updatedNodes.push(placed);

    const [fromPort, toPort] = bestPorts(placedRoot, placed);
    newConnectors.push({
      id: uid(),
      boardId,
      fromNodeId: placedRoot.id,
      toNodeId: placed.id,
      fromPort,
      toPort,
      label: '',
      style: 'BEZIER',
      colorHex: color,
      hasArrowHead: true,
    });
  });

  return { updatedNodes, newConnectors, orderedSlideNodeIds: [] };
}

function toFlowchart(
  boardId: string,
  selected: CanvasNode[],
  existingConnectors: BoardConnector[]
): TransformResult {
  const idSet = new Set(selected.map((n) => n.id));
  const internalEdges = existingConnectors.filter(
    (c) => idSet.has(c.fromNodeId) && idSet.has(c.toNodeId)
  );
  const ordered =
    internalEdges.length > 0
      ? topologicalOrder(selected, internalEdges)
      : [...selected].sort((a, b) => Math.floor(a.y / 80) - Math.floor(b.y / 80) || a.x - b.x);

  const startX = Math.min(...selected.map((n) => n.x));
  const startY = Math.min(...selected.map((n) => n.y));
  const now = Date.now();

  const updatedNodes: CanvasNode[] = [];
  const newConnectors: BoardConnector[] = [];
  let cursorY = startY;

  ordered.forEach((node, idx) => {
    const t = node.title.trim().toLowerCase();
    const isDecision = t.endsWith('?') || t.startsWith('if ') || t.includes('decision');
    const color =
      idx === 0
        ? '#10B981'
        : idx === ordered.length - 1
          ? '#8B5CF6'
          : isDecision
            ? '#F59E0B'
            : '#38BDF8';

    const placed: CanvasNode = {
      ...node,
      x: startX + (idx % 2 === 1 && ordered.length > 4 ? 50 : 0),
      y: cursorY,
      shapeKind: isDecision && node.type === 'SHAPE' ? 'DIAMOND' : node.shapeKind,
      colorHex: color,
      updatedAt: now,
    };
    updatedNodes.push(placed);
    cursorY += placed.height + 76;
  });

  for (let i = 0; i < updatedNodes.length - 1; i++) {
    const from = updatedNodes[i];
    const to = updatedNodes[i + 1];
    newConnectors.push({
      id: uid(),
      boardId,
      fromNodeId: from.id,
      toNodeId: to.id,
      fromPort: 'BOTTOM',
      toPort: 'TOP',
      label: from.title.trim().endsWith('?') ? 'Yes' : '',
      style: 'ORTHOGONAL',
      colorHex: from.colorHex,
      hasArrowHead: true,
    });
  }

  return { updatedNodes, newConnectors, orderedSlideNodeIds: [] };
}

function toPresentation(selected: CanvasNode[]): TransformResult {
  const now = Date.now();
  const ordered = [...selected].sort(
    (a, b) =>
      (a.slideOrder ?? 9999) - (b.slideOrder ?? 9999) ||
      Math.floor(a.y / 120) - Math.floor(b.y / 120) ||
      a.x - b.x
  );
  const updatedNodes = ordered.map((n, idx) => ({
    ...n,
    slideOrder: idx + 1,
    updatedAt: now,
  }));
  return {
    updatedNodes,
    newConnectors: [],
    orderedSlideNodeIds: updatedNodes.map((n) => n.id),
  };
}

function topologicalOrder(nodes: CanvasNode[], edges: BoardConnector[]): CanvasNode[] {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const inDegree = new Map(nodes.map((n) => [n.id, 0]));
  const adj = new Map<string, string[]>();
  for (const e of edges) {
    adj.set(e.fromNodeId, [...(adj.get(e.fromNodeId) ?? []), e.toNodeId]);
    inDegree.set(e.toNodeId, (inDegree.get(e.toNodeId) ?? 0) + 1);
  }
  const queue = nodes.filter((n) => (inDegree.get(n.id) ?? 0) === 0).map((n) => n.id);
  const result: CanvasNode[] = [];
  const visited = new Set<string>();
  while (queue.length > 0) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const node = byId.get(id);
    if (node) result.push(node);
    for (const nxt of adj.get(id) ?? []) {
      const deg = (inDegree.get(nxt) ?? 1) - 1;
      inDegree.set(nxt, deg);
      if (deg <= 0) queue.push(nxt);
    }
  }
  for (const n of nodes) {
    if (!visited.has(n.id)) result.push(n);
  }
  return result;
}
