import {
  BoardConnector,
  CanvasNode,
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

export function portWorldPosition(node: CanvasNode, port: PortSide): { x: number; y: number } {
  switch (port) {
    case 'TOP':
      return { x: node.x + node.width / 2, y: node.y };
    case 'RIGHT':
      return { x: node.x + node.width, y: node.y + node.height / 2 };
    case 'BOTTOM':
      return { x: node.x + node.width / 2, y: node.y + node.height };
    case 'LEFT':
      return { x: node.x, y: node.y + node.height / 2 };
  }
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
