import React, { useMemo, useRef, useState } from 'react';
import {
  AlignHorizontalJustifyCenter,
  ArrowLeft,
  ArrowRight,
  Copy,
  Edit3,
  Focus,
  Link2,
  Map as MapIcon,
  Maximize,
  Minus,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  AlignmentGuide,
  BoardConnector,
  CanvasNode,
  CanvasToolMode,
  FreehandStroke,
  NodeLink,
  PortSide,
  StrokePoint,
  TransformKind,
} from '../types';
import { portWorldPosition } from '../utils/transformEngine';
import { NodeCard } from './NodeCard';

interface InfiniteCanvasProps {
  nodes: CanvasNode[];
  connectors: BoardConnector[];
  strokes: FreehandStroke[];
  nodeLinks: NodeLink[];
  pan: { x: number; y: number };
  zoom: number;
  darkTheme: boolean;
  toolMode: CanvasToolMode;
  penColor: string;
  penWidth: number;
  snapToGrid: boolean;
  selectedNodeIds: Set<string>;
  selectedConnectorId: string | null;
  spotlightNodeId: string | null;
  isSpacePressed: boolean;
  aiActive: boolean;
  presentationActive: boolean;
  presentationIndex: number;
  presentationTotal: number;
  onChangePanZoom: (pan: { x: number; y: number }, zoom: number) => void;
  onCommitViewport: () => void;
  onSelectNodes: (ids: Set<string>) => void;
  onSelectConnector: (id: string | null) => void;
  onMoveNodes: (updater: (prev: CanvasNode[]) => CanvasNode[]) => void;
  onPushUndo: () => void;
  onCommitNodes: (nodes: CanvasNode[]) => void;
  onAddConnector: (fromId: string, fromPort: PortSide, toId: string, toPort: PortSide) => void;
  onAddStroke: (points: StrokePoint[], isHighlighter: boolean) => void;
  onOpenEditor: (id: string) => void;
  onOpenSubBoard: (node: CanvasNode) => void;
  onOpenPdfFullscreen: (id: string) => void;
  onSpotlightToggle: (id: string) => void;
  onOpenLinkPicker: (id: string) => void;
  onDuplicateSelected: () => void;
  onAlignSelected: () => void;
  onDeleteSelected: () => void;
  onTransformSelected: (kind: TransformKind) => void;
  onAiSummarize: () => void;
  onAiExpand: (node: CanvasNode) => void;
  onAiCodeAction: (node: CanvasNode, refactor: boolean) => void;
  onCopyText: (text: string) => void;
  onFitToScreen: () => void;
  onResetZoom: () => void;
  onStepPresentation: (delta: number) => void;
  onExitPresentation: () => void;
  onDropFiles: (files: FileList, worldPos: { x: number; y: number }) => void;
  onDropShape?: (shapeData: { type: string; shapeKind?: string; title?: string }, worldPos: { x: number; y: number }) => void;
  onQuickCreateConnected?: (fromId: string, fromPort: PortSide, worldPos: { x: number; y: number }) => void;
  onBringToFront?: (ids: Set<string>) => void;
  onSendToBack?: (ids: Set<string>) => void;
  onToggleLock?: (ids: Set<string>) => void;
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
  penColor,
  penWidth,
  snapToGrid,
  selectedNodeIds,
  selectedConnectorId,
  spotlightNodeId,
  isSpacePressed,
  aiActive,
  presentationActive,
  presentationIndex,
  presentationTotal,
  onChangePanZoom,
  onCommitViewport,
  onSelectNodes,
  onSelectConnector,
  onMoveNodes,
  onPushUndo,
  onCommitNodes,
  onAddConnector,
  onAddStroke,
  onOpenEditor,
  onOpenSubBoard,
  onOpenPdfFullscreen,
  onSpotlightToggle,
  onOpenLinkPicker,
  onDuplicateSelected,
  onAlignSelected,
  onDeleteSelected,
  onTransformSelected,
  onAiSummarize,
  onAiExpand,
  onAiCodeAction,
  onCopyText,
  onFitToScreen,
  onResetZoom,
  onStepPresentation,
  onExitPresentation,
  onDropFiles,
  onDropShape,
  onQuickCreateConnected,
  onBringToFront,
  onSendToBack,
  onToggleLock,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [showMinimap, setShowMinimap] = useState(true);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; nodeId?: string } | null>(null);
  const [guides, setGuides] = useState<AlignmentGuide[]>([]);
  const [boxRect, setBoxRect] = useState<{ x1: number; y1: number; x2: number; y2: number } | null>(null);
  const [activeStroke, setActiveStroke] = useState<StrokePoint[]>([]);
  const [pendingConn, setPendingConn] = useState<{
    fromId: string;
    fromPort: PortSide;
    startWorld: { x: number; y: number };
    curWorld: { x: number; y: number };
  } | null>(null);

  const interactionRef = useRef<{
    type: 'PAN' | 'DRAG_NODE' | 'RESIZE_NODE' | 'BOX_SELECT' | 'STROKE' | 'CONNECT' | null;
    startX: number;
    startY: number;
    startPan: { x: number; y: number };
    targetNodeId?: string;
    nodeOrigins?: Map<string, { x: number; y: number; w: number; h: number }>;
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

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.1 : 0.9;
    const newZoom = Math.min(5, Math.max(0.05, zoom * factor));
    const wx = (lx - pan.x) / zoom;
    const wy = (ly - pan.y) / zoom;
    onChangePanZoom({ x: lx - wx * newZoom, y: ly - wy * newZoom }, newZoom);
  };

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
    onSelectConnector(null);

    const world = screenToWorld(e.clientX, e.clientY);

    if (isSpacePressed || e.button === 1 || toolMode === 'PAN') {
      interactionRef.current = { type: 'PAN', startX: e.clientX, startY: e.clientY, startPan: pan };
      return;
    }
    if (toolMode === 'BOX_SELECT') {
      interactionRef.current = { type: 'BOX_SELECT', startX: world.x, startY: world.y, startPan: pan };
      setBoxRect({ x1: world.x, y1: world.y, x2: world.x, y2: world.y });
      return;
    }
    if (toolMode === 'PEN' || toolMode === 'HIGHLIGHTER') {
      interactionRef.current = { type: 'STROKE', startX: world.x, startY: world.y, startPan: pan };
      setActiveStroke([{ x: world.x, y: world.y }]);
      return;
    }

    // Default SELECT background drag pans smoothly; single click clears selection
    onSelectNodes(new Set());
    interactionRef.current = { type: 'PAN', startX: e.clientX, startY: e.clientY, startPan: pan };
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

    const st = interactionRef.current;
    if (!st.type) return;

    if (st.type === 'PAN') {
      const dx = e.clientX - st.startX;
      const dy = e.clientY - st.startY;
      onChangePanZoom({ x: st.startPan.x + dx, y: st.startPan.y + dy }, zoom);
      return;
    }

    const world = screenToWorld(e.clientX, e.clientY);

    if (st.type === 'BOX_SELECT') {
      setBoxRect({ x1: st.startX, y1: st.startY, x2: world.x, y2: world.y });
      return;
    }

    if (st.type === 'STROKE') {
      setActiveStroke((prev) => [...prev, { x: world.x, y: world.y }]);
      return;
    }

    if (st.type === 'CONNECT') {
      setPendingConn((prev) => (prev ? { ...prev, curWorld: world } : null));
      return;
    }

    if (st.type === 'DRAG_NODE' && st.nodeOrigins) {
      const dxWorld = (e.clientX - st.startX) / zoom;
      const dyWorld = (e.clientY - st.startY) / zoom;
      if (!st.undoPushed && (Math.abs(dxWorld) > 1 || Math.abs(dyWorld) > 1)) {
        onPushUndo();
        st.undoPushed = true;
      }

      let adjDx = dxWorld;
      let adjDy = dyWorld;
      const nextGuides: AlignmentGuide[] = [];

      if (st.nodeOrigins.size === 1) {
        const [movingId, orig] = Array.from(st.nodeOrigins.entries())[0];
        const mLeft = orig.x + dxWorld;
        const mCx = mLeft + orig.w / 2;
        const mTop = orig.y + dyWorld;
        const mCy = mTop + orig.h / 2;
        for (const o of nodes) {
          if (o.id === movingId) continue;
          const oCx = o.x + o.width / 2;
          const oCy = o.y + o.height / 2;
          if (Math.abs(mLeft - o.x) < 8) {
            adjDx = o.x - orig.x;
            nextGuides.push({ isVertical: true, position: o.x });
          } else if (Math.abs(mCx - oCx) < 8) {
            adjDx = oCx - (orig.x + orig.w / 2);
            nextGuides.push({ isVertical: true, position: oCx });
          }
          if (Math.abs(mTop - o.y) < 8) {
            adjDy = o.y - orig.y;
            nextGuides.push({ isVertical: false, position: o.y });
          } else if (Math.abs(mCy - oCy) < 8) {
            adjDy = oCy - (orig.y + orig.h / 2);
            nextGuides.push({ isVertical: false, position: oCy });
          }
        }
      }
      setGuides(nextGuides);

      onMoveNodes((prev) =>
        prev.map((n) => {
          const orig = st.nodeOrigins!.get(n.id);
          return orig ? { ...n, x: orig.x + adjDx, y: orig.y + adjDy } : n;
        })
      );
      return;
    }

    if (st.type === 'RESIZE_NODE' && st.targetNodeId && st.nodeOrigins) {
      const orig = st.nodeOrigins.get(st.targetNodeId);
      if (!orig) return;
      if (!st.undoPushed) {
        onPushUndo();
        st.undoPushed = true;
      }
      const dxWorld = (e.clientX - st.startX) / zoom;
      const dyWorld = (e.clientY - st.startY) / zoom;
      onMoveNodes((prev) =>
        prev.map((n) =>
          n.id === st.targetNodeId
            ? { ...n, width: Math.max(160, orig.w + dxWorld), height: Math.max(100, orig.h + dyWorld) }
            : n
        )
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    touchPointsRef.current.delete(e.pointerId);
    if (touchPointsRef.current.size < 2) pinchStartRef.current = null;

    const st = interactionRef.current;
    if (!st.type) return;

    if (st.type === 'PAN') {
      onCommitViewport();
    } else if (st.type === 'DRAG_NODE' && st.nodeOrigins) {
      setGuides([]);
      if (st.undoPushed) {
        const moved = nodes.map((n) =>
          st.nodeOrigins!.has(n.id) ? { ...n, x: snapVal(n.x), y: snapVal(n.y), updatedAt: Date.now() } : n
        );
        onCommitNodes(moved);
      }
    } else if (st.type === 'RESIZE_NODE' && st.targetNodeId) {
      if (st.undoPushed) {
        onCommitNodes(nodes.map((n) => (n.id === st.targetNodeId ? { ...n, updatedAt: Date.now() } : n)));
      }
    } else if (st.type === 'BOX_SELECT' && boxRect) {
      const minX = Math.min(boxRect.x1, boxRect.x2);
      const maxX = Math.max(boxRect.x1, boxRect.x2);
      const minY = Math.min(boxRect.y1, boxRect.y2);
      const maxY = Math.max(boxRect.y1, boxRect.y2);
      const hitIds = new Set(
        nodes
          .filter((n) => n.x + n.width >= minX && n.x <= maxX && n.y + n.height >= minY && n.y <= maxY)
          .map((n) => n.id)
      );
      onSelectNodes(hitIds);
      setBoxRect(null);
    } else if (st.type === 'STROKE') {
      if (activeStroke.length >= 2) {
        onAddStroke(activeStroke, toolMode === 'HIGHLIGHTER');
      }
      setActiveStroke([]);
    } else if (st.type === 'CONNECT' && pendingConn) {
      const drop = pendingConn.curWorld;
      const target = nodes.find(
        (n) =>
          n.id !== pendingConn.fromId &&
          drop.x >= n.x - 24 &&
          drop.x <= n.x + n.width + 24 &&
          drop.y >= n.y - 24 &&
          drop.y <= n.y + n.height + 24
      );
      if (target) {
        const ports: PortSide[] = ['TOP', 'RIGHT', 'BOTTOM', 'LEFT'];
        const bestTo = ports.reduce((best, p) => {
          const bp = portWorldPosition(target, best);
          const pp = portWorldPosition(target, p);
          return Math.hypot(pp.x - drop.x, pp.y - drop.y) < Math.hypot(bp.x - drop.x, bp.y - drop.y) ? p : best;
        }, 'LEFT' as PortSide);
        onAddConnector(pendingConn.fromId, pendingConn.fromPort, target.id, bestTo);
      } else {
        const distFromStart = Math.hypot(drop.x - pendingConn.startWorld.x, drop.y - pendingConn.startWorld.y);
        if (distFromStart > 45 && onQuickCreateConnected) {
          onQuickCreateConnected(pendingConn.fromId, pendingConn.fromPort, drop);
        }
      }
      setPendingConn(null);
    }

    interactionRef.current = { type: null, startX: 0, startY: 0, startPan: pan };
  };

  // Adaptive dot grid spacing
  let spacing = 40;
  while (spacing * zoom < 18) spacing *= 2;
  while (spacing * zoom > 90) spacing /= 2;
  const dotStep = spacing * zoom;
  const dotColor = darkTheme ? '#343740' : '#CBD5E1';

  const singleSelected =
    selectedNodeIds.size === 1 ? nodesMap.get(Array.from(selectedNodeIds)[0]) ?? null : null;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={(e) => {
        setContextMenu(null);
        handleBackgroundPointerDown(e);
      }}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onContextMenu={(e) => {
        e.preventDefault();
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect) return;
        const world = screenToWorld(e.clientX, e.clientY);
        const hit = [...nodes].reverse().find(
          (n) => world.x >= n.x && world.x <= n.x + n.width && world.y >= n.y && world.y <= n.y + n.height
        );
        if (hit && !selectedNodeIds.has(hit.id)) {
          onSelectNodes(new Set([hit.id]));
        }
        setContextMenu({ x: e.clientX - rect.left, y: e.clientY - rect.top, nodeId: hit?.id });
      }}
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
        backgroundColor: darkTheme ? '#1E1F22' : '#F4F6FA',
        backgroundImage: `radial-gradient(${dotColor} 1.3px, transparent 1.3px)`,
        backgroundSize: `${dotStep}px ${dotStep}px`,
        backgroundPosition: `${pan.x}px ${pan.y}px`,
        cursor:
          isSpacePressed || toolMode === 'PAN'
            ? 'grab'
            : toolMode === 'PEN' || toolMode === 'HIGHLIGHTER' || toolMode === 'BOX_SELECT'
              ? 'crosshair'
              : 'default',
      }}
      className="relative w-full h-full overflow-hidden touch-none"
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

        {/* Connectors */}
        {connectors.map((c) => {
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
          const strokeColor = isSel ? '#38BDF8' : c.colorHex;

          let d = '';
          let mx = (sx + ex) / 2;
          let my = (sy + ey) / 2;

          if (c.style === 'ORTHOGONAL') {
            d = `M ${sx} ${sy} L ${mx} ${sy} L ${mx} ${ey} L ${ex} ${ey}`;
          } else if (c.style === 'STRAIGHT') {
            d = `M ${sx} ${sy} L ${ex} ${ey}`;
          } else {
            const dist = Math.hypot(ex - sx, ey - sy) * 0.42;
            const n1 = portNormal(c.fromPort);
            const n2 = portNormal(c.toPort);
            const c1x = sx + n1.x * dist;
            const c1y = sy + n1.y * dist;
            const c2x = ex + n2.x * dist;
            const c2y = ey + n2.y * dist;
            d = `M ${sx} ${sy} C ${c1x} ${c1y}, ${c2x} ${c2y}, ${ex} ${ey}`;
            mx = 0.125 * sx + 0.375 * c1x + 0.375 * c2x + 0.125 * ex;
            my = 0.125 * sy + 0.375 * c1y + 0.375 * c2y + 0.125 * ey;
          }

          return (
            <g
              key={c.id}
              opacity={dimmed ? 0.18 : 0.92}
              className="pointer-events-auto cursor-pointer"
              onPointerDown={(e) => {
                e.stopPropagation();
                onSelectConnector(c.id);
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

        {/* Freehand Strokes */}
        {strokes.map((s) => (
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

        {/* Pending Connection Wire */}
        {pendingConn && (
          <line
            x1={pendingConn.startWorld.x * zoom + pan.x}
            y1={pendingConn.startWorld.y * zoom + pan.y}
            x2={pendingConn.curWorld.x * zoom + pan.x}
            y2={pendingConn.curWorld.y * zoom + pan.y}
            stroke="#38BDF8"
            strokeWidth={2.5}
            strokeDasharray="6 6"
          />
        )}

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

      {/* Positioned Cards */}
      {nodes.map((node) => {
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
            aiActive={aiActive}
            presentationActive={presentationActive}
            onSelect={(id, additive) => {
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
                if (activeSet.has(n.id)) origins.set(n.id, { x: n.x, y: n.y, w: n.width, h: n.height });
              }
              interactionRef.current = {
                type: 'DRAG_NODE',
                startX: e.clientX,
                startY: e.clientY,
                startPan: pan,
                nodeOrigins: origins,
                undoPushed: false,
              };
            }}
            onResizeStartNode={(id, e) => {
              const n = nodesMap.get(id);
              if (!n) return;
              const origins = new Map([[id, { x: n.x, y: n.y, w: n.width, h: n.height }]]);
              interactionRef.current = {
                type: 'RESIZE_NODE',
                startX: e.clientX,
                startY: e.clientY,
                startPan: pan,
                targetNodeId: id,
                nodeOrigins: origins,
                undoPushed: false,
              };
            }}
            onStartConnect={(fromId, fromPort, startWorld, e) => {
              interactionRef.current = {
                type: 'CONNECT',
                startX: e.clientX,
                startY: e.clientY,
                startPan: pan,
              };
              setPendingConn({ fromId, fromPort, startWorld, curWorld: startWorld });
            }}
            onUpdateNode={(u, recordUndo = true) => {
              if (recordUndo) onPushUndo();
              onCommitNodes(nodes.map((n) => (n.id === u.id ? u : n)));
            }}
            onOpenEditor={onOpenEditor}
            onOpenSubBoard={onOpenSubBoard}
            onOpenPdfFullscreen={onOpenPdfFullscreen}
            onSpotlightToggle={onSpotlightToggle}
            onCopyText={onCopyText}
            onAiCodeAction={onAiCodeAction}
          />
        );
      })}

      {/* Floating Transform Selection + Quick Actions Bar (Top-Center to avoid Minimap/Zoom overlap) */}
      {!presentationActive && selectedNodeIds.size > 0 && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`absolute top-3 left-1/2 -translate-x-1/2 z-30 rounded-2xl border px-3 py-2 shadow-2xl backdrop-blur-md flex flex-col items-center gap-1.5 max-w-[94vw] ${
            darkTheme
              ? 'bg-[#18191D]/92 border-[#3F424B] text-slate-100'
              : 'bg-white/95 border-slate-200 text-slate-900'
          }`}
        >
          {selectedNodeIds.size >= 2 && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              <span className="flex items-center gap-1 text-xs font-semibold text-amber-400 mr-1">
                <Sparkles className="w-3.5 h-3.5" /> Transform ({selectedNodeIds.size}):
              </span>
              <button
                onClick={() => onTransformSelected('MIND_MAP')}
                className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 hover:bg-amber-500/30 text-xs font-semibold"
              >
                → Mind Map
              </button>
              <button
                onClick={() => onTransformSelected('FLOWCHART')}
                className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 hover:bg-sky-500/30 text-xs font-semibold"
              >
                → Flowchart
              </button>
              <button
                onClick={() => onTransformSelected('PRESENTATION')}
                className="px-2.5 py-1 rounded-lg bg-violet-500/20 text-violet-300 hover:bg-violet-500/30 text-xs font-semibold"
              >
                → Slides
              </button>
              {aiActive && (
                <button
                  onClick={onAiSummarize}
                  className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-xs font-semibold"
                >
                  AI Summary
                </button>
              )}
            </div>
          )}

          <div className="flex items-center gap-1.5 text-xs">
            {singleSelected ? (
              <>
                <button onClick={() => onOpenEditor(singleSelected.id)} className="px-2 py-1 rounded-lg hover:bg-slate-500/20 flex items-center gap-1">
                  <Edit3 className="w-3.5 h-3.5" /> Edit
                </button>
                <button onClick={() => onOpenLinkPicker(singleSelected.id)} className="px-2 py-1 rounded-lg hover:bg-slate-500/20 flex items-center gap-1">
                  <Link2 className="w-3.5 h-3.5" /> Link
                </button>
                <button onClick={() => onSpotlightToggle(singleSelected.id)} className="px-2 py-1 rounded-lg hover:bg-slate-500/20 flex items-center gap-1">
                  <Focus className="w-3.5 h-3.5" /> {spotlightNodeId === singleSelected.id ? 'Unfocus' : 'Spotlight'}
                </button>
                {aiActive && (
                  <button onClick={() => onAiExpand(singleSelected)} className="px-2 py-1 rounded-lg hover:bg-purple-500/20 text-purple-300 flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" /> Expand AI
                  </button>
                )}
              </>
            ) : (
              <button onClick={onAlignSelected} className="px-2 py-1 rounded-lg hover:bg-slate-500/20 flex items-center gap-1">
                <AlignHorizontalJustifyCenter className="w-3.5 h-3.5" /> Align Row
              </button>
            )}
            <button onClick={onDuplicateSelected} className="px-2 py-1 rounded-lg hover:bg-slate-500/20 flex items-center gap-1">
              <Copy className="w-3.5 h-3.5" /> Duplicate
            </button>
            <button onClick={onDeleteSelected} className="px-2 py-1 rounded-lg hover:bg-rose-500/20 text-rose-400 flex items-center gap-1">
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </button>
          </div>
        </div>
      )}

      {/* Right-click Context Menu */}
      {contextMenu && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          style={{ left: contextMenu.x, top: contextMenu.y }}
          className={`absolute z-50 w-48 rounded-xl border py-1.5 shadow-2xl text-xs ${
            darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-[#DFE3E8] text-[#282C33]'
          }`}
        >
          {contextMenu.nodeId || selectedNodeIds.size > 0 ? (
            <>
              <button
                onClick={() => {
                  const id = contextMenu.nodeId || Array.from(selectedNodeIds)[0];
                  setContextMenu(null);
                  if (id) onOpenEditor(id);
                }}
                className="w-full px-3 py-1.5 hover:bg-sky-500/15 text-left"
              >
                Edit Properties
              </button>
              <button
                onClick={() => { setContextMenu(null); onDuplicateSelected(); }}
                className="w-full px-3 py-1.5 hover:bg-sky-500/15 text-left"
              >
                Duplicate
              </button>
              {onBringToFront && (
                <button
                  onClick={() => { setContextMenu(null); onBringToFront(selectedNodeIds); }}
                  className="w-full px-3 py-1.5 hover:bg-sky-500/15 text-left"
                >
                  Bring to Front
                </button>
              )}
              {onSendToBack && (
                <button
                  onClick={() => { setContextMenu(null); onSendToBack(selectedNodeIds); }}
                  className="w-full px-3 py-1.5 hover:bg-sky-500/15 text-left"
                >
                  Send to Back
                </button>
              )}
              {onToggleLock && (
                <button
                  onClick={() => { setContextMenu(null); onToggleLock(selectedNodeIds); }}
                  className="w-full px-3 py-1.5 hover:bg-sky-500/15 text-left"
                >
                  Toggle Lock
                </button>
              )}
              <hr className="my-1 border-slate-500/20" />
              <button
                onClick={() => { setContextMenu(null); onDeleteSelected(); }}
                className="w-full px-3 py-1.5 hover:bg-rose-500/15 text-rose-500 text-left"
              >
                Delete
              </button>
            </>
          ) : (
            <>
              <button onClick={() => { setContextMenu(null); onFitToScreen(); }} className="w-full px-3 py-1.5 hover:bg-sky-500/15 text-left">
                Fit to Screen
              </button>
              <button onClick={() => { setContextMenu(null); onResetZoom(); }} className="w-full px-3 py-1.5 hover:bg-sky-500/15 text-left">
                Reset Zoom (100%)
              </button>
              <button onClick={() => { setContextMenu(null); onSelectNodes(new Set(nodes.map((n) => n.id))); }} className="w-full px-3 py-1.5 hover:bg-sky-500/15 text-left">
                Select All (Ctrl+A)
              </button>
            </>
          )}
        </div>
      )}

      {/* Collapsible Minimap + Zoom Controls */}
      {!presentationActive && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-4 right-4 z-30 flex flex-col items-end gap-2"
        >
          {showMinimap && (
            <div
              className={`rounded-xl border p-1.5 shadow-xl backdrop-blur-md ${
                darkTheme ? 'bg-[#18191D]/90 border-[#3F424B]' : 'bg-white/90 border-slate-200'
              }`}
            >
              <MinimapSvg
                nodes={nodes}
                pan={pan}
                zoom={zoom}
                viewW={containerRef.current?.clientWidth ?? 1280}
                viewH={containerRef.current?.clientHeight ?? 800}
              />
            </div>
          )}

          <div
            className={`rounded-xl border px-1.5 py-1 shadow-xl backdrop-blur-md flex items-center gap-1 text-xs ${
              darkTheme ? 'bg-[#18191D]/90 border-[#3F424B] text-slate-200' : 'bg-white/95 border-slate-200 text-slate-800'
            }`}
          >
            <button
              onClick={() => {
                const vw = containerRef.current?.clientWidth ?? 1200;
                const vh = containerRef.current?.clientHeight ?? 800;
                const nz = Math.max(0.05, zoom * 0.85);
                const wx = (vw / 2 - pan.x) / zoom;
                const wy = (vh / 2 - pan.y) / zoom;
                onChangePanZoom({ x: vw / 2 - wx * nz, y: vh / 2 - wy * nz }, nz);
              }}
              className="p-1 rounded hover:bg-slate-500/20"
              title="Zoom Out"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>
            <button onClick={onResetZoom} className="px-1.5 py-0.5 rounded hover:bg-slate-500/20 font-semibold" title="Reset Zoom (100%)">
              {Math.round(zoom * 100)}%
            </button>
            <button
              onClick={() => {
                const vw = containerRef.current?.clientWidth ?? 1200;
                const vh = containerRef.current?.clientHeight ?? 800;
                const nz = Math.min(5, zoom * 1.18);
                const wx = (vw / 2 - pan.x) / zoom;
                const wy = (vh / 2 - pan.y) / zoom;
                onChangePanZoom({ x: vw / 2 - wx * nz, y: vh / 2 - wy * nz }, nz);
              }}
              className="p-1 rounded hover:bg-slate-500/20"
              title="Zoom In"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button onClick={onFitToScreen} className="p-1 rounded hover:bg-slate-500/20" title="Fit to Screen">
              <Maximize className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setShowMinimap((v) => !v)}
              className={`p-1 rounded hover:bg-slate-500/20 ${showMinimap ? 'text-sky-400' : ''}`}
              title="Toggle Minimap"
            >
              <MapIcon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Presentation Mode Overlay */}
      {presentationActive && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 rounded-full border border-sky-400 bg-[#18191D]/95 text-slate-100 px-4 py-2 shadow-2xl flex items-center gap-3"
        >
          <button
            onClick={() => onStepPresentation(-1)}
            disabled={presentationIndex <= 0}
            className="p-1.5 rounded-full hover:bg-slate-700 disabled:opacity-30"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-bold">
            Slide {presentationIndex + 1} / {Math.max(1, presentationTotal)}
          </span>
          <button
            onClick={() => onStepPresentation(1)}
            disabled={presentationIndex >= presentationTotal - 1}
            className="p-1.5 rounded-full hover:bg-slate-700 disabled:opacity-30"
          >
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            onClick={onExitPresentation}
            className="px-3 py-1 rounded-full bg-sky-500 text-slate-950 font-bold text-xs hover:bg-sky-400"
          >
            Exit Present
          </button>
        </div>
      )}
    </div>
  );
};

