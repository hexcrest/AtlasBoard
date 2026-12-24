import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlignCenter,
  AlignHorizontalJustifyCenter,
  AlignLeft,
  AlignRight,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Edit3,
  Focus,
  FolderOpen,
  GripVertical,
  Link2,
  Lock,
  Maximize2,
  MessageSquare,
  Send,
  Sparkles,
  Trash2,
  Unlock,
  X,
} from 'lucide-react';
import {
  AlignmentGuide,
  BoardConnector,
  CARD_PALETTE,
  CanvasComment,
  CanvasNode,
  CanvasToolMode,
  ConnectorStyle,
  EmojiReactionEvent,
  FreehandStroke,
  GridStyle,
  MIRO_STICKY_PALETTE,
  NodeLink,
  PendingPlacement,
  PortSide,
  RemoteCursor,
  ShapeKind,
  StrokePoint,
  TransformKind,
} from '../types';
import { SUPPORTED_CODE_LANGUAGES } from '../utils/syntaxHighlight';
import { computeConnectorPath, portWorldPosition } from '../utils/transformEngine';
import { ConnectorLineShapeIcon } from './ConnectorLineShapeIcon';
import { NodeCard, ResizeCorner } from './NodeCard';
import { ToolTooltip } from './ToolTooltip';

const pointInPolygon = (px: number, py: number, poly: StrokePoint[]): boolean => {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i].x;
    const yi = poly[i].y;
    const xj = poly[j].x;
    const yj = poly[j].y;
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi || 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
};

const nodeIntersectsLasso = (n: CanvasNode, poly: StrokePoint[]): boolean => {
  if (poly.length < 3) return false;
  const cx = n.x + n.width / 2;
  const cy = n.y + n.height / 2;
  const pts: [number, number][] = [
    [cx, cy],
    [n.x, n.y],
    [n.x + n.width, n.y],
    [n.x, n.y + n.height],
    [n.x + n.width, n.y + n.height],
  ];
  if (pts.some(([px, py]) => pointInPolygon(px, py, poly))) return true;
  return poly.some((pt) => pt.x >= n.x && pt.x <= n.x + n.width && pt.y >= n.y && pt.y <= n.y + n.height);
};

interface InfiniteCanvasProps {
  nodes: CanvasNode[];
  connectors: BoardConnector[];
  strokes: FreehandStroke[];
  nodeLinks: NodeLink[];
  pan: { x: number; y: number };
  zoom: number;
  darkTheme: boolean;
  toolMode: CanvasToolMode;
  defaultConnectorStyle?: ConnectorStyle;
  penColor: string;
  penWidth: number;
  snapToGrid: boolean;
  gridStyle?: GridStyle;
  comments?: CanvasComment[];
  remoteCursors?: RemoteCursor[];
  showRemoteCursors?: boolean;
  reactions?: EmojiReactionEvent[];
  votingActive?: boolean;
  onVoteNode?: (id: string) => void;
  onAddCommentAt?: (worldPos: { x: number; y: number }, text: string) => void;
  onReplyComment?: (commentId: string, text: string) => void;
  onToggleResolveComment?: (commentId: string) => void;
  onDeleteComment?: (commentId: string) => void;
  onCursorMove?: (worldPos: { x: number; y: number }, laserTrail?: { x: number; y: number; t: number }[]) => void;
  onDeleteStroke?: (strokeId: string) => void;
  selectedNodeIds: Set<string>;
  selectedConnectorId: string | null;
  spotlightNodeId: string | null;
  isSpacePressed: boolean;
  presentationActive: boolean;
  presentationIndex: number;
  presentationTotal: number;
  onChangePanZoom: (pan: { x: number; y: number }, zoom: number) => void;
  onCommitViewport: () => void;
  onSelectNodes: (ids: Set<string>) => void;
  onSelectConnector: (id: string | null) => void;
  onUpdateConnector?: (updated: BoardConnector) => void;
  onDeleteConnector?: (id: string) => void;
  onMoveNodes: (updater: (prev: CanvasNode[]) => CanvasNode[]) => void;
  onPushUndo: () => void;
  onCommitNodes: (nodes: CanvasNode[]) => void;
  onUpdateSingleNode?: (updated: CanvasNode, recordUndo?: boolean) => void;
  onAddConnector: (fromId: string, fromPort: PortSide, toId: string, toPort: PortSide) => void;
  onAddStroke: (points: StrokePoint[], isHighlighter: boolean) => void;
  onOpenEditor: (id: string) => void;
  onOpenSubBoard: (node: CanvasNode) => void;
  onGridLayoutFrame?: (frame: CanvasNode) => void;
  onPaintFormatTarget?: (targetNodeId: string) => void;
  onOpenPdfFullscreen: (id: string) => void;
  onSpotlightToggle: (id: string) => void;
  onOpenLinkPicker: (id: string) => void;
  onDuplicateSelected: () => void;
  onAlignSelected: () => void;
  onDeleteSelected: () => void;
  onTransformSelected: (kind: TransformKind) => void;
  onCopyText: (text: string) => void;
  onStepPresentation: (delta: number) => void;
  onExitPresentation: () => void;
  onDropFiles: (files: FileList, worldPos: { x: number; y: number }) => void;
  onDropShape?: (shapeData: { type: string; shapeKind?: string; title?: string }, worldPos: { x: number; y: number }) => void;
  onQuickCreateConnected?: (fromId: string, fromPort: PortSide, worldPos: { x: number; y: number }) => void;
  onCanvasInteract?: () => void;
  pendingPlacement?: PendingPlacement | null;
  onPlacePendingAt?: (
    worldPos: { x: number; y: number },
    bounds?: { x: number; y: number; width: number; height: number }
  ) => void;
  onCancelPendingPlacement?: () => void;
  onCancelCommentMode?: () => void;
  onCancelConnectMode?: () => void;
  onChangeSelectedColor?: (hex: string) => void;
  onAdjustSelectedFontSize?: (delta: number) => void;
  onToggleSelectedBold?: () => void;
}

