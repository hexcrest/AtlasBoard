import React, { memo, useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  ExternalLink,
  FileText,
  FolderOpen,
  Globe,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Square,
} from 'lucide-react';
import { dbStore } from '../storage/indexedDb';
import { getCachedMediaUrl, getCachedMediaUrlSync } from '../utils/mediaCache';
import { renderPdfPageToDataUrl } from '../utils/pdfHelper';
import { highlightCode } from '../utils/syntaxHighlight';
import { CanvasNode, PortSide } from '../types';
import { portWorldPosition } from '../utils/transformEngine';

export type ResizeCorner = 'NW' | 'NE' | 'SW' | 'SE';

const isDarkHex = (hex?: string): boolean => {
  if (!hex || !hex.startsWith('#')) return false;
  const raw = hex.slice(1);
  const full = raw.length === 3 ? raw.split('').map((c) => c + c).join('') : raw;
  if (full.length !== 6) return false;
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return false;
  const luma = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luma < 0.45;
};

interface NodeCardProps {
  node: CanvasNode;
  getZoom: () => number;
  darkTheme: boolean;
  isSelected: boolean;
  isDimmed: boolean;
  backlinksCount: number;
  presentationActive: boolean;
  votingActive?: boolean;
  passThrough?: boolean;
  readOnly?: boolean;
  connectToolActive?: boolean;
  snapPort?: PortSide | null;
  autoEditNodeId?: string | null;
  onAutoEditConsumed?: () => void;
  onVoteNode?: (id: string) => void;
  onSelect: (id: string, additive: boolean) => void;
  onDragStartNode: (id: string, e: React.PointerEvent) => void;
  onResizeStartNode: (id: string, corner: ResizeCorner, e: React.PointerEvent) => void;
  onRotateStartNode?: (id: string, e: React.PointerEvent) => void;
  onStartConnect: (nodeId: string, port: PortSide, worldStart: { x: number; y: number }, e: React.PointerEvent) => void;
  onUpdateNode: (updated: CanvasNode, recordUndo?: boolean) => void;
  onOpenEditor: (id: string) => void;
  onOpenSubBoard: (node: CanvasNode) => void;
  onGridLayoutFrame?: (frame: CanvasNode) => void;
  onOpenPdfFullscreen: (id: string) => void;
  onSpotlightToggle: (id: string) => void;
  onCopyText: (text: string) => void;
}