const MinimapSvg: React.FC<{
  nodes: CanvasNode[];
  pan: { x: number; y: number };
  zoom: number;
  viewW: number;
  viewH: number;
}> = ({ nodes, pan, zoom, viewW, viewH }) => {
  const minX = Math.min(-200, ...(nodes.length ? nodes.map((n) => n.x) : [0]));
  const minY = Math.min(-200, ...(nodes.length ? nodes.map((n) => n.y) : [0]));
  const maxX = Math.max(1000, ...(nodes.length ? nodes.map((n) => n.x + n.width) : [800]));
  const maxY = Math.max(800, ...(nodes.length ? nodes.map((n) => n.y + n.height) : [600]));

  const w = 150;
  const h = 96;
  const scale = Math.min(w / Math.max(400, maxX - minX), h / Math.max(300, maxY - minY));

  const vx = (-pan.x / zoom - minX) * scale;
  const vy = (-pan.y / zoom - minY) * scale;
  const vw = (viewW / zoom) * scale;
  const vh = (viewH / zoom) * scale;

  return (
    <svg width={w} height={h}>
      {nodes.map((n) => (
        <rect
          key={n.id}
          x={(n.x - minX) * scale}
          y={(n.y - minY) * scale}
          width={Math.max(4, n.width * scale)}
          height={Math.max(3, n.height * scale)}
          fill={n.colorHex}
          opacity={0.85}
          rx={1}
        />
      ))}
      <rect
        x={Math.max(0, Math.min(w - 10, vx))}
        y={Math.max(0, Math.min(h - 8, vy))}
        width={Math.max(10, Math.min(w, vw))}
        height={Math.max(8, Math.min(h, vh))}
        fill="none"
        stroke="#38BDF8"
        strokeWidth={1.5}
      />
    </svg>
  );
};

function portNormal(port: PortSide) {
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