export const InfiniteCanvas: React.FC<InfiniteCanvasProps> = ({
  nodes,
  connectors,
  strokes,
  nodeLinks,
  pan,
  zoom,
  darkTheme,
  toolMode,
  defaultConnectorStyle = 'ORTHOGONAL',
  penColor,
  penWidth,
  snapToGrid,
  gridStyle = 'SQUARE',
  comments = [],
  remoteCursors = [],
  showRemoteCursors = true,
  reactions = [],
  votingActive = false,
  onVoteNode,
  onAddCommentAt,
  onReplyComment,
  onToggleResolveComment,
  onDeleteComment,
  onCursorMove,
  onDeleteStroke,
  selectedNodeIds,
  selectedConnectorId,
  spotlightNodeId,
  isSpacePressed,
  presentationActive,
  presentationIndex,
  presentationTotal,
  onChangePanZoom,
  onCommitViewport,
  onSelectNodes,
  onSelectConnector,
  onUpdateConnector,
  onDeleteConnector,
  onMoveNodes,
  onPushUndo,
  onCommitNodes,
  onUpdateSingleNode,
  onAddConnector,
  onAddStroke,
  onOpenEditor,
  onOpenSubBoard,
  onGridLayoutFrame,
  onPaintFormatTarget,
  onOpenPdfFullscreen,
  onSpotlightToggle,
  onOpenLinkPicker,
  onDuplicateSelected,
  onAlignSelected,
  onDeleteSelected,
  onTransformSelected,
  onCopyText,
  onStepPresentation,
  onExitPresentation,
  onDropFiles,
  onDropShape,
  onQuickCreateConnected,
  onCanvasInteract,
  pendingPlacement,
  onPlacePendingAt,
  onCancelPendingPlacement,
  onCancelCommentMode,
  onCancelConnectMode,
  onChangeSelectedColor,
  onAdjustSelectedFontSize,
  onToggleSelectedBold,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [viewportSize, setViewportSize] = useState({ w: 1400, h: 900 });
  const [showSelectionColors, setShowSelectionColors] = useState(false);
  const [showShapePicker, setShowShapePicker] = useState(false);
  const [showBorderMenu, setShowBorderMenu] = useState(false);
  const [hoverWorld, setHoverWorld] = useState<{ x: number; y: number } | null>(null);
  const [cursorChatText, setCursorChatText] = useState('');
  const [freehandLasso, setFreehandLasso] = useState<StrokePoint[]>([]);
  const [guides, setGuides] = useState<AlignmentGuide[]>([]);
  const [boxRect, setBoxRect] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [drawBoxRect, setDrawBoxRect] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [activeStroke, setActiveStroke] = useState<StrokePoint[]>([]);
  const [laserTrail, setLaserTrail] = useState<{ x: number; y: number; t: number }[]>([]);
  const [activeCommentId, setActiveCommentId] = useState<string | null>(null);
  const [draftCommentPos, setDraftCommentPos] = useState<{ x: number; y: number } | null>(null);
  const [draftCommentText, setDraftCommentText] = useState('');
  const [replyText, setReplyText] = useState('');
  const [editingConnLabel, setEditingConnLabel] = useState<string | null>(null);
  const [connLabelDraft, setConnLabelDraft] = useState('');
  const lastCursorSentRef = useRef(0);
  const rafMoveRef = useRef<number | null>(null);
  const wheelCommitTimerRef = useRef<number | null>(null);
  const liveNodesRef = useRef<CanvasNode[]>(nodes);
  liveNodesRef.current = nodes;
  const wheelViewRef = useRef({ pan, zoom, onChangePanZoom, onCommitViewport });
  wheelViewRef.current = { pan, zoom, onChangePanZoom, onCommitViewport };
  const activeStrokeRef = useRef<StrokePoint[]>([]);
  const freehandLassoRef = useRef<StrokePoint[]>([]);
  const boxRectRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const drawBoxRectRef = useRef<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const snappedAxisRef = useRef<{ x: boolean; y: boolean }>({ x: false, y: false });
  const erasedIdsRef = useRef<Set<string>>(new Set());
  const [pendingConn, setPendingConn] = useState<{
    fromId: string;
    fromPort: PortSide;
    startWorld: { x: number; y: number };
    curWorld: { x: number; y: number };
    snapNodeId: string | null;
    snapPort: PortSide | null;
  } | null>(null);
  const pendingConnRef = useRef<{
    fromId: string;
    fromPort: PortSide;
    startWorld: { x: number; y: number };
    curWorld: { x: number; y: number };
    snapNodeId: string | null;
    snapPort: PortSide | null;
  } | null>(null);

  const findConnectTarget = (worldPos: { x: number; y: number }, excludeId: string) => {
    const portTol = Math.max(26, 32 / Math.max(0.2, zoom));
    const boxPad = Math.max(22, 28 / Math.max(0.2, zoom));
    const candidates = [...nodes].reverse().filter((n) => n.id !== excludeId && n.type !== 'DIVIDER');
    const ports: PortSide[] = ['TOP', 'RIGHT', 'BOTTOM', 'LEFT'];

    let bestPortHit: { node: CanvasNode; port: PortSide; portWorld: { x: number; y: number }; dist: number } | null = null;
    for (const n of candidates) {
      for (const p of ports) {
        const pw = portWorldPosition(n, p);
        const d = Math.hypot(pw.x - worldPos.x, pw.y - worldPos.y);
        if (d <= portTol && (!bestPortHit || d < bestPortHit.dist)) {
          bestPortHit = { node: n, port: p, portWorld: pw, dist: d };
        }
      }
    }
    if (bestPortHit) {
      return { node: bestPortHit.node, port: bestPortHit.port, portWorld: bestPortHit.portWorld };
    }

    const boxTarget = candidates.find(
      (n) =>
        worldPos.x >= n.x - boxPad &&
        worldPos.x <= n.x + n.width + boxPad &&
        worldPos.y >= n.y - boxPad &&
        worldPos.y <= n.y + n.height + boxPad,
    );
    if (!boxTarget) return null;
    const bestTo = ports.reduce((best, p) => {
      const bp = portWorldPosition(boxTarget, best);
      const pp = portWorldPosition(boxTarget, p);
      return Math.hypot(pp.x - worldPos.x, pp.y - worldPos.y) < Math.hypot(bp.x - worldPos.x, bp.y - worldPos.y) ? p : best;
    }, 'LEFT' as PortSide);
    return { node: boxTarget, port: bestTo, portWorld: portWorldPosition(boxTarget, bestTo) };
  };

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const updateSize = () => setViewportSize({ w: el.clientWidth || 1400, h: el.clientHeight || 900 });
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(el);
    return () => {
      ro.disconnect();
      if (rafMoveRef.current !== null) cancelAnimationFrame(rafMoveRef.current);
      if (wheelCommitTimerRef.current !== null) clearTimeout(wheelCommitTimerRef.current);
    };
  }, []);

  useEffect(() => {
    setEditingConnLabel(null);
    setConnLabelDraft('');
  }, [selectedConnectorId]);

  useEffect(() => {
    if (toolMode !== 'COMMENT') {
      setDraftCommentPos(null);
      setDraftCommentText('');
    }
    if (toolMode === 'CURSOR_CHAT' && !hoverWorld) {
      setHoverWorld({
        x: (viewportSize.w / 2 - pan.x) / zoom,
        y: (viewportSize.h / 2 - pan.y) / zoom,
      });
    }
  }, [toolMode, hoverWorld, viewportSize.w, viewportSize.h, pan.x, pan.y, zoom]);

  useEffect(() => {
    if (!pendingPlacement) {
      drawBoxRectRef.current = null;
      setDrawBoxRect(null);
    }
  }, [pendingPlacement]);

  const interactionRef = useRef<{
    type:
      | 'PAN'
      | 'DRAG_NODE'
      | 'RESIZE_NODE'
      | 'ROTATE_NODE'
      | 'EXPAND'
      | 'FREEHAND_SELECT'
      | 'BOX_SELECT'
      | 'DRAW_PLACEMENT'
      | 'STROKE'
      | 'CONNECT'
      | null;
    startX: number;
    startY: number;
    startPan: { x: number; y: number };
    fromRightClick?: boolean;
    targetNodeId?: string;
    resizeCorner?: ResizeCorner;
    rotateStartAngle?: number;
    rotateOrigDeg?: number;
    additiveSelect?: boolean;
    nodeOrigins?: Map<string, { x: number; y: number; w: number; h: number }>;
    expandAxis?: 'X' | 'Y';
    expandStartWorld?: { x: number; y: number };
    undoPushed?: boolean;
  }>({ type: null, startX: 0, startY: 0, startPan: pan });

  const touchPointsRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchStartRef = useRef<{ dist: number; zoom: number; pan: { x: number; y: number }; midX: number; midY: number } | null>(null);

  const screenToWorld = (sx: number, sy: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    const lx = sx - (rect?.left ?? 0);
    const ly = sy - (rect?.top ?? 0);
    return { x: (lx - pan.x) / zoom, y: (ly - pan.y) / zoom };
  };

  const snapVal = (v: number) => (snapToGrid ? Math.round(v / 20) * 20 : v);

  const spotlightSet = useMemo(() => {
    if (!spotlightNodeId) return null;
    const set = new Set<string>([spotlightNodeId]);
    for (const c of connectors) {
      if (c.fromNodeId === spotlightNodeId) set.add(c.toNodeId);
      if (c.toNodeId === spotlightNodeId) set.add(c.fromNodeId);
    }
    return set;
  }, [spotlightNodeId, connectors]);

  const nodesMap = useMemo(() => new Map(nodes.map((n) => [n.id, n])), [nodes]);

  // Spatial Viewport Culling: keeps 60fps even with hundreds of nodes & 15+ open tabs
  const viewBounds = useMemo(() => {
    const pad = 280 / Math.max(0.15, zoom);
    return {
      minX: -pan.x / zoom - pad,
      maxX: (viewportSize.w - pan.x) / zoom + pad,
      minY: -pan.y / zoom - pad,
      maxY: (viewportSize.h - pan.y) / zoom + pad,
    };
  }, [pan.x, pan.y, zoom, viewportSize.w, viewportSize.h]);

  const visibleNodes = useMemo(
    () =>
      nodes.filter(
        (n) =>
          selectedNodeIds.has(n.id) ||
          spotlightNodeId === n.id ||
          (n.x + n.width >= viewBounds.minX &&
            n.x <= viewBounds.maxX &&
            n.y + n.height >= viewBounds.minY &&
            n.y <= viewBounds.maxY),
      ),
    [nodes, selectedNodeIds, spotlightNodeId, viewBounds],
  );

  const visibleConnectors = useMemo(
    () => {
      const cPad = Math.max(180, 120 / Math.max(0.15, zoom));
      return connectors.filter((c) => {
        if (selectedConnectorId === c.id) return true;
        const f = nodesMap.get(c.fromNodeId);
        const t = nodesMap.get(c.toNodeId);
        if (!f || !t) return false;
        const minX = Math.min(f.x, t.x) - cPad;
        const maxX = Math.max(f.x + f.width, t.x + t.width) + cPad;
        const minY = Math.min(f.y, t.y) - cPad;
        const maxY = Math.max(f.y + f.height, t.y + t.height) + cPad;
        return maxX >= viewBounds.minX && minX <= viewBounds.maxX && maxY >= viewBounds.minY && minY <= viewBounds.maxY;
      });
    },
    [connectors, selectedConnectorId, nodesMap, viewBounds, zoom],
  );

  const visibleStrokes = useMemo(
    () =>
      strokes.filter((s) =>
        s.points.some(
          (pt) => pt.x >= viewBounds.minX && pt.x <= viewBounds.maxX && pt.y >= viewBounds.minY && pt.y <= viewBounds.maxY,
        ),
      ),
    [strokes, viewBounds],
  );

  const handleWheelEvent = useRef((e: WheelEvent) => {
    const targetEl = e.target as HTMLElement | null;
    if (!e.ctrlKey && targetEl?.closest('.overflow-auto, .overflow-y-auto')) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const { pan: curPan, zoom: curZoom, onChangePanZoom: updatePV, onCommitViewport: commitPV } = wheelViewRef.current;
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    const clampedDelta = Math.max(-120, Math.min(120, e.deltaY));
    const factor = e.ctrlKey ? Math.exp(-clampedDelta * 0.012) : e.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.min(5, Math.max(0.05, curZoom * factor));
    const wx = (lx - curPan.x) / curZoom;
    const wy = (ly - curPan.y) / curZoom;
    updatePV({ x: lx - wx * newZoom, y: ly - wy * newZoom }, newZoom);
    if (wheelCommitTimerRef.current !== null) clearTimeout(wheelCommitTimerRef.current);
    wheelCommitTimerRef.current = window.setTimeout(() => {
      wheelCommitTimerRef.current = null;
      commitPV();
    }, 250);
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const listener = (ev: WheelEvent) => handleWheelEvent.current(ev);
    el.addEventListener('wheel', listener, { passive: false });
    return () => el.removeEventListener('wheel', listener);
  }, []);

  const handleBackgroundPointerDown = (e: React.PointerEvent) => {
    touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (touchPointsRef.current.size === 2) {
      const pts = Array.from(touchPointsRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const rect = containerRef.current?.getBoundingClientRect();
      pinchStartRef.current = {
        dist,
        zoom,
        pan,
        midX: (pts[0].x + pts[1].x) / 2 - (rect?.left ?? 0),
        midY: (pts[0].y + pts[1].y) / 2 - (rect?.top ?? 0),
      };
      interactionRef.current.type = null;
      return;
    }

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    onCanvasInteract?.();
    setShowSelectionColors(false);
    setShowShapePicker(false);
    setShowBorderMenu(false);
    setActiveCommentId(null);
    onSelectConnector(null);

    const world = screenToWorld(e.clientX, e.clientY);

    // Right-click always moves/pans the board (tapping without dragging cancels placement or comment mode)
    if (e.button === 2) {
      interactionRef.current = {
        type: 'PAN',
        startX: e.clientX,
        startY: e.clientY,
        startPan: pan,
        fromRightClick: true,
      };
      return;
    }

    if (pendingPlacement && e.button === 0) {
      if (pendingPlacement.bulkLines && pendingPlacement.bulkLines.length > 0) {
        onPlacePendingAt?.(world);
        return;
      }
      const box0 = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
      interactionRef.current = { type: 'DRAW_PLACEMENT', startX: world.x, startY: world.y, startPan: pan };
      drawBoxRectRef.current = box0;
      setDrawBoxRect(box0);
      return;
    }

    if (isSpacePressed || e.button === 1 || toolMode === 'PAN') {
      interactionRef.current = { type: 'PAN', startX: e.clientX, startY: e.clientY, startPan: pan };
      return;
    }
    if (toolMode === 'FREEHAND_SELECT') {
      const startPt = [{ x: world.x, y: world.y }];
      interactionRef.current = {
        type: 'FREEHAND_SELECT',
        startX: world.x,
        startY: world.y,
        startPan: pan,
        additiveSelect: e.shiftKey || e.ctrlKey || e.metaKey,
      };
      freehandLassoRef.current = startPt;
      setFreehandLasso(startPt);
      return;
    }
    if (toolMode === 'EXPAND') {
      const origins = new Map<string, { x: number; y: number; w: number; h: number }>();
      for (const n of nodes) {
        if (!n.locked) origins.set(n.id, { x: n.x, y: n.y, w: n.width, h: n.height });
      }
      interactionRef.current = {
        type: 'EXPAND',
        startX: e.clientX,
        startY: e.clientY,
        startPan: pan,
        nodeOrigins: origins,
        expandStartWorld: world,
        undoPushed: false,
      };
      return;
    }
    if (toolMode === 'BOX_SELECT') {
      const rect0 = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
      interactionRef.current = {
        type: 'BOX_SELECT',
        startX: world.x,
        startY: world.y,
        startPan: pan,
        additiveSelect: e.shiftKey || e.ctrlKey || e.metaKey,
      };
      boxRectRef.current = rect0;
      setBoxRect(rect0);
      return;
    }
    if (toolMode === 'PEN' || toolMode === 'HIGHLIGHTER') {
      const pts0 = [{ x: world.x, y: world.y }];
      interactionRef.current = { type: 'STROKE', startX: world.x, startY: world.y, startPan: pan };
      activeStrokeRef.current = pts0;
      setActiveStroke(pts0);
      return;
    }
    if (toolMode === 'LASER') {
      const now = Date.now();
      const nextTrail = [{ x: world.x, y: world.y, t: now }];
      setLaserTrail(nextTrail);
      onCursorMove?.(world, nextTrail);
      interactionRef.current = { type: 'STROKE', startX: world.x, startY: world.y, startPan: pan };
      return;
    }
    if (toolMode === 'ERASER') {
      erasedIdsRef.current.clear();
      interactionRef.current = { type: 'STROKE', startX: world.x, startY: world.y, startPan: pan };
      return;
    }
    if (toolMode === 'COMMENT') {
      if (draftCommentPos && !draftCommentText.trim()) {
        setDraftCommentPos(null);
        setDraftCommentText('');
        onCancelCommentMode?.();
        return;
      }
      setActiveCommentId(null);
      setDraftCommentPos(world);
      setDraftCommentText('');
      return;
    }

    if (toolMode === 'CONNECT' && e.button === 0) {
      const startTarget = findConnectTarget(world, '');
      if (startTarget) {
        const next = {
          fromId: startTarget.node.id,
          fromPort: startTarget.port,
          startWorld: startTarget.portWorld,
          curWorld: world,
          snapNodeId: null,
          snapPort: null,
        };
        interactionRef.current = { type: 'CONNECT', startX: e.clientX, startY: e.clientY, startPan: pan };
        pendingConnRef.current = next;
        setPendingConn(next);
      }
      return;
    }

    // Left Click on empty canvas performs Select / Marquee Box Select; clicking without dragging clears selection
    const rect0 = { x1: world.x, y1: world.y, x2: world.x, y2: world.y };
    interactionRef.current = {
      type: 'BOX_SELECT',
      startX: world.x,
      startY: world.y,
      startPan: pan,
      additiveSelect: e.shiftKey || e.ctrlKey || e.metaKey,
    };
    boxRectRef.current = rect0;
    setBoxRect(rect0);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (touchPointsRef.current.has(e.pointerId)) {
      touchPointsRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    if (touchPointsRef.current.size === 2 && pinchStartRef.current) {
      const pts = Array.from(touchPointsRef.current.values());
      const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
      const start = pinchStartRef.current;
      const newZoom = Math.min(5, Math.max(0.05, start.zoom * (dist / Math.max(10, start.dist))));
      const wx = (start.midX - start.pan.x) / start.zoom;
      const wy = (start.midY - start.pan.y) / start.zoom;
      onChangePanZoom({ x: start.midX - wx * newZoom, y: start.midY - wy * newZoom }, newZoom);
      return;
    }

    const worldForCursor = screenToWorld(e.clientX, e.clientY);
    if (pendingPlacement || toolMode === 'CURSOR_CHAT') {
      setHoverWorld(worldForCursor);
    }
    const nowTs = Date.now();
    if (onCursorMove && nowTs - lastCursorSentRef.current > 45) {
      lastCursorSentRef.current = nowTs;
      const freshLaser = laserTrail.filter((pt) => nowTs - pt.t < 1500);
      onCursorMove(worldForCursor, freshLaser.length ? freshLaser : undefined);
    }

    const st = interactionRef.current;
    if (!st.type) return;

    const clientX = e.clientX;
    const clientY = e.clientY;
    if (rafMoveRef.current !== null) cancelAnimationFrame(rafMoveRef.current);
    rafMoveRef.current = requestAnimationFrame(() => {
      rafMoveRef.current = null;
      if (st.type === 'PAN') {
        const dx = clientX - st.startX;
        const dy = clientY - st.startY;
        onChangePanZoom({ x: st.startPan.x + dx, y: st.startPan.y + dy }, zoom);
        return;
      }

      const world = screenToWorld(clientX, clientY);

      if (st.type === 'BOX_SELECT') {
        const nextBox = { x1: st.startX, y1: st.startY, x2: world.x, y2: world.y };
        boxRectRef.current = nextBox;
        setBoxRect(nextBox);
        return;
      }

      if (st.type === 'DRAW_PLACEMENT') {
        const nextDraw = { x1: st.startX, y1: st.startY, x2: world.x, y2: world.y };
        drawBoxRectRef.current = nextDraw;
        setDrawBoxRect(nextDraw);
        return;
      }

      if (st.type === 'FREEHAND_SELECT') {
        const nextLasso = [...freehandLassoRef.current, { x: world.x, y: world.y }];
        freehandLassoRef.current = nextLasso;
        setFreehandLasso(nextLasso);
        return;
      }

      if (st.type === 'EXPAND' && st.nodeOrigins && st.expandStartWorld) {
        const dxWorld = (clientX - st.startX) / zoom;
        const dyWorld = (clientY - st.startY) / zoom;
        if (!st.undoPushed && (Math.abs(dxWorld) > 2 || Math.abs(dyWorld) > 2)) {
          onPushUndo();
          st.undoPushed = true;
        }
        const axis = Math.abs(dxWorld) >= Math.abs(dyWorld) ? 'X' : 'Y';
        const anchor = st.expandStartWorld;
        onMoveNodes((prev) => {
          const next = prev.map((n) => {
            if (n.locked) return n;
            const orig = st.nodeOrigins!.get(n.id);
            if (!orig) return n;
            if (axis === 'X' && orig.x >= anchor.x) return { ...n, x: orig.x + dxWorld };
            if (axis === 'Y' && orig.y >= anchor.y) return { ...n, y: orig.y + dyWorld };
            return { ...n, x: orig.x, y: orig.y };
          });
          liveNodesRef.current = next;
          return next;
        });
        return;
      }

      if (st.type === 'STROKE') {
        if (toolMode === 'LASER') {
          const now = Date.now();
          const nextTrail = [...laserTrail.filter((pt) => now - pt.t < 1400), { x: world.x, y: world.y, t: now }];
          setLaserTrail(nextTrail);
          onCursorMove?.(world, nextTrail);
        } else if (toolMode === 'ERASER') {
          if (onDeleteStroke) {
            const tol = Math.max(12, 18 / zoom);
            for (const s of strokes) {
              if (erasedIdsRef.current.has(s.id)) continue;
              if (s.points.some((p) => Math.hypot(p.x - world.x, p.y - world.y) < tol)) {
                erasedIdsRef.current.add(s.id);
                onDeleteStroke(s.id);
              }
            }
          }
        } else {
          const nextPts = [...activeStrokeRef.current, { x: world.x, y: world.y }];
          activeStrokeRef.current = nextPts;
          setActiveStroke(nextPts);
        }
        return;
      }

      if (st.type === 'CONNECT') {
        const cur = pendingConnRef.current;
        if (cur) {
          const snap = findConnectTarget(world, cur.fromId);
          const next = {
            ...cur,
            curWorld: snap ? snap.portWorld : world,
            snapNodeId: snap?.node.id ?? null,
            snapPort: snap?.port ?? null,
          };
          pendingConnRef.current = next;
          setPendingConn(next);
        }
        return;
      }

      if (st.type === 'DRAG_NODE' && st.nodeOrigins) {
        const dxWorld = (clientX - st.startX) / zoom;
        const dyWorld = (clientY - st.startY) / zoom;
        if (!st.undoPushed && (Math.abs(dxWorld) > 1 || Math.abs(dyWorld) > 1)) {
          onPushUndo();
          st.undoPushed = true;
        }

        let adjDx = dxWorld;
        let adjDy = dyWorld;
        let snappedX = false;
        let snappedY = false;
        const nextGuides: AlignmentGuide[] = [];

        if (st.nodeOrigins.size === 1) {
          const [movingId, orig] = Array.from(st.nodeOrigins.entries())[0];
          const mLeft = orig.x + dxWorld;
          const mCx = mLeft + orig.w / 2;
          const mTop = orig.y + dyWorld;
          const mCy = mTop + orig.h / 2;
          for (const o of visibleNodes) {
            if (o.id === movingId) continue;
            const oCx = o.x + o.width / 2;
            const oCy = o.y + o.height / 2;
            if (!snappedX && Math.abs(mLeft - o.x) < 8) {
              adjDx = o.x - orig.x;
              snappedX = true;
              nextGuides.push({ isVertical: true, position: o.x });
            } else if (!snappedX && Math.abs(mCx - oCx) < 8) {
              adjDx = oCx - (orig.x + orig.w / 2);
              snappedX = true;
              nextGuides.push({ isVertical: true, position: oCx });
            }
            if (!snappedY && Math.abs(mTop - o.y) < 8) {
              adjDy = o.y - orig.y;
              snappedY = true;
              nextGuides.push({ isVertical: false, position: o.y });
            } else if (!snappedY && Math.abs(mCy - oCy) < 8) {
              adjDy = oCy - (orig.y + orig.h / 2);
              snappedY = true;
              nextGuides.push({ isVertical: false, position: oCy });
            }
          }
        }
        snappedAxisRef.current = { x: snappedX, y: snappedY };
        setGuides(nextGuides);

        onMoveNodes((prev) => {
          const next = prev.map((n) => {
            if (n.locked) return n;
            const orig = st.nodeOrigins!.get(n.id);
            return orig ? { ...n, x: orig.x + adjDx, y: orig.y + adjDy } : n;
          });
          liveNodesRef.current = next;
          return next;
        });
        return;
      }

      if (st.type === 'RESIZE_NODE' && st.targetNodeId && st.nodeOrigins) {
        const orig = st.nodeOrigins.get(st.targetNodeId);
        if (!orig) return;
        if (!st.undoPushed) {
          onPushUndo();
          st.undoPushed = true;
        }
        const dxWorld = (clientX - st.startX) / zoom;
        const dyWorld = (clientY - st.startY) / zoom;
        const corner = st.resizeCorner || 'SE';
        const theta = ((st.rotateOrigDeg ?? 0) * Math.PI) / 180;
        const ux = Math.cos(theta);
        const uy = Math.sin(theta);
        const vx = -uy;
        const vy = ux;
        const localDx = dxWorld * ux + dyWorld * uy;
        const localDy = dxWorld * vx + dyWorld * vy;
        const sx = corner === 'NE' || corner === 'SE' ? 1 : -1;
        const sy = corner === 'SW' || corner === 'SE' ? 1 : -1;

        onMoveNodes((prev) => {
          const next = prev.map((n) => {
            if (n.id !== st.targetNodeId || n.locked) return n;
            const minW = n.type === 'DIVIDER' ? 40 : 100;
            const minH = n.type === 'DIVIDER' ? 24 : 44;
            const newW = Math.max(minW, orig.w + sx * localDx);
            const newH = Math.max(minH, orig.h + sy * localDy);
            const dw = newW - orig.w;
            const dh = newH - orig.h;
            const dcx = sx * (dw / 2) * ux + sy * (dh / 2) * vx;
            const dcy = sx * (dw / 2) * uy + sy * (dh / 2) * vy;
            const newCx = orig.x + orig.w / 2 + dcx;
            const newCy = orig.y + orig.h / 2 + dcy;
            return {
              ...n,
              x: newCx - newW / 2,
              y: newCy - newH / 2,
              width: newW,
              height: newH,
            };
          });
          liveNodesRef.current = next;
          return next;
        });
        return;
      }

      if (st.type === 'ROTATE_NODE' && st.targetNodeId && st.nodeOrigins) {
        const orig = st.nodeOrigins.get(st.targetNodeId);
        if (!orig) return;
        if (!st.undoPushed) {
          onPushUndo();
          st.undoPushed = true;
        }
        const cx = orig.x + orig.w / 2;
        const cy = orig.y + orig.h / 2;
        const angleRad = Math.atan2(world.y - cy, world.x - cx);
        const deltaDeg = ((angleRad - (st.rotateStartAngle ?? angleRad)) * 180) / Math.PI;
        let deg = Math.round((st.rotateOrigDeg ?? 0) + deltaDeg);
        deg = ((deg % 360) + 540) % 360 - 180;
        if (Math.abs(deg % 90) < 4) deg = Math.round(deg / 90) * 90;
        onMoveNodes((prev) => {
          const next = prev.map((n) => (n.id === st.targetNodeId && !n.locked ? { ...n, rotation: deg } : n));
          liveNodesRef.current = next;
          return next;
        });
      }
    });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    touchPointsRef.current.delete(e.pointerId);
    if (touchPointsRef.current.size < 2 && pinchStartRef.current) {
      onCommitViewport();
      pinchStartRef.current = null;
    }
    if (rafMoveRef.current !== null) {
      cancelAnimationFrame(rafMoveRef.current);
      rafMoveRef.current = null;
    }

    const worldForCursor = screenToWorld(e.clientX, e.clientY);
    if (pendingPlacement) {
      setHoverWorld(worldForCursor);
    }
    const nowTs = Date.now();
    if (onCursorMove && nowTs - lastCursorSentRef.current > 45) {
      lastCursorSentRef.current = nowTs;
      const freshLaser = laserTrail.filter((pt) => nowTs - pt.t < 1500);
      onCursorMove(worldForCursor, freshLaser.length ? freshLaser : undefined);
    }

    const st = interactionRef.current;
    if (!st.type) return;

    const latestNodes = liveNodesRef.current;

    if (st.type === 'PAN') {
      if (Math.hypot(e.clientX - st.startX, e.clientY - st.startY) < 4) {
        if (st.fromRightClick) {
          if (pendingPlacement) {
            onCancelPendingPlacement?.();
          } else if (draftCommentPos || toolMode === 'COMMENT') {
            setDraftCommentPos(null);
            setDraftCommentText('');
            onCancelCommentMode?.();
          } else if (toolMode === 'CONNECT') {
            onCancelConnectMode?.();
          }
        } else {
          onSelectNodes(new Set());
        }
      } else {
        onCommitViewport();
      }
    } else if (st.type === 'DRAG_NODE' && st.nodeOrigins) {
      setGuides([]);
      if (st.undoPushed) {
        const moved = latestNodes.map((n) =>
          st.nodeOrigins!.has(n.id) && !n.locked
            ? {
                ...n,
                x: snappedAxisRef.current.x ? n.x : snapVal(n.x),
                y: snappedAxisRef.current.y ? n.y : snapVal(n.y),
                updatedAt: Date.now(),
              }
            : n,
        );
        onCommitNodes(moved);
      }
    } else if (st.type === 'RESIZE_NODE' && st.targetNodeId) {
      if (st.undoPushed) {
        onCommitNodes(latestNodes.map((n) => (n.id === st.targetNodeId ? { ...n, updatedAt: Date.now() } : n)));
      }
    } else if (st.type === 'ROTATE_NODE' && st.targetNodeId) {
      if (st.undoPushed) {
        onCommitNodes(latestNodes.map((n) => (n.id === st.targetNodeId ? { ...n, updatedAt: Date.now() } : n)));
      }
    } else if (st.type === 'EXPAND' && st.undoPushed) {
      onCommitNodes(latestNodes.map((n) => (!n.locked ? { ...n, updatedAt: Date.now() } : n)));
    } else if (st.type === 'FREEHAND_SELECT') {
      const lasso = freehandLassoRef.current;
      if (lasso.length >= 2) {
        const hits =
          lasso.length >= 3
            ? latestNodes.filter((n) => nodeIntersectsLasso(n, lasso))
            : (() => {
                const minX = Math.min(...lasso.map((p) => p.x));
                const maxX = Math.max(...lasso.map((p) => p.x));
                const minY = Math.min(...lasso.map((p) => p.y));
                const maxY = Math.max(...lasso.map((p) => p.y));
                return latestNodes.filter((n) => n.x + n.width >= minX && n.x <= maxX && n.y + n.height >= minY && n.y <= maxY);
              })();
        const nextSet = new Set<string>(st.additiveSelect ? selectedNodeIds : []);
        for (const h of hits) nextSet.add(h.id);
        onSelectNodes(nextSet);
      }
      freehandLassoRef.current = [];
      setFreehandLasso([]);
    } else if (st.type === 'BOX_SELECT') {
      const curBox = boxRectRef.current;
      if (curBox) {
        const minX = Math.min(curBox.x1, curBox.x2);
        const maxX = Math.max(curBox.x1, curBox.x2);
        const minY = Math.min(curBox.y1, curBox.y2);
        const maxY = Math.max(curBox.y1, curBox.y2);
        if (maxX - minX < 5 && maxY - minY < 5) {
          const hit = [...latestNodes]
            .reverse()
            .find((n) => maxX >= n.x && maxX <= n.x + n.width && maxY >= n.y && maxY <= n.y + n.height);
          if (hit && st.additiveSelect) {
            const next = new Set(selectedNodeIds);
            if (next.has(hit.id)) next.delete(hit.id);
            else next.add(hit.id);
            onSelectNodes(next);
          } else if (!st.additiveSelect) {
            onSelectNodes(hit ? new Set([hit.id]) : new Set());
          }
          onSelectConnector(null);
        } else {
          const hits = latestNodes.filter(
            (n) => n.x + n.width >= minX && n.x <= maxX && n.y + n.height >= minY && n.y <= maxY,
          );
          const next = new Set<string>(st.additiveSelect ? selectedNodeIds : []);
          for (const h of hits) next.add(h.id);
          onSelectNodes(next);
          onSelectConnector(null);
        }
      }
      boxRectRef.current = null;
      setBoxRect(null);
    } else if (st.type === 'DRAW_PLACEMENT') {
      const curDraw = drawBoxRectRef.current;
      drawBoxRectRef.current = null;
      setDrawBoxRect(null);
      if (curDraw && pendingPlacement) {
        const minX = Math.min(curDraw.x1, curDraw.x2);
        const minY = Math.min(curDraw.y1, curDraw.y2);
        const rawW = Math.abs(curDraw.x2 - curDraw.x1);
        const rawH = Math.abs(curDraw.y2 - curDraw.y1);
        if (rawW >= 16 || rawH >= 16) {
          const sx = snapVal(minX);
          const sy = snapVal(minY);
          const isDivider = pendingPlacement.partial.type === 'DIVIDER';
          if (isDivider) {
            const isHoriz = rawW >= rawH;
            const sw = isHoriz ? Math.max(40, snapVal(rawW)) : 28;
            const sh = isHoriz ? 28 : Math.max(40, snapVal(rawH));
            onPlacePendingAt?.({ x: sx + sw / 2, y: sy + sh / 2 }, { x: sx, y: sy, width: sw, height: sh });
          } else {
            const sw = Math.max(48, snapVal(rawW));
            const sh = Math.max(36, snapVal(rawH));
            onPlacePendingAt?.({ x: sx + sw / 2, y: sy + sh / 2 }, { x: sx, y: sy, width: sw, height: sh });
          }
        } else {
          onPlacePendingAt?.(worldForCursor);
        }
      }
    } else if (st.type === 'STROKE') {
      const strokePts = activeStrokeRef.current;
      if (toolMode === 'LASER') {
        setTimeout(() => setLaserTrail([]), 1200);
      } else if (toolMode === 'ERASER') {
        erasedIdsRef.current.clear();
      } else if (strokePts.length >= 2) {
        onAddStroke(strokePts, toolMode === 'HIGHLIGHTER');
      }
      activeStrokeRef.current = [];
      setActiveStroke([]);
    } else if (st.type === 'CONNECT' && pendingConnRef.current) {
      const pc = pendingConnRef.current;
      const drop = worldForCursor;
      const target = findConnectTarget(drop, pc.fromId);
      if (target) {
        onAddConnector(pc.fromId, pc.fromPort, target.node.id, target.port);
        if (toolMode === 'CONNECT') onCancelConnectMode?.();
      } else {
        const distFromStart = Math.hypot(drop.x - pc.startWorld.x, drop.y - pc.startWorld.y);
        if (distFromStart > 45 && onQuickCreateConnected) {
          onQuickCreateConnected(pc.fromId, pc.fromPort, drop);
          if (toolMode === 'CONNECT') onCancelConnectMode?.();
        }
      }
      pendingConnRef.current = null;
      setPendingConn(null);
    }

    snappedAxisRef.current = { x: false, y: false };
    interactionRef.current = { type: null, startX: 0, startY: 0, startPan: pan };
  };

  // Adaptive grid spacing (Lucidchart Engineering Square Grid + Dot Grid)
  let spacing = 20;
  while (spacing * zoom < 14) spacing *= 2;
  while (spacing * zoom > 64) spacing /= 2;
  const minorStep = spacing * zoom;
  const majorStep = minorStep * 5;
  const dotColor = darkTheme ? '#343740' : '#CBD5E1';
  const minorLineColor = darkTheme ? 'rgba(255,255,255,0.04)' : '#F1F5F9';
  const majorLineColor = darkTheme ? 'rgba(255,255,255,0.085)' : '#E2E8F0';

  const bgGridImage =
    gridStyle === 'NONE'
      ? 'none'
      : gridStyle === 'DOT'
        ? `radial-gradient(${dotColor} 1.3px, transparent 1.3px)`
        : `linear-gradient(to right, ${majorLineColor} 1px, transparent 1px), linear-gradient(to bottom, ${majorLineColor} 1px, transparent 1px), linear-gradient(to right, ${minorLineColor} 1px, transparent 1px), linear-gradient(to bottom, ${minorLineColor} 1px, transparent 1px)`;
  const bgGridSize =
    gridStyle === 'DOT'
      ? `${minorStep * 2}px ${minorStep * 2}px`
      : `${majorStep}px ${majorStep}px, ${majorStep}px ${majorStep}px, ${minorStep}px ${minorStep}px, ${minorStep}px ${minorStep}px`;
  const bgGridPos =
    gridStyle === 'DOT'
      ? `${pan.x}px ${pan.y}px`
      : `${pan.x}px ${pan.y}px, ${pan.x}px ${pan.y}px, ${pan.x}px ${pan.y}px, ${pan.x}px ${pan.y}px`;

  const singleSelected =
    selectedNodeIds.size === 1 ? nodesMap.get(Array.from(selectedNodeIds)[0]) ?? null : null;

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        handleBackgroundPointerDown(e);
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={() => {
        if (rafMoveRef.current !== null) {
          cancelAnimationFrame(rafMoveRef.current);
          rafMoveRef.current = null;
        }
        pendingConnRef.current = null;
        activeStrokeRef.current = [];
        freehandLassoRef.current = [];
        boxRectRef.current = null;
        drawBoxRectRef.current = null;
        erasedIdsRef.current.clear();
        setPendingConn(null);
        setActiveStroke([]);
        setFreehandLasso([]);
        setBoxRect(null);
        setDrawBoxRect(null);
        setGuides([]);
        interactionRef.current = { type: null, startX: 0, startY: 0, startPan: pan };
      }}
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const shapeJson = e.dataTransfer.getData('application/atlasboard-shape');
        if (shapeJson && onDropShape) {
          try {
            onDropShape(JSON.parse(shapeJson), screenToWorld(e.clientX, e.clientY));
            return;
          } catch {
            // ignore
          }
        }
        if (e.dataTransfer.files?.length) {
          onDropFiles(e.dataTransfer.files, screenToWorld(e.clientX, e.clientY));
        }
      }}
      style={{
        backgroundColor: darkTheme ? '#1E1F22' : '#FFFFFF',
        backgroundImage: bgGridImage,
        backgroundSize: bgGridSize,
        backgroundPosition: bgGridPos,
        cursor:
          pendingPlacement
            ? 'crosshair'
            : isSpacePressed || toolMode === 'PAN'
              ? 'grab'
              : toolMode === 'EXPAND'
                ? 'ew-resize'
                : toolMode === 'PAINT_FORMAT'
                  ? 'copy'
                  : toolMode === 'PEN' ||
                      toolMode === 'HIGHLIGHTER' ||
                      toolMode === 'BOX_SELECT' ||
                      toolMode === 'FREEHAND_SELECT' ||
                      toolMode === 'CONNECT' ||
                      toolMode === 'ERASER' ||
                      toolMode === 'COMMENT' ||
                      toolMode === 'LASER'
                    ? 'crosshair'
                    : 'default',
      }}
      className="relative flex-1 w-full h-full overflow-hidden touch-none select-none"
    >
      {/* SVG Vector Overlay for Connectors, Strokes, Guides, Box-Select, Pending Wire */}
      <svg className="absolute inset-0 w-full h-full pointer-events-none">
        <defs>
          <marker id="arrow-head" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="context-stroke" />
          </marker>
        </defs>

        {/* Alignment Guides */}
        {guides.map((g, i) =>
          g.isVertical ? (
            <line
              key={i}
              x1={g.position * zoom + pan.x}
              y1={0}
              x2={g.position * zoom + pan.x}
              y2="100%"
              stroke="#38BDF8"
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
          ) : (
            <line
              key={i}
              x1={0}
              y1={g.position * zoom + pan.y}
              x2="100%"
              y2={g.position * zoom + pan.y}
              stroke="#38BDF8"
              strokeWidth={1.5}
              strokeDasharray="4 4"
            />
          )
        )}

        {/* Connectors (spatially culled for zero lag) */}
        {visibleConnectors.map((c) => {
          const fromNode = nodesMap.get(c.fromNodeId);
          const toNode = nodesMap.get(c.toNodeId);
          if (!fromNode || !toNode) return null;
          const sW = portWorldPosition(fromNode, c.fromPort);
          const eW = portWorldPosition(toNode, c.toPort);
          const sx = sW.x * zoom + pan.x;
          const sy = sW.y * zoom + pan.y;
          const ex = eW.x * zoom + pan.x;
          const ey = eW.y * zoom + pan.y;

          const dimmed = spotlightSet && (!spotlightSet.has(c.fromNodeId) || !spotlightSet.has(c.toNodeId));
          const isSel = selectedConnectorId === c.id;
          const strokeColor = isSel ? '#2888FA' : c.colorHex;
          const { d, mx, my } = computeConnectorPath(sx, sy, c.fromPort, ex, ey, c.toPort, c.style, zoom);

          return (
            <g
              key={c.id}
              opacity={dimmed ? 0.18 : 0.92}
              className="pointer-events-auto cursor-pointer"
              onPointerDown={(e) => {
                if (e.button === 2) return;
                e.stopPropagation();
                onSelectNodes(new Set());
                onSelectConnector(c.id);
              }}
              onDoubleClick={(e) => {
                e.stopPropagation();
                onSelectNodes(new Set());
                onSelectConnector(c.id);
                setEditingConnLabel(c.id);
                setConnLabelDraft(c.label || '');
              }}
            >
              <path d={d} fill="none" stroke="transparent" strokeWidth={14} />
              <path
                d={d}
                fill="none"
                stroke={strokeColor}
                strokeWidth={(isSel ? 3.5 : 2.2) * Math.min(1.4, Math.max(0.6, zoom))}
                strokeLinecap="round"
                markerEnd={c.hasArrowHead ? 'url(#arrow-head)' : undefined}
              />
              {c.label && zoom >= 0.4 && !dimmed && (
                <g transform={`translate(${mx}, ${my})`}>
                  <rect
                    x={-c.label.length * 3.8 - 8}
                    y={-11}
                    width={c.label.length * 7.6 + 16}
                    height={22}
                    rx={6}
                    fill={darkTheme ? '#18191D' : '#FFFFFF'}
                    stroke={strokeColor}
                    strokeWidth={1}
                  />
                  <text
                    textAnchor="middle"
                    dominantBaseline="central"
                    fill={darkTheme ? '#F1F5F9' : '#0F172A'}
                    fontSize={11}
                    fontWeight={600}
                  >
                    {c.label}
                  </text>
                </g>
              )}
            </g>
          );
        })}

        {/* Freehand Strokes (spatially culled) */}
        {visibleStrokes.map((s) => (
          <path
            key={s.id}
            d={smoothStrokePath(s.points, pan, zoom)}
            fill="none"
            stroke={s.colorHex}
            strokeOpacity={s.isHighlighter ? 0.35 : 0.92}
            strokeWidth={s.strokeWidth * zoom}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
        {freehandLasso.length >= 2 && (
          <path
            d={smoothStrokePath(freehandLasso, pan, zoom)}
            fill="rgba(40, 136, 250, 0.1)"
            stroke="#2888FA"
            strokeWidth={2}
            strokeDasharray="5 5"
          />
        )}
        {activeStroke.length >= 2 && (
          <path
            d={smoothStrokePath(activeStroke, pan, zoom)}
            fill="none"
            stroke={penColor}
            strokeOpacity={toolMode === 'HIGHLIGHTER' ? 0.35 : 0.92}
            strokeWidth={(toolMode === 'HIGHLIGHTER' ? penWidth * 3.5 : penWidth) * zoom}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        )}

        {/* Pending Connection Wire Preview */}
        {pendingConn && (() => {
          const sx = pendingConn.startWorld.x * zoom + pan.x;
          const sy = pendingConn.startWorld.y * zoom + pan.y;
          const ex = pendingConn.curWorld.x * zoom + pan.x;
          const ey = pendingConn.curWorld.y * zoom + pan.y;
          const targetPort: PortSide = pendingConn.snapPort ?? ({ TOP: 'BOTTOM', BOTTOM: 'TOP', LEFT: 'RIGHT', RIGHT: 'LEFT' } as Record<PortSide, PortSide>)[pendingConn.fromPort];
          const { d } = computeConnectorPath(sx, sy, pendingConn.fromPort, ex, ey, targetPort, defaultConnectorStyle, zoom);
          return (
            <g>
              <path
                d={d}
                fill="none"
                stroke="#2888FA"
                strokeWidth={2.5}
                strokeDasharray={pendingConn.snapNodeId ? undefined : '6 5'}
                markerEnd="url(#arrow-head)"
              />
              {pendingConn.snapNodeId && (
                <circle cx={ex} cy={ey} r={7} fill="rgba(40,136,250,0.2)" stroke="#2888FA" strokeWidth={2} />
              )}
            </g>
          );
        })()}

        {/* Box Select Marquee */}
        {boxRect && (
          <rect
            x={Math.min(boxRect.x1, boxRect.x2) * zoom + pan.x}
            y={Math.min(boxRect.y1, boxRect.y2) * zoom + pan.y}
            width={Math.abs(boxRect.x2 - boxRect.x1) * zoom}
            height={Math.abs(boxRect.y2 - boxRect.y1) * zoom}
            fill="rgba(56, 189, 248, 0.14)"
            stroke="#38BDF8"
            strokeWidth={2}
          />
        )}
      </svg>

      {/* Positioned Cards (spatially virtualized to viewport for zero-lag at 15+ tabs) */}
      {visibleNodes.map((node) => {
        const backlinksCount = nodeLinks.filter(
          (l) => l.sourceNodeId === node.id || l.targetNodeId === node.id
        ).length;
        return (
          <NodeCard
            key={node.id}
            node={node}
            zoom={zoom}
            pan={pan}
            darkTheme={darkTheme}
            isSelected={selectedNodeIds.has(node.id)}
            isDimmed={spotlightSet !== null && !spotlightSet.has(node.id)}
            backlinksCount={backlinksCount}
            presentationActive={presentationActive}
            votingActive={votingActive}
            connectToolActive={toolMode === 'CONNECT' || Boolean(pendingConn)}
            snapPort={pendingConn?.snapNodeId === node.id ? pendingConn.snapPort : null}
            passThrough={
              Boolean(pendingPlacement) ||
              toolMode === 'COMMENT' ||
              toolMode === 'PEN' ||
              toolMode === 'HIGHLIGHTER' ||
              toolMode === 'ERASER' ||
              toolMode === 'PAN'
            }
            onVoteNode={onVoteNode}
            onSelect={(id, additive) => {
              onCanvasInteract?.();
              onSelectConnector(null);
              if (toolMode === 'PAINT_FORMAT' && onPaintFormatTarget) {
                onPaintFormatTarget(id);
                return;
              }
              if (additive) {
                const next = new Set(selectedNodeIds);
                if (next.has(id)) next.delete(id);
                else next.add(id);
                onSelectNodes(next);
              } else if (!selectedNodeIds.has(id)) {
                onSelectNodes(new Set([id]));
              }
            }}
            onDragStartNode={(id, e) => {
              const activeSet = selectedNodeIds.has(id) ? selectedNodeIds : new Set([id]);
              const origins = new Map<string, { x: number; y: number; w: number; h: number }>();
              for (const n of nodes) {
                if (activeSet.has(n.id) && !n.locked) origins.set(n.id, { x: n.x, y: n.y, w: n.width, h: n.height });
              }
              if (origins.size === 0) return;
              interactionRef.current = {
                type: 'DRAG_NODE',
                startX: e.clientX,
                startY: e.clientY,
                startPan: pan,
                nodeOrigins: origins,
                undoPushed: false,
              };
            }}
            onResizeStartNode={(id, corner, e) => {
              const n = nodesMap.get(id);
              if (!n || n.locked) return;
              const origins = new Map([[id, { x: n.x, y: n.y, w: n.width, h: n.height }]]);
              interactionRef.current = {
                type: 'RESIZE_NODE',
                startX: e.clientX,
                startY: e.clientY,
                startPan: pan,
                targetNodeId: id,
                resizeCorner: corner,
                rotateOrigDeg: n.rotation ?? 0,
                nodeOrigins: origins,
                undoPushed: false,
              };
            }}
            onRotateStartNode={(id, e) => {
              const n = nodesMap.get(id);
              if (!n || n.locked) return;
              const origins = new Map([[id, { x: n.x, y: n.y, w: n.width, h: n.height }]]);
              const world = screenToWorld(e.clientX, e.clientY);
              const cx = n.x + n.width / 2;
              const cy = n.y + n.height / 2;
              interactionRef.current = {
                type: 'ROTATE_NODE',
                startX: e.clientX,
                startY: e.clientY,
                startPan: pan,
                targetNodeId: id,
                rotateStartAngle: Math.atan2(world.y - cy, world.x - cx),
                rotateOrigDeg: n.rotation ?? 0,
                nodeOrigins: origins,
                undoPushed: false,
              };
            }}
            onStartConnect={(fromId, fromPort, startWorld, e) => {
              try {
                containerRef.current?.setPointerCapture(e.pointerId);
              } catch {
                // ignore if synthetic pointer
              }
              interactionRef.current = {
                type: 'CONNECT',
                startX: e.clientX,
                startY: e.clientY,
                startPan: pan,
              };
              const next = {
                fromId,
                fromPort,
                startWorld,
                curWorld: startWorld,
                snapNodeId: null,
                snapPort: null,
              };
              pendingConnRef.current = next;
              setPendingConn(next);
            }}
            onUpdateNode={(u, recordUndo = true) => {
              if (recordUndo) onPushUndo();
              onCommitNodes(nodes.map((n) => (n.id === u.id ? u : n)));
            }}
            onOpenEditor={onOpenEditor}
            onOpenSubBoard={onOpenSubBoard}
            onGridLayoutFrame={onGridLayoutFrame}
            onOpenPdfFullscreen={onOpenPdfFullscreen}
            onSpotlightToggle={onSpotlightToggle}
            onCopyText={onCopyText}
          />
        );
      })}

      {/* Cursor Chat Bubble (Lucidchart '.' Shortcut Mode) */}
      {toolMode === 'CURSOR_CHAT' && hoverWorld && (
        <div
          style={{
            transform: `translate(${hoverWorld.x * zoom + pan.x + 14}px, ${hoverWorld.y * zoom + pan.y + 14}px)`,
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-0 left-0 z-50 rounded-full rounded-tl-none bg-[#2888FA] text-white px-3 py-1 shadow-xl flex items-center gap-1.5"
        >
          <input
            autoFocus
            value={cursorChatText}
            onChange={(e) => setCursorChatText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.preventDefault();
                setCursorChatText('');
                onCancelCommentMode?.();
              }
            }}
            placeholder="Say something nearby..."
            className="bg-transparent text-xs placeholder:text-white/75 outline-none w-40"
          />
        </div>
      )}

      {/* Laser Pointer SVG Overlay (local + remote) */}
      {(laserTrail.length >= 2 || remoteCursors.some((rc) => (rc.laserTrail?.length ?? 0) >= 2)) && (
        <svg className="absolute inset-0 w-full h-full pointer-events-none z-30">
          {laserTrail.length >= 2 && (
            <path
              d={smoothStrokePath(laserTrail, pan, zoom)}
              fill="none"
              stroke="#F43F5E"
              strokeWidth={5}
              strokeLinecap="round"
              strokeOpacity={0.85}
            />
          )}
          {remoteCursors.map(
            (rc) =>
              rc.laserTrail &&
              rc.laserTrail.length >= 2 && (
                <path
                  key={`laser-${rc.clientId}`}
                  d={smoothStrokePath(rc.laserTrail, pan, zoom)}
                  fill="none"
                  stroke={rc.color}
                  strokeWidth={5}
                  strokeLinecap="round"
                  strokeOpacity={0.8}
                />
              ),
          )}
        </svg>
      )}

      {/* Live Placement Selector Cursor + Drag-to-Draw Ghost Outline */}
      {pendingPlacement && (
        <>
          {drawBoxRect ? (() => {
            const minX = Math.min(drawBoxRect.x1, drawBoxRect.x2);
            const minY = Math.min(drawBoxRect.y1, drawBoxRect.y2);
            const absW = Math.max(20, Math.abs(drawBoxRect.x2 - drawBoxRect.x1));
            const absH = Math.max(20, Math.abs(drawBoxRect.y2 - drawBoxRect.y1));
            const sx = minX * zoom + pan.x;
            const sy = minY * zoom + pan.y;
            const pw = absW * zoom;
            const ph = absH * zoom;
            const color = pendingPlacement.partial.stickyFillHex || pendingPlacement.partial.colorHex || '#2888FA';
            const sk = pendingPlacement.partial.type === 'SHAPE' ? pendingPlacement.partial.shapeKind : undefined;

            return (
              <div
                style={{
                  transform: `translate(${sx}px, ${sy}px)`,
                  width: pw,
                  height: ph,
                }}
                className="absolute top-0 left-0 pointer-events-none z-40"
              >
                {sk === 'CIRCLE' ? (
                  <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${absW} ${absH}`}>
                    <ellipse
                      cx={absW / 2}
                      cy={absH / 2}
                      rx={Math.max(2, absW / 2 - 2)}
                      ry={Math.max(2, absH / 2 - 2)}
                      fill={`${color}18`}
                      stroke={color}
                      strokeWidth={2}
                      strokeDasharray="6 4"
                    />
                  </svg>
                ) : sk === 'DIAMOND' ? (
                  <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${absW} ${absH}`}>
                    <polygon
                      points={`${absW / 2},2 ${absW - 2},${absH / 2} ${absW / 2},${absH - 2} 2,${absH / 2}`}
                      fill={`${color}18`}
                      stroke={color}
                      strokeWidth={2}
                      strokeDasharray="6 4"
                    />
                  </svg>
                ) : sk === 'TRIANGLE' ? (
                  <svg className="w-full h-full overflow-visible" viewBox={`0 0 ${absW} ${absH}`}>
                    <polygon
                      points={`${absW / 2},2 ${absW - 2},${absH - 2} 2,${absH - 2}`}
                      fill={`${color}18`}
                      stroke={color}
                      strokeWidth={2}
                      strokeDasharray="6 4"
                    />
                  </svg>
                ) : (
                  <div
                    style={{
                      borderColor: color,
                      backgroundColor: `${color}18`,
                      borderRadius: sk === 'PILL' ? 9999 : sk === 'ROUNDED_RECT' ? 12 : 4,
                    }}
                    className="w-full h-full border-2 border-dashed"
                  />
                )}
                <span className="absolute -bottom-6 right-0 px-1.5 py-0.5 rounded bg-[#282C33] text-white text-[10px] font-mono shadow whitespace-nowrap">
                  {Math.round(absW)} × {Math.round(absH)}
                </span>
              </div>
            );
          })() : hoverWorld ? (
            <div
              style={{
                transform: `translate(${hoverWorld.x * zoom + pan.x + 14}px, ${hoverWorld.y * zoom + pan.y + 14}px)`,
              }}
              className="absolute top-0 left-0 pointer-events-none z-40 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white/95 text-[#282C33] text-[11px] font-semibold shadow-lg border border-[#2888FA]/60 whitespace-nowrap"
            >
              <span className="w-2 h-2 rounded-full bg-[#2888FA]" />
              <span>
                {pendingPlacement.bulkLines?.length
                  ? `Click to place ${pendingPlacement.label}`
                  : `Drag to draw ${pendingPlacement.label}`}
              </span>
            </div>
          ) : null}

          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-3 left-1/2 -translate-x-1/2 z-40 rounded-full bg-[#282C33] text-white px-4 py-1.5 text-xs font-semibold shadow-xl flex items-center gap-3"
          >
            <span>
              {pendingPlacement.bulkLines?.length
                ? `Click anywhere on board to place ${pendingPlacement.label}`
                : `Click & drag on board to draw ${pendingPlacement.label}`}
            </span>
            <button
              onClick={() => onCancelPendingPlacement?.()}
              className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[11px]"
            >
              Cancel (Esc)
            </button>
          </div>
        </>
      )}

      {/* Line Connect Mode Prompt Banner */}
      {toolMode === 'CONNECT' && !presentationActive && !pendingPlacement && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-40 rounded-full bg-[#282C33] text-white px-4 py-1.5 text-xs font-semibold shadow-xl flex items-center gap-3"
        >
          <span>Drag from any shape or edge port to connect</span>
          <button
            onClick={() => onCancelConnectMode?.()}
            className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[11px]"
          >
            Cancel (Esc)
          </button>
        </div>
      )}

      {/* Comment Mode Prompt Banner */}
      {toolMode === 'COMMENT' && !presentationActive && !pendingPlacement && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute top-3 left-1/2 -translate-x-1/2 z-40 rounded-full bg-[#282C33] text-white px-4 py-1.5 text-xs font-semibold shadow-xl flex items-center gap-3"
        >
          <span>{draftCommentPos ? 'Type your comment or cancel' : 'Click anywhere on board to pin a comment'}</span>
          <button
            onClick={() => {
              setDraftCommentPos(null);
              setDraftCommentText('');
              onCancelCommentMode?.();
            }}
            className="px-2 py-0.5 rounded-full bg-white/15 hover:bg-white/25 text-[11px]"
          >
            Cancel (Esc)
          </button>
        </div>
      )}

      {/* Pinned Comments Layer */}
      {!presentationActive &&
        comments.map((cm) => {
          const sx = cm.x * zoom + pan.x;
          const sy = cm.y * zoom + pan.y;
          const isOpen = activeCommentId === cm.id;
          return (
            <div
              key={cm.id}
              style={{ transform: `translate(${sx}px, ${sy}px)` }}
              onPointerDown={(e) => e.stopPropagation()}
              className={`absolute top-0 left-0 ${isOpen ? 'z-50' : 'z-30'}`}
            >
              <button
                onClick={() => setActiveCommentId(isOpen ? null : cm.id)}
                className={`w-7 h-7 -translate-x-1/2 -translate-y-full rounded-full rounded-bl-none shadow-lg border-2 border-white flex items-center justify-center text-white transition-transform hover:scale-110 ${
                  cm.resolved ? 'bg-emerald-500' : 'bg-[#2888FA]'
                }`}
                title={`${cm.authorName}: ${cm.text}`}
              >
                <MessageSquare className="w-3.5 h-3.5" />
              </button>

              {isOpen && (
                <div className={`mt-1 w-64 rounded-xl border shadow-2xl p-3 text-xs z-50 ${
                  darkTheme
                    ? 'bg-[#18191D] border-[#3F424B] text-slate-100'
                    : 'bg-white border-[#DFE3E8] text-[#282C33]'
                }`}>
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="font-bold truncate">{cm.authorName}</span>
                    <div className="flex items-center gap-1">
                      {onToggleResolveComment && (
                        <button
                          onClick={() => onToggleResolveComment(cm.id)}
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold flex items-center gap-0.5 ${
                            cm.resolved
                              ? 'bg-emerald-500/20 text-emerald-500'
                              : darkTheme
                                ? 'bg-slate-800 hover:bg-emerald-950/50 text-slate-200'
                                : 'bg-slate-100 hover:bg-emerald-50 text-slate-700'
                          }`}
                        >
                          <Check className="w-3 h-3" /> {cm.resolved ? 'Resolved' : 'Resolve'}
                        </button>
                      )}
                      {onDeleteComment && (
                        <button
                          onClick={() => {
                            onDeleteComment(cm.id);
                            setActiveCommentId(null);
                          }}
                          className="p-0.5 text-rose-500 hover:bg-rose-500/15 rounded"
                          aria-label="Delete Comment"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        onClick={() => setActiveCommentId(null)}
                        className="p-0.5 text-slate-400 hover:text-slate-600"
                        aria-label="Close Thread"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className={`text-[12px] rounded-lg p-2 border ${
                    darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-[#FAFBFC] border-[#F2F3F5] text-[#282C33]'
                  }`}>
                    {cm.text}
                  </p>
                  {cm.replies.length > 0 && (
                    <div className="mt-2 space-y-1.5 max-h-28 overflow-y-auto">
                      {cm.replies.map((r) => (
                        <div key={r.id} className="pl-2 border-l-2 border-[#2888FA]/40">
                          <span className="font-semibold text-[11px]">{r.authorName}: </span>
                          <span className={`text-[11px] ${darkTheme ? 'text-slate-300' : 'text-[#4B5563]'}`}>{r.text}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  {onReplyComment && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        if (!replyText.trim()) return;
                        onReplyComment(cm.id, replyText.trim());
                        setReplyText('');
                      }}
                      className="mt-2 flex gap-1.5"
                    >
                      <input
                        value={replyText}
                        onChange={(e) => setReplyText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Escape') {
                            e.preventDefault();
                            setActiveCommentId(null);
                          }
                        }}
                        placeholder="Reply..."
                        className={`flex-1 rounded border px-2 py-1 text-[11px] outline-none focus:border-[#2888FA] ${
                          darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'border-[#CED4DB] bg-white text-[#282C33]'
                        }`}
                      />
                      <button type="submit" className="px-2 py-1 rounded bg-[#2888FA] text-white" aria-label="Send Reply">
                        <Send className="w-3 h-3" />
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          );
        })}

      {/* Draft Comment Input Bubble */}
      {draftCommentPos && (
        <div
          style={{
            transform: `translate(${draftCommentPos.x * zoom + pan.x}px, ${draftCommentPos.y * zoom + pan.y}px)`,
          }}
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute top-0 left-0 z-50 w-64 rounded-xl border border-[#2888FA] shadow-2xl p-3 text-xs ${
            darkTheme ? 'bg-[#18191D] text-slate-100' : 'bg-white text-[#282C33]'
          }`}
        >
          <div className="flex items-center justify-between mb-1.5 font-bold">
            <span>New Comment</span>
            <button
              type="button"
              onClick={() => {
                setDraftCommentPos(null);
                setDraftCommentText('');
                onCancelCommentMode?.();
              }}
              aria-label="Close Comment"
            >
              <X className="w-3.5 h-3.5 text-[#6B7280]" />
            </button>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draftCommentText.trim() || !onAddCommentAt) return;
              onAddCommentAt(draftCommentPos, draftCommentText.trim());
              setDraftCommentPos(null);
              setDraftCommentText('');
            }}
            className="flex flex-col gap-2"
          >
            <textarea
              autoFocus
              rows={2}
              value={draftCommentText}
              onChange={(e) => setDraftCommentText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  setDraftCommentPos(null);
                  setDraftCommentText('');
                  onCancelCommentMode?.();
                } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  if (!draftCommentText.trim() || !onAddCommentAt) return;
                  onAddCommentAt(draftCommentPos, draftCommentText.trim());
                  setDraftCommentPos(null);
                  setDraftCommentText('');
                }
              }}
              placeholder="Write feedback or @mention..."
              className={`w-full rounded border p-2 text-xs outline-none focus:border-[#2888FA] resize-none ${
                darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-[#CED4DB] text-[#282C33]'
              }`}
            />
            <div className="flex justify-end gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setDraftCommentPos(null);
                  setDraftCommentText('');
                  onCancelCommentMode?.();
                }}
                className={`px-2.5 py-1 rounded border ${
                  darkTheme ? 'border-[#3F424B] text-slate-200 hover:bg-slate-800' : 'border-[#CED4DB] text-[#282C33] hover:bg-[#F2F3F5]'
                }`}
              >
                Cancel
              </button>
              <button type="submit" className="px-3 py-1 rounded bg-[#2888FA] text-white font-semibold">
                Post
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Live Remote Collaborator Cursors */}
      {showRemoteCursors &&
        remoteCursors.map((rc) => {
          const sx = rc.x * zoom + pan.x;
          const sy = rc.y * zoom + pan.y;
          return (
            <div
              key={rc.clientId}
              style={{ transform: `translate(${sx}px, ${sy}px)` }}
              className="absolute top-0 left-0 pointer-events-none z-40 transition-transform duration-75"
            >
              <svg width="18" height="18" viewBox="0 0 18 18" className="drop-shadow">
                <path
                  d="M2 2 L7 15 L9.5 9.5 L15 7 Z"
                  fill={rc.color}
                  stroke="#FFFFFF"
                  strokeWidth="1.5"
                />
              </svg>
              <div
                style={{ backgroundColor: rc.color }}
                className="ml-3 -mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold text-white shadow whitespace-nowrap"
              >
                {rc.name}
              </div>
            </div>
          );
        })}

      {/* Floating Miro Emoji Reactions */}
      {reactions.map((ev) => (
        <div
          key={ev.id}
          style={{ left: `${ev.xPercent}%`, bottom: '84px' }}
          className="absolute pointer-events-none z-50 flex flex-col items-center animate-bounce"
        >
          <span className="text-3xl drop-shadow-md">{ev.emoji}</span>
          <span className="px-1.5 py-0.5 rounded-full bg-black/75 text-white text-[10px] font-semibold">
            {ev.senderName}
          </span>
        </div>
      ))}

      {/* Contextual Toolbar Directly BELOW ("down of") the Selected Element / Group */}
      {!presentationActive && selectedNodeIds.size > 0 && (() => {
        const selectedArr = nodes.filter((n) => selectedNodeIds.has(n.id));
        if (selectedArr.length === 0) return null;
        const minX = Math.min(...selectedArr.map((n) => n.x));
        const maxX = Math.max(...selectedArr.map((n) => n.x + n.width));
        const maxY = Math.max(...selectedArr.map((n) => n.y + n.height));
        const cw = containerRef.current?.clientWidth ?? 1200;
        const ch = containerRef.current?.clientHeight ?? 720;
        const rawCenterX = ((minX + maxX) / 2) * zoom + pan.x;
        const rawBottomY = maxY * zoom + pan.y + 28;
        const barLeft = Math.max(240, Math.min(cw - 240, rawCenterX));
        const barTop = Math.max(12, Math.min(ch - 64, rawBottomY));
        const openUpward = barTop > ch - 250;
        const dropdownVerticalClass = openUpward ? 'bottom-9' : 'top-9';
        const isSticky = singleSelected?.type === 'NOTE' && !!singleSelected.stickyFillHex;
        const paletteColors = isSticky
          ? [...MIRO_STICKY_PALETTE]
          : CARD_PALETTE.map((c) => c.hex);

        return (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{ left: barLeft, top: barTop, transform: 'translateX(-50%)' }}
            className={`absolute z-40 rounded-xl border px-2.5 py-1.5 shadow-2xl backdrop-blur-md flex flex-wrap items-center justify-center gap-1.5 text-xs whitespace-normal max-w-[92vw] ${
              darkTheme
                ? 'bg-[#18191D]/95 border-[#3F424B] text-slate-100'
                : 'bg-white/95 border-[#DFE3E8] text-[#282C33]'
            }`}
          >
            {selectedArr.length >= 2 ? (
              <>
                <span className="text-[11px] font-bold text-[#FA7811] px-1">
                  {selectedArr.length} selected:
                </span>
                <ToolTooltip label="Transform to Mind Map" shortcut="Alt+1">
                  <button
                    onClick={() => onTransformSelected('MIND_MAP')}
                    className="px-2 py-1 rounded-lg bg-amber-500/15 text-[#B45309] hover:bg-amber-500/25 font-semibold"
                  >
                    → Mind Map
                  </button>
                </ToolTooltip>
                <ToolTooltip label="Transform to Flowchart" shortcut="Alt+2">
                  <button
                    onClick={() => onTransformSelected('FLOWCHART')}
                    className="px-2 py-1 rounded-lg bg-sky-500/15 text-[#1071E5] hover:bg-sky-500/25 font-semibold"
                  >
                    → Flowchart
                  </button>
                </ToolTooltip>
                <ToolTooltip label="Transform to Slides" shortcut="Alt+3">
                  <button
                    onClick={() => onTransformSelected('PRESENTATION')}
                    className="px-2 py-1 rounded-lg bg-violet-500/15 text-[#635DFF] hover:bg-violet-500/25 font-semibold"
                  >
                    → Slides
                  </button>
                </ToolTooltip>
                <ToolTooltip label="Align Horizontal" shortcut="Shift+A">
                  <button onClick={onAlignSelected} className="px-2 py-1 rounded-lg hover:bg-slate-500/15 flex items-center gap-1">
                    <AlignHorizontalJustifyCenter className="w-3.5 h-3.5" /> Align
                  </button>
                </ToolTooltip>
                <ToolTooltip label="Duplicate" shortcut="Ctrl+D">
                  <button onClick={onDuplicateSelected} className="p-1.5 rounded-lg hover:bg-slate-500/15" aria-label="Duplicate">
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </ToolTooltip>
                <ToolTooltip label="Delete" shortcut="Del">
                  <button onClick={onDeleteSelected} className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-500" aria-label="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </ToolTooltip>
              </>
            ) : singleSelected && (
              <>
                {/* CODE BOX SETTINGS */}
                {singleSelected.type === 'CODE' && (
                  <>
                    <ToolTooltip label="Code Language">
                      <select
                        value={singleSelected.codeLanguage}
                        onChange={(e) => {
                          if (onUpdateSingleNode) {
                            onUpdateSingleNode({ ...singleSelected, codeLanguage: e.target.value, updatedAt: Date.now() }, true);
                          }
                        }}
                        className="rounded border border-slate-400/35 bg-transparent px-1.5 py-0.5 text-[11px] font-semibold outline-none"
                        aria-label="Code Language"
                      >
                        {SUPPORTED_CODE_LANGUAGES.map((lang) => (
                          <option key={lang} value={lang} className="text-slate-900">
                            {lang.toUpperCase()}
                          </option>
                        ))}
                      </select>
                    </ToolTooltip>
                    <ToolTooltip label="Copy Code" shortcut="Ctrl+C">
                      <button
                        onClick={() => onCopyText(singleSelected.content)}
                        className="px-2 py-1 rounded-lg hover:bg-slate-500/15 flex items-center gap-1"
                      >
                        <Copy className="w-3.5 h-3.5" /> Copy
                      </button>
                    </ToolTooltip>
                    <ToolTooltip label="Edit Code" shortcut="Enter">
                      <button
                        onClick={() => onOpenEditor(singleSelected.id)}
                        className="px-2 py-1 rounded-lg hover:bg-slate-500/15 flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Edit
                      </button>
                    </ToolTooltip>
                  </>
                )}

                {/* TEXT BOX SETTINGS (Lucidchart image10.png style) */}
                {singleSelected.type === 'TEXT' && onAdjustSelectedFontSize && onToggleSelectedBold && (
                  <>
                    <GripVertical className="w-3.5 h-3.5 text-[#9CA3AF]" />
                    <span className="px-1.5 py-0.5 font-bold border-b-2 border-[#282C33]">A</span>
                    <ToolTooltip label="Font Family">
                      <select
                        value={singleSelected.fontFamily || 'Inter, sans-serif'}
                        onChange={(e) =>
                          onUpdateSingleNode?.({ ...singleSelected, fontFamily: e.target.value, updatedAt: Date.now() }, true)
                        }
                        className="rounded border border-slate-300/60 bg-transparent px-1.5 py-0.5 text-[11px] font-medium outline-none"
                      >
                        <option value="Inter, sans-serif" className="text-slate-900">Inter</option>
                        <option value="Georgia, serif" className="text-slate-900">Georgia</option>
                        <option value="'JetBrains Mono', monospace" className="text-slate-900">Mono</option>
                        <option value="system-ui, sans-serif" className="text-slate-900">System</option>
                      </select>
                    </ToolTooltip>
                    <ToolTooltip label="Font Size" shortcut="[ / ]">
                      <select
                        value={singleSelected.fontSize ?? 14}
                        onChange={(e) =>
                          onUpdateSingleNode?.({ ...singleSelected, fontSize: Number(e.target.value), updatedAt: Date.now() }, true)
                        }
                        className="rounded border border-slate-300/60 bg-transparent px-1.5 py-0.5 text-[11px] font-medium outline-none"
                      >
                        {[10, 12, 14, 16, 18, 20, 24, 28, 36].map((pt) => (
                          <option key={pt} value={pt} className="text-slate-900">{pt}pt</option>
                        ))}
                      </select>
                    </ToolTooltip>
                    <ToolTooltip label="Smaller Text" shortcut="[">
                      <button onClick={() => onAdjustSelectedFontSize(-2)} className="px-1.5 py-1 rounded-lg hover:bg-slate-500/15 font-semibold">
                        A-
                      </button>
                    </ToolTooltip>
                    <ToolTooltip label="Larger Text" shortcut="]">
                      <button onClick={() => onAdjustSelectedFontSize(2)} className="px-1.5 py-1 rounded-lg hover:bg-slate-500/15 font-semibold">
                        A+
                      </button>
                    </ToolTooltip>
                    <ToolTooltip label="Bold" shortcut="Ctrl+B">
                      <button
                        onClick={onToggleSelectedBold}
                        className={`px-2 py-1 rounded-lg hover:bg-slate-500/15 font-bold ${
                          singleSelected.fontWeight === 'bold' ? 'bg-slate-500/15' : ''
                        }`}
                      >
                        B
                      </button>
                    </ToolTooltip>
                    <ToolTooltip label="Text Alignment">
                      <button
                        onClick={() => {
                          const order: Array<'left' | 'center' | 'right'> = ['left', 'center', 'right'];
                          const next = order[(order.indexOf(singleSelected.textAlign || 'left') + 1) % order.length];
                          onUpdateSingleNode?.({ ...singleSelected, textAlign: next, updatedAt: Date.now() }, true);
                        }}
                        className="p-1.5 rounded-lg hover:bg-slate-500/15"
                        aria-label="Text Alignment"
                      >
                        {singleSelected.textAlign === 'center' ? (
                          <AlignCenter className="w-3.5 h-3.5" />
                        ) : singleSelected.textAlign === 'right' ? (
                          <AlignRight className="w-3.5 h-3.5" />
                        ) : (
                          <AlignLeft className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </ToolTooltip>
                  </>
                )}

                {/* SHAPE SETTINGS (Lucidchart image9.png style) */}
                {singleSelected.type === 'SHAPE' && (
                  <>
                    <div className="relative">
                      <ToolTooltip label="Swap Shape" disabled={showShapePicker}>
                        <button
                          onClick={() => {
                            if (singleSelected.locked) return;
                            setShowShapePicker((v) => !v);
                            setShowSelectionColors(false);
                            setShowBorderMenu(false);
                          }}
                          disabled={singleSelected.locked}
                          className="px-2 py-1 rounded-lg hover:bg-slate-500/15 font-medium whitespace-nowrap disabled:opacity-40"
                        >
                          Shape ⇄
                        </button>
                      </ToolTooltip>
                      {showShapePicker && (
                        <div className={`absolute ${dropdownVerticalClass} left-0 z-50 w-52 rounded-xl border shadow-2xl p-2 grid grid-cols-4 gap-1 ${
                          darkTheme ? 'bg-[#18191D] text-slate-100 border-[#3F424B]' : 'bg-white text-[#282C33] border-[#DFE3E8]'
                        }`}>
                          {([
                            ['RECTANGLE', '▭'],
                            ['ROUNDED_RECT', '▢'],
                            ['CIRCLE', '○'],
                            ['DIAMOND', '◇'],
                            ['TRIANGLE', '△'],
                            ['PILL', '⬭'],
                            ['CLOUD', '☁'],
                            ['STAR', '☆'],
                            ['RIGHT_ARROW', '⇨'],
                            ['PARALLELOGRAM', '▱'],
                            ['HEXAGON', '⬡'],
                            ['DATABASE', '⛁'],
                          ] as [ShapeKind, string][]).map(([sk, glyph]) => (
                            <button
                              key={sk}
                              onClick={() => {
                                if (onUpdateSingleNode) {
                                  onUpdateSingleNode({ ...singleSelected, shapeKind: sk, updatedAt: Date.now() }, true);
                                }
                                setShowShapePicker(false);
                              }}
                              aria-label={sk.replace(/_/g, ' ')}
                              title={sk.replace(/_/g, ' ')}
                              className={`py-1.5 rounded-lg text-base ${
                                singleSelected.shapeKind === sk
                                  ? 'bg-[#FFF7ED] text-[#AB4200]'
                                  : darkTheme
                                    ? 'hover:bg-slate-800'
                                    : 'hover:bg-[#FFF7ED]'
                              }`}
                            >
                              {glyph}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="relative">
                      <ToolTooltip label="Border Line Style" disabled={showBorderMenu}>
                        <button
                          onClick={() => {
                            if (singleSelected.locked) return;
                            setShowBorderMenu((v) => !v);
                            setShowShapePicker(false);
                            setShowSelectionColors(false);
                          }}
                          disabled={singleSelected.locked}
                          className="px-1.5 py-1 rounded-lg hover:bg-slate-500/15 font-semibold disabled:opacity-40"
                          aria-label="Border Line Style"
                        >
                          ○
                        </button>
                      </ToolTooltip>
                      {showBorderMenu && (
                        <div className={`absolute ${dropdownVerticalClass} left-0 z-50 w-32 rounded-xl border shadow-2xl p-1.5 flex flex-col gap-0.5 text-xs ${
                          darkTheme ? 'bg-[#18191D] text-slate-100 border-[#3F424B]' : 'bg-white text-[#282C33] border-[#DFE3E8]'
                        }`}>
                          {(['solid', 'dashed', 'dotted', 'none'] as const).map((bs) => (
                            <button
                              key={bs}
                              onClick={() => {
                                onUpdateSingleNode?.({ ...singleSelected, borderStyle: bs, updatedAt: Date.now() }, true);
                                setShowBorderMenu(false);
                              }}
                              className={`w-full px-2 py-1 rounded text-left capitalize ${
                                darkTheme ? 'hover:bg-slate-800' : 'hover:bg-[#FAFBFC]'
                              } ${
                                (singleSelected.borderStyle || 'solid') === bs ? 'font-bold text-[#2888FA]' : ''
                              }`}
                            >
                              {bs}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    {onAdjustSelectedFontSize && (
                      <>
                        <ToolTooltip label="Smaller Text" shortcut="[">
                          <button onClick={() => onAdjustSelectedFontSize(-2)} className="px-1.5 py-1 rounded-lg hover:bg-slate-500/15 font-semibold">
                            A-
                          </button>
                        </ToolTooltip>
                        <ToolTooltip label="Larger Text" shortcut="]">
                          <button onClick={() => onAdjustSelectedFontSize(2)} className="px-1.5 py-1 rounded-lg hover:bg-slate-500/15 font-semibold">
                            A+
                          </button>
                        </ToolTooltip>
                      </>
                    )}
                    <ToolTooltip label={singleSelected.locked ? 'Unlock Shape' : 'Lock Shape'}>
                      <button
                        onClick={() =>
                          onUpdateSingleNode?.({ ...singleSelected, locked: !singleSelected.locked, updatedAt: Date.now() }, true)
                        }
                        className={`p-1.5 rounded-lg hover:bg-slate-500/15 ${singleSelected.locked ? 'text-[#FA7811]' : ''}`}
                        aria-label="Lock"
                      >
                        {singleSelected.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
                      </button>
                    </ToolTooltip>
                  </>
                )}

                {/* STICKY NOTE SETTINGS */}
                {isSticky && onAdjustSelectedFontSize && (
                  <>
                    <ToolTooltip label="Smaller Text" shortcut="[">
                      <button onClick={() => onAdjustSelectedFontSize(-2)} className="px-1.5 py-1 rounded-lg hover:bg-slate-500/15 font-semibold">
                        A-
                      </button>
                    </ToolTooltip>
                    <ToolTooltip label="Larger Text" shortcut="]">
                      <button onClick={() => onAdjustSelectedFontSize(2)} className="px-1.5 py-1 rounded-lg hover:bg-slate-500/15 font-semibold">
                        A+
                      </button>
                    </ToolTooltip>
                  </>
                )}

                {/* NOTE / IMAGE / VOICE EDIT BUTTON */}
                {(singleSelected.type === 'NOTE' && !isSticky) || singleSelected.type === 'IMAGE' || singleSelected.type === 'VOICE' ? (
                  <ToolTooltip label="Edit Card" shortcut="Enter">
                    <button
                      onClick={() => onOpenEditor(singleSelected.id)}
                      className="px-2 py-1 rounded-lg hover:bg-slate-500/15 flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                  </ToolTooltip>
                ) : null}

                {/* PDF PAGE SETTINGS */}
                {singleSelected.type === 'PDF' && (
                  <>
                    <ToolTooltip label="Previous Page" shortcut="[">
                      <button
                        onClick={() => {
                          if (onUpdateSingleNode && singleSelected.pdfPage > 0) {
                            onUpdateSingleNode({ ...singleSelected, pdfPage: singleSelected.pdfPage - 1 }, false);
                          }
                        }}
                        className="p-1 rounded hover:bg-slate-500/15"
                        aria-label="Previous Page"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                    </ToolTooltip>
                    <span className="text-[11px] font-semibold px-1">
                      {singleSelected.pdfPage + 1}/{Math.max(1, singleSelected.pdfPageCount)}
                    </span>
                    <ToolTooltip label="Next Page" shortcut="]">
                      <button
                        onClick={() => {
                          if (onUpdateSingleNode && singleSelected.pdfPage + 1 < singleSelected.pdfPageCount) {
                            onUpdateSingleNode({ ...singleSelected, pdfPage: singleSelected.pdfPage + 1 }, false);
                          }
                        }}
                        className="p-1 rounded hover:bg-slate-500/15"
                        aria-label="Next Page"
                      >
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    </ToolTooltip>
                    <ToolTooltip label="Read Fullscreen" shortcut="Enter">
                      <button
                        onClick={() => onOpenPdfFullscreen(singleSelected.id)}
                        className="px-2 py-1 rounded-lg hover:bg-slate-500/15 flex items-center gap-1"
                      >
                        <Maximize2 className="w-3.5 h-3.5" /> Read
                      </button>
                    </ToolTooltip>
                  </>
                )}

                {/* FRAME SETTINGS */}
                {singleSelected.type === 'FRAME' && (
                  <>
                    <ToolTooltip label="Open Sub-Board" shortcut="Enter">
                      <button
                        onClick={() => onOpenSubBoard(singleSelected)}
                        className="px-2 py-1 rounded-lg bg-[#2888FA]/15 text-[#1071E5] hover:bg-[#2888FA]/25 font-semibold flex items-center gap-1"
                      >
                        <FolderOpen className="w-3.5 h-3.5" /> Open
                      </button>
                    </ToolTooltip>
                    <ToolTooltip label="Rename Frame" shortcut="F2">
                      <button
                        onClick={() => onOpenEditor(singleSelected.id)}
                        className="px-2 py-1 rounded-lg hover:bg-slate-500/15 flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" /> Rename
                      </button>
                    </ToolTooltip>
                  </>
                )}

                {/* COLOR PICKER FOR ALL COLORABLE NODES */}
                {singleSelected.type !== 'PDF' && onChangeSelectedColor && (
                  <div className="relative">
                    <ToolTooltip label="Color" shortcut="Alt+K" disabled={showSelectionColors}>
                      <button
                        onClick={() => {
                          if (singleSelected.locked) return;
                          setShowSelectionColors((v) => !v);
                          setShowShapePicker(false);
                          setShowBorderMenu(false);
                        }}
                        disabled={singleSelected.locked}
                        className="px-2 py-1 rounded-lg hover:bg-slate-500/15 flex items-center gap-1 disabled:opacity-40"
                        aria-label="Color"
                      >
                        <span
                          style={{
                            backgroundColor:
                              singleSelected.stickyFillHex ||
                              singleSelected.fillHex ||
                              singleSelected.borderColorHex ||
                              singleSelected.colorHex,
                          }}
                          className="w-3.5 h-3.5 rounded-full border border-black/20"
                        />
                      </button>
                    </ToolTooltip>
                    {showSelectionColors && (
                      <div className={`absolute ${dropdownVerticalClass} left-0 z-50 w-48 rounded-xl border shadow-2xl p-2 grid grid-cols-6 gap-1.5 ${
                        darkTheme ? 'bg-[#18191D] text-slate-100 border-[#3F424B]' : 'bg-white text-[#282C33] border-[#DFE3E8]'
                      }`}>
                        {paletteColors.slice(0, 18).map((hex) => (
                          <button
                            key={hex}
                            onClick={() => {
                              onChangeSelectedColor(hex);
                              setShowSelectionColors(false);
                            }}
                            style={{ backgroundColor: hex }}
                            aria-label={`Color ${hex}`}
                            className="w-6 h-6 rounded-md border border-black/15 hover:scale-110 transition-transform"
                          />
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <ToolTooltip label="Cross-Board Link" shortcut="Ctrl+K">
                  <button onClick={() => onOpenLinkPicker(singleSelected.id)} className="p-1.5 rounded-lg hover:bg-slate-500/15" aria-label="Cross-Board Link">
                    <Link2 className="w-3.5 h-3.5" />
                  </button>
                </ToolTooltip>
                <ToolTooltip label="Spotlight" shortcut="Shift+S">
                  <button
                    onClick={() => onSpotlightToggle(singleSelected.id)}
                    className={`p-1.5 rounded-lg hover:bg-slate-500/15 ${spotlightNodeId === singleSelected.id ? 'text-[#FA7811]' : ''}`}
                    aria-label="Spotlight"
                  >
                    <Focus className="w-3.5 h-3.5" />
                  </button>
                </ToolTooltip>
                <ToolTooltip label="Duplicate" shortcut="Ctrl+D">
                  <button onClick={onDuplicateSelected} className="p-1.5 rounded-lg hover:bg-slate-500/15" aria-label="Duplicate">
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                </ToolTooltip>
                <ToolTooltip label="Delete" shortcut="Del">
                  <button onClick={onDeleteSelected} className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-500" aria-label="Delete">
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </ToolTooltip>
              </>
            )}
          </div>
        );
      })()}

      {/* Inline Contextual Toolbar BELOW Selected Connector (SVG Shapes Instead of Names) */}
      {!presentationActive && selectedConnectorId && (() => {
        const conn = connectors.find((c) => c.id === selectedConnectorId);
        if (!conn) return null;
        const fNode = nodesMap.get(conn.fromNodeId);
        const tNode = nodesMap.get(conn.toNodeId);
        if (!fNode || !tNode) return null;
        const sW = portWorldPosition(fNode, conn.fromPort);
        const eW = portWorldPosition(tNode, conn.toPort);
        const mx = ((sW.x + eW.x) / 2) * zoom + pan.x;
        const my = ((sW.y + eW.y) / 2) * zoom + pan.y + 18;
        const cw = containerRef.current?.clientWidth ?? 1200;
        const ch = containerRef.current?.clientHeight ?? 720;

        return (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            style={{
              left: Math.max(220, Math.min(cw - 220, mx)),
              top: Math.max(12, Math.min(ch - 56, my)),
              transform: 'translateX(-50%)',
            }}
            className={`absolute z-40 rounded-xl border px-2 py-1 shadow-2xl flex flex-wrap items-center justify-center gap-1 text-xs max-w-[92vw] ${
              darkTheme ? 'border-[#3F424B] bg-[#18191D] text-slate-100' : 'border-[#DFE3E8] bg-white text-[#282C33]'
            }`}
          >
            {(['STRAIGHT', 'ORTHOGONAL', 'BEZIER', 'CYCLICAL', 'SKETCH'] as ConnectorStyle[]).map((st) => (
              <ToolTooltip key={st} label="Line Shape" shortcut="A">
                <button
                  onClick={() => onUpdateConnector?.({ ...conn, style: st })}
                  className={`p-1 rounded-lg ${
                    conn.style === st
                      ? 'bg-[#FFF7ED] text-[#AB4200]'
                      : darkTheme
                        ? 'hover:bg-slate-800 text-slate-200'
                        : 'hover:bg-[#F2F3F5] text-[#282C33]'
                  }`}
                  aria-label="Change Line Shape"
                >
                  <ConnectorLineShapeIcon style={st} className="w-7 h-4" />
                </button>
              </ToolTooltip>
            ))}
            <div className={`w-px h-4 mx-0.5 ${darkTheme ? 'bg-slate-700' : 'bg-slate-300'}`} />
            {editingConnLabel === conn.id ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onUpdateConnector?.({ ...conn, label: connLabelDraft.trim() });
                  setEditingConnLabel(null);
                }}
                className="flex items-center gap-1"
              >
                <input
                  autoFocus
                  value={connLabelDraft}
                  onChange={(e) => setConnLabelDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      setEditingConnLabel(null);
                    }
                  }}
                  placeholder="Label..."
                  className={`w-24 rounded border px-1.5 py-0.5 text-[11px] outline-none focus:border-[#2888FA] ${
                    darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-[#CED4DB] text-[#282C33]'
                  }`}
                />
                <button type="submit" className="px-1.5 py-0.5 rounded bg-[#2888FA] text-white text-[10px] font-semibold">
                  Save
                </button>
              </form>
            ) : (
              <ToolTooltip label={conn.label ? 'Edit Label' : 'Add Label'}>
                <button
                  onClick={() => {
                    setEditingConnLabel(conn.id);
                    setConnLabelDraft(conn.label || '');
                  }}
                  className={`px-2 py-1 rounded-lg text-[11px] font-medium flex items-center gap-1 ${
                    darkTheme ? 'hover:bg-slate-800' : 'hover:bg-[#F2F3F5]'
                  }`}
                >
                  <Edit3 className="w-3 h-3" /> {conn.label ? conn.label : 'Label'}
                </button>
              </ToolTooltip>
            )}
            <ToolTooltip label="Toggle Arrowhead" shortcut="Shift+W">
              <button
                onClick={() => onUpdateConnector?.({ ...conn, hasArrowHead: !conn.hasArrowHead })}
                className={`px-2 py-1 rounded-lg font-semibold ${
                  conn.hasArrowHead
                    ? 'bg-[#282C33] text-white'
                    : darkTheme
                      ? 'hover:bg-slate-800'
                      : 'hover:bg-[#F2F3F5]'
                }`}
              >
                →
              </button>
            </ToolTooltip>
            {CARD_PALETTE.slice(0, 4).map((c) => (
              <ToolTooltip key={c.hex} label={c.name}>
                <button
                  onClick={() => onUpdateConnector?.({ ...conn, colorHex: c.hex })}
                  style={{ backgroundColor: c.hex }}
                  className="w-4 h-4 rounded-full border border-black/15"
                  aria-label={c.name}
                />
              </ToolTooltip>
            ))}
            <ToolTooltip label="Delete Connector" shortcut="Del">
              <button
                onClick={() => onDeleteConnector?.(conn.id)}
                className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-500"
                aria-label="Delete Connector"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </ToolTooltip>
          </div>
        );
      })()}

      {/* Presentation Mode Overlay */}
      {presentationActive && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 rounded-full border border-sky-400 bg-[#18191D]/95 text-slate-100 px-4 py-2 shadow-2xl flex items-center gap-3"
        >
          <ToolTooltip label="Previous Slide" shortcut="←">
            <button
              onClick={() => onStepPresentation(-1)}
              disabled={presentationIndex <= 0}
              className="p-1.5 rounded-full hover:bg-slate-700 disabled:opacity-30"
              aria-label="Previous Slide"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </ToolTooltip>
          <span className="text-xs font-bold">
            Slide {presentationIndex + 1} / {Math.max(1, presentationTotal)}
          </span>
          <ToolTooltip label="Next Slide" shortcut="→">
            <button
              onClick={() => onStepPresentation(1)}
              disabled={presentationIndex >= presentationTotal - 1}
              className="p-1.5 rounded-full hover:bg-slate-700 disabled:opacity-30"
              aria-label="Next Slide"
            >
              <ArrowRight className="w-4 h-4" />
            </button>
          </ToolTooltip>
          <ToolTooltip label="Exit Presentation" shortcut="Esc">
            <button
              onClick={onExitPresentation}
              className="px-3 py-1 rounded-full bg-sky-500 text-slate-950 font-bold text-xs hover:bg-sky-400"
            >
              Exit Present
            </button>
          </ToolTooltip>
        </div>
      )}
    </div>
  );
};

function smoothStrokePath(points: StrokePoint[], pan: { x: number; y: number }, zoom: number): string {
  if (points.length < 2) return '';
  const x0 = points[0].x * zoom + pan.x;
  const y0 = points[0].y * zoom + pan.y;
  let d = `M ${x0} ${y0}`;
  for (let i = 1; i < points.length - 1; i++) {
    const px = points[i].x * zoom + pan.x;
    const py = points[i].y * zoom + pan.y;
    const nx = points[i + 1].x * zoom + pan.x;
    const ny = points[i + 1].y * zoom + pan.y;
    d += ` Q ${px} ${py}, ${(px + nx) / 2} ${(py + ny) / 2}`;
  }
  const last = points[points.length - 1];
  d += ` L ${last.x * zoom + pan.x} ${last.y * zoom + pan.y}`;
  return d;
}