const NodeCardInner: React.FC<NodeCardProps> = ({
  node,
  getZoom,
  darkTheme,
  isSelected,
  isDimmed,
  backlinksCount,
  presentationActive,
  votingActive,
  passThrough = false,
  readOnly = false,
  connectToolActive = false,
  snapPort = null,
  autoEditNodeId = null,
  onAutoEditConsumed,
  onVoteNode,
  onSelect,
  onDragStartNode,
  onResizeStartNode,
  onRotateStartNode,
  onStartConnect,
  onUpdateNode,
  onOpenEditor,
  onOpenSubBoard,
  onGridLayoutFrame,
  onOpenPdfFullscreen,
  onSpotlightToggle,
  onCopyText,
}) => {
  const [imageUrl, setImageUrl] = useState<string | null>(() =>
    node.type === 'IMAGE' && node.mediaId ? getCachedMediaUrlSync(node.mediaId) : null,
  );
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [inlineEditing, setInlineEditing] = useState(false);
  const [inlineTitle, setInlineTitle] = useState(node.title);
  const [inlineBody, setInlineBody] = useState(node.content);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const longPressTimer = useRef<number | null>(null);
  const cancelEditRef = useRef(false);
  const pointerTapRef = useRef<{ x: number; y: number; wasSelected: boolean } | null>(null);
  const inlineInputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    if (autoEditNodeId === node.id && !readOnly && !node.locked) {
      const isPlaceholderTitle = node.title === 'Type something' || node.title === 'Double-click to edit sticky note';
      const isPlaceholderBody = node.content === 'Double-click to edit sticky note';
      cancelEditRef.current = false;
      setInlineTitle(isPlaceholderTitle ? '' : node.title);
      setInlineBody(isPlaceholderBody ? '' : node.content);
      setInlineEditing(true);
      onAutoEditConsumed?.();
    }
  }, [autoEditNodeId, node.id, node.title, node.content, node.locked, readOnly, onAutoEditConsumed]);

  useEffect(() => {
    if (inlineEditing) {
      window.setTimeout(() => {
        inlineInputRef.current?.focus();
      }, 0);
    }
  }, [inlineEditing]);

  useEffect(() => {
    return () => {
      if (longPressTimer.current) {
        clearTimeout(longPressTimer.current);
        longPressTimer.current = null;
      }
    };
  }, []);

  useEffect(() => {
    let revokedUrl: string | null = null;
    let cancelled = false;
    if (!node.mediaId) {
      setImageUrl(null);
      setPdfPreviewUrl(null);
      setAudioUrl(null);
      setIsPlayingAudio(false);
      setAudioProgress(0);
      return;
    }

    if (node.type === 'IMAGE') {
      const syncUrl = getCachedMediaUrlSync(node.mediaId);
      if (syncUrl) {
        setImageUrl(syncUrl);
        return;
      }
      void getCachedMediaUrl(node.mediaId).then((u) => {
        if (!cancelled) setImageUrl(u);
      });
      return () => {
        cancelled = true;
      };
    }

    (async () => {
      const rec = await dbStore.getMedia(node.mediaId!);
      if (!rec || cancelled) return;
      if (node.type === 'VOICE') {
        const u = URL.createObjectURL(rec.blob);
        revokedUrl = u;
        setAudioUrl(u);
      } else if (node.type === 'PDF') {
        try {
          const dataUrl = await renderPdfPageToDataUrl(rec.blob, node.pdfPage, 1.25);
          if (!cancelled) setPdfPreviewUrl(dataUrl);
        } catch {
          // ignore render failure
        }
      }
    })();

    return () => {
      cancelled = true;
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [node.mediaId, node.type, node.pdfPage]);

  const togglePlayAudio = (e: React.MouseEvent) => {
    e.stopPropagation();
    const audio = audioRef.current;
    if (!audio) return;
    if (isPlayingAudio) {
      audio.pause();
      setIsPlayingAudio(false);
    } else {
      audio
        .play()
        .then(() => setIsPlayingAudio(true))
        .catch(() => setIsPlayingAudio(false));
    }
  };

  const isSticky = node.type === 'NOTE' && !!node.stickyFillHex;
  const isTextNode = node.type === 'TEXT';
  const isDivider = node.type === 'DIVIDER';
  const isFrameNode = node.type === 'FRAME';
  const isImageNode = node.type === 'IMAGE';
  const isLinkNode = node.type === 'LINK';
  const shapeFill = node.fillHex || '#FFFFFF';
  const shapeStroke = node.borderColorHex || (node.colorHex === '#2888FA' ? '#334155' : node.colorHex);
  const strokeDash = node.borderStyle === 'dashed' ? '7 5' : node.borderStyle === 'dotted' ? '2 4' : undefined;
  const cardBg = isTextNode || isDivider || isImageNode
    ? 'transparent'
    : isSticky
      ? node.stickyFillHex!
      : isFrameNode
        ? node.fillHex || (darkTheme ? 'rgba(35, 37, 42, 0.55)' : 'rgba(255, 255, 255, 0.55)')
        : isLinkNode
          ? darkTheme
            ? '#23252A'
            : '#FFFFFF'
          : node.type === 'SHAPE'
            ? shapeFill
            : darkTheme
              ? '#2B2D31'
              : '#FFFFFF';

  const borderColor = isSelected
    ? '#2888FA'
    : isTextNode || isDivider
      ? 'transparent'
      : isImageNode
        ? node.borderStyle && node.borderStyle !== 'none'
          ? node.borderColorHex || '#334155'
          : 'transparent'
        : isSticky
          ? 'rgba(15,23,42,0.12)'
          : isFrameNode
            ? node.borderStyle === 'none'
              ? 'transparent'
              : node.borderColorHex || (darkTheme ? '#64748B' : '#94A3B8')
            : isLinkNode
              ? darkTheme
                ? '#475569'
                : '#94A3B8'
              : darkTheme
                ? '#3F424B'
                : '#DCE2EC';

  const textPrimary = isSticky
    ? isDarkHex(node.stickyFillHex)
      ? 'text-white'
      : 'text-slate-900'
    : node.type === 'SHAPE'
      ? isDarkHex(shapeFill)
        ? 'text-white'
        : 'text-slate-900'
      : isFrameNode
        ? darkTheme
          ? 'text-slate-100'
          : 'text-slate-900'
        : darkTheme
          ? 'text-slate-100'
          : 'text-slate-900';
  const textSecondary = darkTheme ? 'text-slate-400' : 'text-slate-500';
  const isCircle = node.type === 'SHAPE' && node.shapeKind === 'CIRCLE';
  const isCustomVectorShape = node.type === 'SHAPE';

  return (
    <div
      style={{
        transform: `translate3d(${node.x}px, ${node.y}px, 0)${node.rotation ? ` rotate(${node.rotation}deg)` : ''}`,
        width: node.width,
        height: node.height,
        opacity: isDimmed ? 0.22 : 1,
        contain: isImageNode ? 'layout style' : undefined,
      }}
      className={`absolute top-0 left-0 select-none group ${passThrough ? 'pointer-events-none' : 'pointer-events-auto'}`}
      onPointerDown={(e) => {
        if (e.button === 2) {
          // Allow right-click drag anywhere over cards/frames to bubble up and move the board
          return;
        }
        if (e.button !== 0) return;
        e.stopPropagation();
        if (inlineEditing) return;
        if (connectToolActive && !isDivider && !readOnly) {
          const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
          const cx = rect.left + rect.width / 2;
          const cy = rect.top + rect.height / 2;
          const curZoom = Math.max(0.05, getZoom());
          const wx = node.x + node.width / 2 + (e.clientX - cx) / curZoom;
          const wy = node.y + node.height / 2 + (e.clientY - cy) / curZoom;
          const ports: PortSide[] = ['TOP', 'RIGHT', 'BOTTOM', 'LEFT'];
          const nearest = ports.reduce((best, p) => {
            const bp = portWorldPosition(node, best);
            const pp = portWorldPosition(node, p);
            return Math.hypot(pp.x - wx, pp.y - wy) < Math.hypot(bp.x - wx, bp.y - wy) ? p : best;
          }, 'RIGHT' as PortSide);
          onStartConnect(node.id, nearest, portWorldPosition(node, nearest), e);
          return;
        }
        pointerTapRef.current = { x: e.clientX, y: e.clientY, wasSelected: isSelected };
        onSelect(node.id, e.shiftKey || e.ctrlKey || e.metaKey);
        if (!node.locked && !readOnly) onDragStartNode(node.id, e);
        if (!readOnly && e.pointerType === 'touch') {
          if (longPressTimer.current) clearTimeout(longPressTimer.current);
          longPressTimer.current = window.setTimeout(() => {
            onSpotlightToggle(node.id);
          }, 650);
        }
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerMove={() => {
        if (longPressTimer.current) {
          clearTimeout(longPressTimer.current);
          longPressTimer.current = null;
        }
      }}
      onPointerUp={(e) => {
        if (longPressTimer.current) {
          clearTimeout(longPressTimer.current);
          longPressTimer.current = null;
        }
        const tap = pointerTapRef.current;
        pointerTapRef.current = null;
        if (
          tap &&
          tap.wasSelected &&
          !inlineEditing &&
          !readOnly &&
          !node.locked &&
          !connectToolActive &&
          node.type === 'TEXT' &&
          Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 4
        ) {
          const isPlaceholderTitle = node.title === 'Type something';
          cancelEditRef.current = false;
          setInlineTitle(isPlaceholderTitle ? '' : node.title);
          setInlineEditing(true);
        }
      }}
      onPointerCancel={() => {
        pointerTapRef.current = null;
        if (longPressTimer.current) {
          clearTimeout(longPressTimer.current);
          longPressTimer.current = null;
        }
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (node.type === 'PDF') onOpenPdfFullscreen(node.id);
        else if (readOnly || node.locked) return;
        else if (node.type === 'FRAME') {
          cancelEditRef.current = false;
          setInlineTitle(node.title || 'Frame 1');
          setInlineEditing(true);
        } else if (node.type === 'SHAPE' || node.type === 'TEXT' || isSticky) {
          const isPlaceholderTitle = node.title === 'Type something' || node.title === 'Double-click to edit sticky note';
          const isPlaceholderBody = node.content === 'Double-click to edit sticky note';
          cancelEditRef.current = false;
          setInlineTitle(isPlaceholderTitle ? '' : node.title);
          setInlineBody(isPlaceholderBody ? '' : node.content);
          setInlineEditing(true);
        } else onOpenEditor(node.id);
      }}
    >
      {/* Lucidchart Editable Top-Left Frame Title Pill */}
      {isFrameNode && (
        <div
          onPointerDown={(e) => {
            if (e.button === 0 && !node.locked && !readOnly && !inlineEditing) {
              e.stopPropagation();
              onSelect(node.id, e.shiftKey || e.ctrlKey || e.metaKey);
              onDragStartNode(node.id, e);
            }
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            if (readOnly || node.locked) return;
            cancelEditRef.current = false;
            setInlineTitle(node.title || 'Frame 1');
            setInlineEditing(true);
          }}
          style={{
            backgroundColor: isSelected
              ? '#2888FA'
              : node.borderColorHex && node.borderColorHex !== '#94A3B8'
                ? node.borderColorHex
                : darkTheme
                  ? '#334155'
                  : '#475569',
            transform: 'scale(var(--inv-zoom, 1))',
            transformOrigin: 'bottom left',
          }}
          className="absolute -top-6 left-0 px-2.5 py-0.5 rounded-t text-white text-[12px] font-medium shadow-xs cursor-grab active:cursor-grabbing flex items-center gap-1.5 z-20"
        >
          {inlineEditing ? (
            <input
              autoFocus
              value={inlineTitle}
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => e.stopPropagation()}
              onFocus={(e) => e.currentTarget.select()}
              onChange={(e) => setInlineTitle(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Enter' || e.key === 'Escape') {
                  e.preventDefault();
                  (e.target as HTMLInputElement).blur();
                }
              }}
              onBlur={() => {
                setInlineEditing(false);
                const clean = inlineTitle.trim() || 'Frame 1';
                if (clean !== node.title) {
                  onUpdateNode({ ...node, title: clean, updatedAt: Date.now() }, true);
                }
              }}
              className="w-36 bg-white/20 text-white placeholder-white/70 rounded px-1 outline-none text-[12px]"
            />
          ) : (
            <span>{node.title || 'Frame 1'}</span>
          )}
          {node.locked && <Lock className="w-3 h-3 opacity-80" />}
        </div>
      )}

      {/* Lucidchart Outer Blue Selection Bounding Frame (image9.png / image10.png) */}
      {isSelected && !presentationActive && (
        <div className="pointer-events-none absolute -inset-[1px] border-[1.5px] border-[#2888FA] z-10" />
      )}

      {/* Divider Rendering */}
      {isDivider && (() => {
        const dividerColor =
          node.borderColorHex || (node.colorHex && node.colorHex !== '#2888FA' ? node.colorHex : '#334155');
        return (
          <div className="w-full h-full flex items-center justify-center">
            {node.dividerOrientation === 'VERTICAL' ? (
              <div style={{ backgroundColor: dividerColor }} className="w-[2.5px] h-full rounded-full" />
            ) : (
              <div style={{ backgroundColor: dividerColor }} className="h-[2.5px] w-full rounded-full" />
            )}
          </div>
        );
      })()}

      {/* Main Card Surface */}
      {!isDivider && (
      <div
        style={{
          backgroundColor: isCustomVectorShape ? 'transparent' : cardBg,
          borderColor: isCustomVectorShape ? 'transparent' : borderColor,
          borderStyle: isFrameNode || isImageNode ? (node.borderStyle || 'solid') : undefined,
          borderWidth:
            isCustomVectorShape || isTextNode
              ? 0
              : isImageNode
                ? node.borderStyle && node.borderStyle !== 'none'
                  ? 1.5
                  : 0
                : isFrameNode
                  ? node.borderStyle === 'none'
                    ? 0
                    : 1.5
                  : 1,
          borderRadius: isCustomVectorShape
            ? 0
            : isCircle
              ? '9999px'
              : isSticky
                ? '3px'
                : isImageNode
                  ? '2px'
                  : isLinkNode
                    ? '6px'
                    : isFrameNode
                      ? '4px'
                      : '8px',
        }}
        className={`w-full h-full flex flex-col ${
          isCustomVectorShape || isTextNode
            ? ''
            : isImageNode
              ? 'overflow-hidden'
              : isSticky
                ? 'overflow-hidden border shadow-[0_8px_18px_-4px_rgba(15,23,42,0.22)]'
                : isFrameNode || isLinkNode
                  ? 'overflow-hidden border shadow-xs'
                  : 'overflow-hidden border shadow-md'
        } relative`}
      >
        {isCustomVectorShape && (() => {
          const vw = Math.max(20, node.width);
          const vh = Math.max(20, node.height);
          const baseStroke = node.borderStyle === 'none' ? 0 : (node.borderWidth ?? 1.75);
          const pad = Math.max(1.5, baseStroke / 2 + 0.5);
          const iw = Math.max(4, vw - pad * 2);
          const ih = Math.max(4, vh - pad * 2);
          const shapeStrokeColor = node.borderStyle === 'none' ? 'none' : shapeStroke;
          const dashArr = node.borderStyle === 'dashed' ? '7 5' : node.borderStyle === 'dotted' ? '2 4' : undefined;
          const rr = Math.min(10, iw * 0.14, ih * 0.25);

          return (
          <svg
            className="absolute inset-0 w-full h-full pointer-events-none overflow-visible"
            viewBox={`0 0 ${vw} ${vh}`}
          >
            {node.shapeKind === 'RECTANGLE' && (
              <rect
                x={pad}
                y={pad}
                width={iw}
                height={ih}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
                strokeLinejoin="round"
              />
            )}
            {node.shapeKind === 'ROUNDED_RECT' && (
              <rect
                x={pad}
                y={pad}
                width={iw}
                height={ih}
                rx={rr}
                ry={rr}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
                strokeLinejoin="round"
              />
            )}
            {node.shapeKind === 'CIRCLE' && (
              <ellipse
                cx={vw / 2}
                cy={vh / 2}
                rx={iw / 2}
                ry={ih / 2}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
              />
            )}
            {node.shapeKind === 'DIAMOND' && (
              <polygon
                points={`${vw / 2},${pad} ${vw - pad},${vh / 2} ${vw / 2},${vh - pad} ${pad},${vh / 2}`}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
                strokeLinejoin="round"
              />
            )}
            {node.shapeKind === 'TRIANGLE' && (
              <polygon
                points={`${vw / 2},${pad} ${vw - pad},${vh - pad} ${pad},${vh - pad}`}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
                strokeLinejoin="round"
              />
            )}
            {node.shapeKind === 'PILL' && (
              <rect
                x={pad}
                y={pad}
                width={iw}
                height={ih}
                rx={Math.min(iw, ih) / 2}
                ry={Math.min(iw, ih) / 2}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
              />
            )}
            {node.shapeKind === 'CLOUD' && (
              <svg x={pad} y={pad} width={iw} height={ih} viewBox="0 0 100 100" preserveAspectRatio="none">
                <path
                  d="M22 76h55a16 16 0 0 0 3-31.6A22 22 0 0 0 37 32a17 17 0 0 0-15 44Z"
                  fill={shapeFill}
                  stroke={shapeStrokeColor}
                  strokeWidth={baseStroke}
                  strokeDasharray={dashArr}
                  vectorEffect="non-scaling-stroke"
                  strokeLinejoin="round"
                />
              </svg>
            )}
            {node.shapeKind === 'STAR' && (
              <polygon
                points={`${vw * 0.5},${pad} ${vw * 0.61},${vh * 0.35} ${vw - pad},${vh * 0.38} ${vw * 0.69},${vh * 0.6} ${vw * 0.77},${vh - pad} ${vw * 0.5},${vh * 0.76} ${vw * 0.23},${vh - pad} ${vw * 0.31},${vh * 0.6} ${pad},${vh * 0.38} ${vw * 0.39},${vh * 0.35}`}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
                strokeLinejoin="round"
              />
            )}
            {node.shapeKind === 'RIGHT_ARROW' && (
              <polygon
                points={`${pad},${vh * 0.28} ${vw * 0.62},${vh * 0.28} ${vw * 0.62},${pad} ${vw - pad},${vh * 0.5} ${vw * 0.62},${vh - pad} ${vw * 0.62},${vh * 0.72} ${pad},${vh * 0.72}`}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
                strokeLinejoin="round"
              />
            )}
            {node.shapeKind === 'DOUBLE_ARROW' && (
              <polygon
                points={`${pad},${vh * 0.5} ${vw * 0.28},${pad + 4} ${vw * 0.28},${vh * 0.32} ${vw * 0.72},${vh * 0.32} ${vw * 0.72},${pad + 4} ${vw - pad},${vh * 0.5} ${vw * 0.72},${vh - pad - 4} ${vw * 0.72},${vh * 0.68} ${vw * 0.28},${vh * 0.68} ${vw * 0.28},${vh - pad - 4}`}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
                strokeLinejoin="round"
              />
            )}
            {node.shapeKind === 'PARALLELOGRAM' && (
              <polygon
                points={`${pad + iw * 0.14},${pad} ${vw - pad},${pad} ${vw - pad - iw * 0.14},${vh - pad} ${pad},${vh - pad}`}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
                strokeLinejoin="round"
              />
            )}
            {node.shapeKind === 'HEXAGON' && (
              <polygon
                points={`${pad + iw * 0.18},${pad} ${vw - pad - iw * 0.18},${pad} ${vw - pad},${vh / 2} ${vw - pad - iw * 0.18},${vh - pad} ${pad + iw * 0.18},${vh - pad} ${pad},${vh / 2}`}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
                strokeLinejoin="round"
              />
            )}
            {node.shapeKind === 'OCTAGON' && (
              <polygon
                points={`${pad + iw * 0.28},${pad} ${vw - pad - iw * 0.28},${pad} ${vw - pad},${pad + ih * 0.28} ${vw - pad},${vh - pad - ih * 0.28} ${vw - pad - iw * 0.28},${vh - pad} ${pad + iw * 0.28},${vh - pad} ${pad},${vh - pad - ih * 0.28} ${pad},${pad + ih * 0.28}`}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
                strokeLinejoin="round"
              />
            )}
            {node.shapeKind === 'CALLOUT' && (
              <path
                d={`M ${pad} ${pad} H ${vw - pad} V ${pad + ih * 0.72} H ${pad + iw * 0.4} L ${pad + iw * 0.18} ${vh - pad} V ${pad + ih * 0.72} H ${pad} Z`}
                fill={shapeFill}
                stroke={shapeStrokeColor}
                strokeWidth={baseStroke}
                strokeDasharray={dashArr}
                strokeLinejoin="round"
              />
            )}
            {node.shapeKind === 'DATABASE' && (
              <>
                <path
                  d={`M ${pad} ${pad + ih * 0.16} V ${vh - pad - ih * 0.12} A ${iw / 2} ${ih * 0.14} 0 0 0 ${vw - pad} ${vh - pad - ih * 0.12} V ${pad + ih * 0.16}`}
                  fill={shapeFill}
                  stroke={shapeStrokeColor}
                  strokeWidth={baseStroke}
                  strokeDasharray={dashArr}
                  strokeLinejoin="round"
                />
                <ellipse
                  cx={vw / 2}
                  cy={pad + ih * 0.16}
                  rx={iw / 2}
                  ry={ih * 0.14}
                  fill={shapeFill}
                  stroke={shapeStrokeColor}
                  strokeWidth={baseStroke}
                  strokeDasharray={dashArr}
                />
              </>
            )}
            {node.shapeKind === 'DOCUMENT' && (
              <>
                <rect
                  x={pad}
                  y={pad}
                  width={iw}
                  height={ih}
                  fill={shapeFill}
                  stroke={shapeStrokeColor}
                  strokeWidth={baseStroke}
                  strokeDasharray={dashArr}
                />
                <line x1={pad + iw * 0.12} y1={pad} x2={pad + iw * 0.12} y2={vh - pad} stroke={shapeStrokeColor} strokeWidth={baseStroke} />
                <line x1={vw - pad - iw * 0.12} y1={pad} x2={vw - pad - iw * 0.12} y2={vh - pad} stroke={shapeStrokeColor} strokeWidth={baseStroke} />
              </>
            )}
            {node.shapeKind === 'BRACE' && (
              <path
                d={`M ${pad + iw * 0.35} ${pad} C ${pad + iw * 0.52} ${pad} ${pad + iw * 0.55} ${pad + ih * 0.08} ${pad + iw * 0.55} ${pad + ih * 0.22} V ${pad + ih * 0.38} C ${pad + iw * 0.55} ${pad + ih * 0.46} ${pad + iw * 0.62} ${vh / 2} ${pad + iw * 0.72} ${vh / 2} C ${pad + iw * 0.62} ${vh / 2} ${pad + iw * 0.55} ${pad + ih * 0.54} ${pad + iw * 0.55} ${pad + ih * 0.62} V ${vh - pad - ih * 0.22} C ${pad + iw * 0.55} ${vh - pad - ih * 0.08} ${pad + iw * 0.52} ${vh - pad} ${pad + iw * 0.35} ${vh - pad}`}
                fill="none"
                stroke={shapeStroke}
                strokeWidth={Math.max(2, baseStroke)}
                strokeLinecap="round"
              />
            )}
          </svg>
          );
        })()}

        {/* Header Bar (for Note cards, PDFs, Code snippets, Voice memos) */}
        {node.type !== 'SHAPE' && node.type !== 'TEXT' && !isSticky && !isFrameNode && !isImageNode && !isLinkNode && (
          <div
            style={{
              backgroundColor: node.colorHex,
              padding: '4px 8px',
              fontSize: '12px',
            }}
            className="flex items-center gap-1.5 text-slate-950 font-bold shrink-0 cursor-grab active:cursor-grabbing"
          >
            {node.slideOrder != null && (
              <span className="px-1.5 py-0.5 rounded bg-black/30 text-white text-[10px]">
                #{node.slideOrder}
              </span>
            )}
            <span className="truncate flex-1">{node.title || node.type}</span>
            <div className="flex items-center gap-1 shrink-0 atlas-detail-chrome">
                {backlinksCount > 0 && <span className="text-[10px]">🔗{backlinksCount}</span>}
                {node.type === 'FRAME' ? (
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenSubBoard(node);
                    }}
                    className="p-0.5 rounded hover:bg-black/15"
                    title="Open Sub-Board"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenEditor(node.id);
                    }}
                    className="p-0.5 rounded hover:bg-black/15"
                    title="Edit Card"
                  >
                    <Edit3 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
          </div>
        )}

        {/* Frameless Full-Bleed Image Rendering (Lucidchart style, visible at all zoom levels) */}
        {isImageNode && (() => {
          const imgSrc = imageUrl || (node.content?.startsWith('data:image/') ? node.content : null);
          return (
            <div style={{ contain: 'layout style paint' }} className="w-full h-full relative overflow-hidden flex items-center justify-center">
              {imgSrc ? (
                <img
                  src={imgSrc}
                  alt={node.title || 'Image'}
                  decoding="async"
                  style={{ objectFit: node.imageFit === 'cover' ? 'cover' : 'contain' }}
                  className="w-full h-full pointer-events-none select-none block"
                  draggable={false}
                />
              ) : (
                <div className="w-full h-full bg-slate-100/80 flex items-center justify-center">
                  <ImageIcon className="w-8 h-8 opacity-40" />
                </div>
              )}
            </div>
          );
        })()}

        {/* Lucidchart Link Preview Card (visible at zoom >= 0.14) */}
        {isLinkNode && (() => {
          const images = node.linkImages ?? [];
          const idx = Math.max(0, Math.min(images.length - 1, node.linkImageIndex ?? 0));
          const previewSrc = images[idx] || node.linkFavicon || '';
          const href = node.linkUrl || node.content || '#';
          const favSrc = node.linkFavicon || '';
          return (
            <div className="w-full h-full flex flex-col overflow-hidden">
              <div className="relative h-[52%] w-full bg-[#F8FAFC] border-b border-[#E2E8F0] flex items-center justify-center overflow-hidden shrink-0">
                {previewSrc ? (
                  <img
                    src={previewSrc}
                    alt={node.title || 'Link preview'}
                    decoding="async"
                    className="w-full h-full object-cover pointer-events-none select-none"
                    draggable={false}
                    onError={(e) => {
                      (e.currentTarget as HTMLImageElement).style.display = 'none';
                    }}
                  />
                ) : (
                  <Globe className="w-8 h-8 text-slate-400" />
                )}
                {href && href !== '#' && (
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      window.open(href, '_blank', 'noopener,noreferrer');
                    }}
                    title={`Open ${href}`}
                    aria-label="Open link in new tab"
                    className={`w-8 h-8 rounded-full bg-white/95 hover:bg-white text-[#282C33] border border-[#CBD5E1] shadow-md flex items-center justify-center transition-opacity absolute ${
                      isSelected ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
                    }`}
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
              <div
                style={{ padding: '8px 10px' }}
                className="flex-1 min-h-0 flex flex-col justify-between gap-1 text-left overflow-hidden"
              >
                <div className="flex items-start gap-2 min-w-0">
                  {favSrc ? (
                    <img
                      src={favSrc}
                      alt=""
                      decoding="async"
                      className="w-4 h-4 rounded-xs shrink-0 mt-0.5 pointer-events-none"
                      draggable={false}
                    />
                  ) : (
                    <Globe className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div
                      style={{ fontSize: '12.5px' }}
                      className={`font-bold leading-snug line-clamp-3 break-words ${textPrimary}`}
                    >
                      {node.title || node.linkSiteName || href}
                    </div>
                    <div
                      style={{ fontSize: '11px' }}
                      className={`truncate mt-0.5 ${textSecondary}`}
                    >
                      {node.linkSiteName || href}
                    </div>
                  </div>
                </div>
                {node.linkDescription && (
                  <p
                    style={{ fontSize: '10px' }}
                    className={`truncate ${textSecondary}`}
                  >
                    {node.linkDescription}
                  </p>
                )}
              </div>
            </div>
          );
        })()}

        {/* Body */}
        {!isImageNode && !isLinkNode && (
          <div
            style={{ padding: '8px', fontSize: '11.5px' }}
            className={`flex-1 min-h-0 flex flex-col overflow-hidden ${textPrimary}`}
          >
            {node.type === 'TEXT' && (
              <div
                style={{
                  fontSize: `${node.fontSize ?? 14}px`,
                  fontWeight: node.fontWeight ?? 'normal',
                  fontFamily: node.fontFamily || 'Inter, sans-serif',
                  textAlign: node.textAlign || 'left',
                  color: node.textColorHex || (darkTheme ? '#F1F5F9' : '#282C33'),
                }}
                className={`w-full h-full flex items-center ${
                  node.textAlign === 'center' ? 'justify-center' : node.textAlign === 'right' ? 'justify-end' : 'justify-start'
                }`}
              >
                {inlineEditing ? (
                  <textarea
                    ref={inlineInputRef}
                    autoFocus
                    value={inlineTitle}
                    placeholder="Type text..."
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => setInlineTitle(e.target.value)}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        (e.target as HTMLTextAreaElement).blur();
                      } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        (e.target as HTMLTextAreaElement).blur();
                      }
                    }}
                    onBlur={() => {
                      if (cancelEditRef.current) {
                        cancelEditRef.current = false;
                        return;
                      }
                      setInlineEditing(false);
                      const clean = inlineTitle;
                      if (clean !== node.title) {
                        onUpdateNode({ ...node, title: clean || 'Type something', updatedAt: Date.now() }, true);
                      }
                    }}
                    className="w-full h-full bg-transparent text-inherit rounded px-1.5 py-0.5 border-0 outline-none ring-0 resize-none"
                  />
                ) : (
                  <div className={`whitespace-pre-wrap leading-snug w-full cursor-text ${node.title === 'Type something' ? 'text-[#9CA3AF]' : ''}`}>
                    {node.title || 'Type something'}
                  </div>
                )}
              </div>
            )}

            {node.type === 'NOTE' && isSticky && (
              <div
                style={{
                  fontSize: `${node.fontSize ?? 14}px`,
                  fontWeight: node.fontWeight ?? 'normal',
                  fontFamily: node.fontFamily || 'Inter, sans-serif',
                  textAlign: node.textAlign || 'center',
                  color: node.textColorHex || undefined,
                }}
                className="flex flex-col h-full justify-center items-center px-1"
              >
                {inlineEditing ? (
                  <textarea
                    autoFocus
                    value={inlineBody}
                    placeholder="Type sticky note..."
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    onChange={(e) => {
                      setInlineTitle(e.target.value);
                      setInlineBody(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        (e.target as HTMLTextAreaElement).blur();
                      }
                    }}
                    onBlur={() => {
                      if (cancelEditRef.current) {
                        cancelEditRef.current = false;
                        return;
                      }
                      setInlineEditing(false);
                      const clean = inlineBody.trim();
                      const nextText = clean || 'Double-click to edit sticky note';
                      if (nextText !== node.content || nextText !== node.title) {
                        onUpdateNode(
                          {
                            ...node,
                            title: nextText,
                            content: nextText,
                            updatedAt: Date.now(),
                          },
                          true,
                        );
                      }
                    }}
                    style={{
                      fontSize: 'inherit',
                      fontWeight: 'inherit',
                      fontFamily: 'inherit',
                      textAlign: 'inherit',
                    }}
                    className="w-full h-full bg-transparent text-inherit border-0 outline-none ring-0 p-1 resize-none"
                  />
                ) : (
                  <div className="whitespace-pre-wrap leading-snug break-words w-full">
                    {node.content || node.title || 'Double-click sticky'}
                  </div>
                )}
              </div>
            )}

            {node.type === 'NOTE' && !isSticky && (
              <div className="flex flex-col h-full gap-1.5 overflow-hidden">
                {node.content && (
                  <div className="leading-snug line-clamp-5 opacity-90 space-y-0.5">
                    {node.content.split(/\r?\n/).map((line, idx) => {
                      const mdCheck = line.match(/^\s*[-*]\s+\[([ xX])\]\s+(.*)$/);
                      if (mdCheck) {
                        const checked = mdCheck[1].toLowerCase() === 'x';
                        return (
                          <button
                            key={idx}
                            type="button"
                            onPointerDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (node.locked) return;
                              const lines = node.content.split(/\r?\n/);
                              lines[idx] = line.replace(
                                /^(\s*[-*]\s+\[)[ xX](\])/,
                                `$1${checked ? ' ' : 'x'}$2`,
                              );
                              onUpdateNode({ ...node, content: lines.join('\n'), updatedAt: Date.now() }, true);
                            }}
                            className="flex items-center gap-1.5 text-left hover:opacity-80 w-full"
                          >
                            {checked ? (
                              <CheckSquare className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                            ) : (
                              <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            )}
                            <span className={`truncate ${checked ? 'line-through opacity-55' : ''}`}>
                              {mdCheck[2]}
                            </span>
                          </button>
                        );
                      }
                      return (
                        <p key={idx} className="whitespace-pre-wrap">
                          {line}
                        </p>
                      );
                    })}
                  </div>
                )}
                {node.checklist.length > 0 && (
                  <div className="flex flex-col gap-1 overflow-hidden">
                    {node.checklist.slice(0, 4).map((item) => (
                      <button
                        key={item.id}
                        type="button"
                        onPointerDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (node.locked) return;
                          onUpdateNode(
                            {
                              ...node,
                              checklist: node.checklist.map((c) =>
                                c.id === item.id ? { ...c, checked: !c.checked } : c
                              ),
                              updatedAt: Date.now(),
                            },
                            true,
                          );
                        }}
                        className="flex items-center gap-1.5 text-left hover:opacity-80"
                      >
                        {item.checked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                        ) : (
                          <Square className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        )}
                        <span className={`truncate ${item.checked ? 'line-through opacity-55' : ''}`}>
                          {item.text}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
                {node.tags.length > 0 && (
                  <div className="mt-auto flex flex-wrap gap-1">
                    {node.tags.slice(0, 3).map((tag) => (
                      <span
                        key={tag}
                        style={{ backgroundColor: `${node.colorHex}28` }}
                        className={`px-1.5 py-0.5 rounded text-[10px] ${textSecondary}`}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            )}

            {node.type === 'IMAGE' && (() => {
              const imgSrc = imageUrl || (node.content?.startsWith('data:image/') ? node.content : null);
              return (
                <div className="flex flex-col h-full gap-1">
                  <div className="flex-1 min-h-0 rounded-md overflow-hidden bg-slate-100 flex items-center justify-center">
                    {imgSrc ? (
                      <img src={imgSrc} alt={node.title} className="w-full h-full object-contain" draggable={false} />
                    ) : (
                      <ImageIcon className="w-8 h-8 opacity-40" />
                    )}
                  </div>
                  {node.content && !node.content.startsWith('data:image/') && (
                    <p className={`truncate text-[10.5px] ${textSecondary}`}>{node.content}</p>
                  )}
                </div>
              );
            })()}

            {node.type === 'PDF' && (
              <div className="flex flex-col h-full gap-1.5">
                <div
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenPdfFullscreen(node.id);
                  }}
                  className="flex-1 min-h-0 rounded bg-white flex items-center justify-center overflow-hidden cursor-pointer relative"
                >
                  {pdfPreviewUrl ? (
                    <img src={pdfPreviewUrl} alt="PDF Page" className="w-full h-full object-contain" draggable={false} />
                  ) : (
                    <FileText className="w-8 h-8 text-rose-500" />
                  )}
                  <span className="absolute top-1 right-1 p-1 rounded bg-black/60 text-white">
                    <Maximize2 className="w-3 h-3" />
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px]">
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (node.pdfPage > 0) onUpdateNode({ ...node, pdfPage: node.pdfPage - 1 }, false);
                    }}
                    className="p-0.5 rounded hover:bg-slate-500/20"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className={textSecondary}>
                    Page {node.pdfPage + 1} / {Math.max(1, node.pdfPageCount)}
                  </span>
                  <button
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (node.pdfPage + 1 < node.pdfPageCount) {
                        onUpdateNode({ ...node, pdfPage: node.pdfPage + 1 }, false);
                      }
                    }}
                    className="p-0.5 rounded hover:bg-slate-500/20"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {node.type === 'CODE' && (
              <div className="flex flex-col h-full gap-1">
                <div className="flex items-center justify-between text-[10px]">
                  <span className="px-1.5 py-0.5 rounded bg-slate-700/80 text-sky-300 font-bold uppercase">
                    {node.codeLanguage}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyText(node.content);
                      }}
                      className="p-0.5 rounded hover:bg-slate-500/25"
                      title="Copy code"
                      aria-label="Copy code"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <pre className="flex-1 min-h-0 rounded-md bg-[#16181D] p-2 font-mono text-[10.5px] leading-relaxed overflow-auto text-left">
                  <code>{highlightCode(node.content, node.codeLanguage)}</code>
                </pre>
              </div>
            )}

            {node.type === 'VOICE' && (
              <div className="flex items-center gap-2.5 h-full">
                {audioUrl && (
                  <audio
                    ref={audioRef}
                    src={audioUrl}
                    onTimeUpdate={(e) => {
                      const el = e.currentTarget;
                      if (el.duration > 0) setAudioProgress(el.currentTime / el.duration);
                    }}
                    onEnded={() => {
                      setIsPlayingAudio(false);
                      setAudioProgress(0);
                    }}
                  />
                )}
                <button
                  onPointerDown={(e) => e.stopPropagation()}
                  onClick={togglePlayAudio}
                  style={{ backgroundColor: node.colorHex }}
                  className="w-9 h-9 rounded-full flex items-center justify-center text-white shrink-0 shadow"
                >
                  {isPlayingAudio ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                </button>
                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <div className="flex items-center gap-0.5 h-7">
                    {(node.waveform ?? Array.from({ length: 22 }, (_, i) => 0.25 + ((i * 19) % 7) / 10)).map(
                      (amp, i, arr) => {
                        const active = isPlayingAudio && i / arr.length <= audioProgress;
                        return (
                          <div
                            key={i}
                            style={{
                              height: `${Math.max(18, Math.min(100, amp * 100))}%`,
                              backgroundColor: active ? node.colorHex : 'rgba(148,163,184,0.45)',
                            }}
                            className="flex-1 rounded-sm"
                          />
                        );
                      }
                    )}
                  </div>
                  <span className={`text-[10.5px] ${textSecondary}`}>
                    {Math.max(1, Math.round(node.audioDurationMs / 1000))}s voice memo
                  </span>
                </div>
              </div>
            )}

            {node.type === 'SHAPE' && (
              <div
                style={{
                  fontSize: `${node.fontSize ?? 13}px`,
                  fontWeight: node.fontWeight ?? 'bold',
                  fontFamily: node.fontFamily || 'Inter, sans-serif',
                  textAlign: node.textAlign || 'center',
                  color: node.textColorHex || undefined,
                }}
                className="w-full h-full flex items-center justify-center relative z-10 px-2"
              >
                {inlineEditing ? (
                  <textarea
                    autoFocus
                    rows={Math.max(1, Math.min(6, inlineTitle.split('\n').length))}
                    value={inlineTitle}
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    onFocus={(e) => {
                      const el = e.currentTarget;
                      el.setSelectionRange(el.value.length, el.value.length);
                    }}
                    onChange={(e) => setInlineTitle(e.target.value)}
                    onBlur={() => {
                      if (cancelEditRef.current) {
                        cancelEditRef.current = false;
                        return;
                      }
                      setInlineEditing(false);
                      if (inlineTitle !== node.title) {
                        onUpdateNode({ ...node, title: inlineTitle, updatedAt: Date.now() }, true);
                      }
                    }}
                    onKeyDown={(e) => {
                      e.stopPropagation();
                      if (e.key === 'Escape' || (e.key === 'Enter' && !e.shiftKey)) {
                        e.preventDefault();
                        (e.target as HTMLTextAreaElement).blur();
                      }
                    }}
                    style={{
                      fontSize: 'inherit',
                      fontWeight: 'inherit',
                      fontFamily: 'inherit',
                      textAlign: 'inherit',
                    }}
                    className="w-full bg-transparent text-inherit border-0 outline-none ring-0 shadow-none resize-none overflow-hidden leading-snug p-0 m-0"
                  />
                ) : (
                  <span className="whitespace-pre-wrap leading-snug break-words w-full">{node.title}</span>
                )}
              </div>
            )}

            {node.type === 'FRAME' && (() => {
              const ck = node.containerKind || 'FRAME';
              return (
                <div className="flex flex-col justify-between h-full relative">
                  {ck === 'SWIMLANE' || ck === 'MULTILANE_POOL' ? (
                    <div className={`flex-1 border ${darkTheme ? 'border-slate-600' : 'border-[#CBD5E1]'} rounded overflow-hidden flex flex-col text-[10px]`}>
                      {['Lane 1 · Intake', 'Lane 2 · Process', ...(ck === 'MULTILANE_POOL' ? ['Lane 3 · QA & Ship'] : [])].map((ln, idx) => (
                        <div key={ln} className={`flex-1 flex items-center px-2 ${idx > 0 ? `border-t ${darkTheme ? 'border-slate-600' : 'border-[#CBD5E1]'}` : ''}`}>
                          <span className={`font-semibold ${darkTheme ? 'text-slate-300' : 'text-[#475569]'}`}>{ln}</span>
                        </div>
                      ))}
                    </div>
                  ) : ck === 'TABLE' || ck === 'DYNAMIC_TABLE' ? (
                    <div className={`flex-1 border ${darkTheme ? 'border-slate-600 text-slate-200' : 'border-[#CBD5E1] text-slate-900'} rounded overflow-hidden grid grid-cols-3 grid-rows-3 text-[10px]`}>
                      {['Item', 'Owner', 'Status', 'Task A', 'Design', 'Active', 'Task B', 'Eng', 'Review'].map((cell, idx) => (
                        <div
                          key={idx}
                          className={`px-2 py-1 ${darkTheme ? 'border-slate-700' : 'border-[#E2E8F0]'} border-r border-b truncate ${
                            idx < 3 ? (darkTheme ? 'bg-slate-800 font-bold text-slate-100' : 'bg-[#F8FAFC] font-bold text-slate-900') : ''
                          }`}
                        >
                          {cell}
                        </div>
                      ))}
                    </div>
                  ) : ck === 'TIMELINE' ? (
                    <div className="flex-1 flex flex-col justify-center px-3">
                      <div className="relative h-1 bg-[#2888FA]/30 rounded-full my-3">
                        <div className={`absolute inset-x-0 -top-1.5 flex justify-between text-[10px] font-bold ${darkTheme ? 'text-slate-200' : 'text-[#1E293B]'}`}>
                          {['Q1', 'Q2', 'Q3', 'Q4'].map((q) => (
                            <span key={q} className="flex flex-col items-center gap-1">
                              <span className="w-3.5 h-3.5 rounded-full bg-[#2888FA] border-2 border-white shadow" />
                              <span>{q}</span>
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  ) : ck === 'TEXTPAD' ? (
                    <div className={`flex-1 rounded border p-2.5 text-[11px] whitespace-pre-wrap ${
                      darkTheme ? 'bg-amber-950/35 border-amber-700/50 text-amber-100' : 'bg-[#FFFBEB] border-[#FDE68A] text-[#374151]'
                    }`}>
                      {node.content || '• Meeting notes & key takeaways\n• Action items\n• Decisions'}
                    </div>
                  ) : (
                    <div className="flex-1 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          onOpenSubBoard(node);
                        }}
                        className="px-2.5 py-1 rounded-lg bg-[#2888FA]/10 text-[#1071E5] text-[11px] font-medium hover:bg-[#2888FA]/20 flex items-center gap-1"
                      >
                        <FolderOpen className="w-3 h-3" /> Open Sub-Board
                      </button>
                    </div>
                  )}

                  {/* Bottom-right Lucidchart "Grid layout" button inside Frame */}
                  {!readOnly && (ck === 'FRAME' || ck === 'GRID_FRAME' || ck === 'CONTAINER') && (
                    <button
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onGridLayoutFrame?.(node);
                      }}
                      className="self-end mt-1 px-2.5 py-1 rounded border border-[#DFE3E8] bg-white hover:bg-[#FAFBFC] text-[#282C33] text-[11px] font-medium shadow-xs flex items-center gap-1.5"
                      title="Auto-arrange cards inside frame into a clean grid"
                    >
                      <LayoutGrid className="w-3.5 h-3.5 text-[#4B5563]" />
                      <span>Grid layout</span>
                    </button>
                  )}
                </div>
              );
            })()}
          </div>
        )}
      </div>
      )}

      {/* Dot Voting Badge (Miro Facilitation Mode) */}
      {(votingActive || (node.votes ?? 0) > 0) && !presentationActive && (
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            if (votingActive && onVoteNode) onVoteNode(node.id);
          }}
          style={{ transform: 'scale(var(--inv-zoom, 1))', transformOrigin: 'top right' }}
          className={`absolute -top-3 right-5 px-2 py-0.5 rounded-full text-[11px] font-bold shadow-md border flex items-center gap-1 z-30 transition-transform ${
            votingActive ? 'hover:scale-110 cursor-pointer' : 'cursor-default'
          } ${
            (node.votes ?? 0) > 0
              ? 'bg-[#FA7811] text-white border-white'
              : 'bg-white text-[#282C33] border-[#CED4DB]'
          }`}
          title={votingActive ? 'Click to vote (+1)' : `${node.votes} votes`}
        >
          <span>👍</span>
          <span>{node.votes ?? 0}</span>
        </button>
      )}

      {/* Lucidchart 4 Corner Resize Handles + Rotation Handle */}
      {isSelected && !presentationActive && !node.locked && !readOnly && (
        <>
          <div
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              onResizeStartNode(node.id, 'SE', e);
            }}
            style={{ transform: 'scale(var(--inv-zoom, 1))' }}
            className="absolute -bottom-1.5 -right-1.5 w-3 h-3 rounded-[2px] bg-white border-[1.5px] border-[#2888FA] cursor-nwse-resize shadow-xs z-20"
            title="Drag to resize"
          />
          <div
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              onResizeStartNode(node.id, 'NW', e);
            }}
            style={{ transform: 'scale(var(--inv-zoom, 1))' }}
            className="absolute -top-1.5 -left-1.5 w-2.5 h-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2888FA] cursor-nwse-resize shadow-xs z-20"
            title="Drag to resize"
          />
          <div
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              onResizeStartNode(node.id, 'NE', e);
            }}
            style={{ transform: 'scale(var(--inv-zoom, 1))' }}
            className="absolute -top-1.5 -right-1.5 w-2.5 h-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2888FA] cursor-nesw-resize shadow-xs z-20"
            title="Drag to resize"
          />
          <div
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              e.stopPropagation();
              onResizeStartNode(node.id, 'SW', e);
            }}
            style={{ transform: 'scale(var(--inv-zoom, 1))' }}
            className="absolute -bottom-1.5 -left-1.5 w-2.5 h-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2888FA] cursor-nesw-resize shadow-xs z-20"
            title="Drag to resize"
          />
          {onRotateStartNode && (
            <button
              onPointerDown={(e) => {
                if (e.button !== 0) return;
                e.stopPropagation();
                onRotateStartNode(node.id, e);
              }}
              style={{ transform: 'scale(var(--inv-zoom, 1))' }}
              className="absolute -top-6 -left-6 w-4 h-4 rounded-full bg-white/95 hover:bg-[#EFF6FF] text-[#2888FA] flex items-center justify-center cursor-grab shadow-xs z-20"
              title="Drag to rotate"
              aria-label="Drag to rotate"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </>
      )}

      {/* Edge Ports (visible on selection, hover, or during active connection; unobstructed above toolbar) */}
      {!presentationActive && !isDivider && !readOnly && (
        <>
          {(['TOP', 'RIGHT', 'BOTTOM', 'LEFT'] as PortSide[]).map((port) => {
            const isSnapHit = snapPort === port;
            const posClass =
              port === 'TOP'
                ? '-top-4 left-1/2'
                : port === 'RIGHT'
                  ? '-right-4 top-1/2'
                  : port === 'BOTTOM'
                    ? '-bottom-4 left-1/2'
                    : '-left-4 top-1/2';
            const portTransform =
              port === 'TOP' || port === 'BOTTOM'
                ? 'translateX(-50%) scale(var(--inv-zoom, 1))'
                : 'translateY(-50%) scale(var(--inv-zoom, 1))';
            const visClass =
              isSnapHit || isSelected || connectToolActive
                ? 'opacity-100'
                : 'opacity-0 group-hover:opacity-100';
            return (
              <div
                key={port}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  onStartConnect(node.id, port, portWorldPosition(node, port), e);
                }}
                style={{ transform: portTransform }}
                title={`Drag from ${port.toLowerCase()} port to connect`}
                className={`atlas-port absolute ${posClass} ${visClass} w-3.5 h-3.5 rounded-full ${
                  isSnapHit
                    ? 'bg-[#2888FA] ring-4 ring-[#2888FA]/30'
                    : 'bg-[#BFDBFE] hover:bg-[#2888FA]'
                } border-[1.5px] border-[#2888FA] cursor-crosshair shadow-xs z-20 before:content-[''] before:absolute before:-inset-1.5`}
              />
            );
          })}
        </>
      )}
    </div>
  );
};

export const NodeCard = memo(NodeCardInner, (prev, next) => {
  return (
    prev.node === next.node &&
    prev.darkTheme === next.darkTheme &&
    prev.isSelected === next.isSelected &&
    prev.isDimmed === next.isDimmed &&
    prev.backlinksCount === next.backlinksCount &&
    prev.presentationActive === next.presentationActive &&
    prev.votingActive === next.votingActive &&
    prev.passThrough === next.passThrough &&
    prev.readOnly === next.readOnly &&
    prev.connectToolActive === next.connectToolActive &&
    prev.snapPort === next.snapPort &&
    prev.autoEditNodeId === next.autoEditNodeId
  );
});
