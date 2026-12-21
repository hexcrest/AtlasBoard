import React, { memo, useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  Square,
} from 'lucide-react';
import { dbStore } from '../storage/indexedDb';
import { renderPdfPageToDataUrl } from '../utils/pdfHelper';
import { highlightCode } from '../utils/syntaxHighlight';
import { CanvasNode, PortSide } from '../types';
import { portWorldPosition } from '../utils/transformEngine';

interface NodeCardProps {
  node: CanvasNode;
  zoom: number;
  pan: { x: number; y: number };
  darkTheme: boolean;
  isSelected: boolean;
  isDimmed: boolean;
  backlinksCount: number;
  presentationActive: boolean;
  votingActive?: boolean;
  onVoteNode?: (id: string) => void;
  onSelect: (id: string, additive: boolean) => void;
  onDragStartNode: (id: string, e: React.PointerEvent) => void;
  onResizeStartNode: (id: string, e: React.PointerEvent) => void;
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
  zoom,
  pan,
  darkTheme,
  isSelected,
  isDimmed,
  backlinksCount,
  presentationActive,
  votingActive,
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
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState<string | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioProgress, setAudioProgress] = useState(0);
  const [inlineEditing, setInlineEditing] = useState(false);
  const [inlineTitle, setInlineTitle] = useState(node.title);
  const [inlineBody, setInlineBody] = useState(node.content);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const longPressTimer = useRef<number | null>(null);

  useEffect(() => {
    let revokedUrl: string | null = null;
    let cancelled = false;
    if (!node.mediaId) return;

    (async () => {
      const rec = await dbStore.getMedia(node.mediaId!);
      if (!rec || cancelled) return;
      if (node.type === 'IMAGE') {
        const u = URL.createObjectURL(rec.blob);
        revokedUrl = u;
        setImageUrl(u);
      } else if (node.type === 'VOICE') {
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
      audio.play().catch(() => {});
      setIsPlayingAudio(true);
    }
  };

  const screenX = node.x * zoom + pan.x;
  const screenY = node.y * zoom + pan.y;
  const w = node.width * zoom;
  const h = node.height * zoom;
  const uiScale = Math.min(1.45, Math.max(0.45, zoom));

  const isSticky = node.type === 'NOTE' && !!node.stickyFillHex;
  const isTextNode = node.type === 'TEXT';
  const isDivider = node.type === 'DIVIDER';
  const isFrameNode = node.type === 'FRAME';
  const shapeFill = node.fillHex || (node.colorHex === '#FFFFFF' ? '#FFFFFF' : '#FFFFFF');
  const shapeStroke = node.borderColorHex || (node.colorHex === '#2888FA' ? '#334155' : node.colorHex);
  const strokeDash = node.borderStyle === 'dashed' ? '6 4' : node.borderStyle === 'dotted' ? '2 3' : undefined;
  const cardBg = isTextNode || isDivider
    ? 'transparent'
    : isSticky
      ? node.stickyFillHex!
      : isFrameNode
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
      : isSticky
        ? 'rgba(15,23,42,0.12)'
        : isFrameNode
          ? darkTheme
            ? '#64748B'
            : '#18191D'
          : darkTheme
            ? '#3F424B'
            : '#DCE2EC';

  const textPrimary = isSticky
    ? node.stickyFillHex === '#334155' || node.stickyFillHex === '#0B0B0D' || node.stickyFillHex === '#000000'
      ? 'text-white'
      : 'text-slate-900'
    : node.type === 'SHAPE' || isFrameNode
      ? darkTheme && isFrameNode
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
        transform: `translate3d(${screenX}px, ${screenY}px, 0)${node.rotation ? ` rotate(${node.rotation}deg)` : ''}`,
        width: w,
        height: h,
        opacity: isDimmed ? 0.22 : 1,
        willChange: 'transform',
      }}
      className="absolute top-0 left-0 select-none group"
      onPointerDown={(e) => {
        if (inlineEditing) return;
        if (e.button === 2) {
          // Right-click selects the card cleanly (do not stop marquee if user drags; handle in canvas or select immediately)
          e.stopPropagation();
          onSelect(node.id, e.shiftKey || e.ctrlKey || e.metaKey);
          return;
        }
        if (e.button !== 0) return;
        e.stopPropagation();
        onSelect(node.id, e.shiftKey || e.ctrlKey || e.metaKey);
        if (!node.locked) onDragStartNode(node.id, e);
        longPressTimer.current = window.setTimeout(() => {
          onSpotlightToggle(node.id);
        }, 650);
      }}
      onContextMenu={(e) => e.preventDefault()}
      onPointerMove={() => {
        if (longPressTimer.current) {
          clearTimeout(longPressTimer.current);
          longPressTimer.current = null;
        }
      }}
      onPointerUp={() => {
        if (longPressTimer.current) {
          clearTimeout(longPressTimer.current);
          longPressTimer.current = null;
        }
      }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        if (node.type === 'FRAME') onOpenSubBoard(node);
        else if (node.type === 'PDF') onOpenPdfFullscreen(node.id);
        else if (node.type === 'SHAPE' || node.type === 'TEXT' || isSticky) {
          setInlineTitle(node.title);
          setInlineBody(node.content);
          setInlineEditing(true);
        } else onOpenEditor(node.id);
      }}
    >
      {/* Lucidchart Dark Floating Frame Label Pill (image8.png) */}
      {isFrameNode && (
        <div
          onPointerDown={(e) => {
            if (e.button === 0 && !node.locked) {
              e.stopPropagation();
              onSelect(node.id, e.shiftKey || e.ctrlKey || e.metaKey);
              onDragStartNode(node.id, e);
            }
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onOpenEditor(node.id);
          }}
          className="absolute -top-6 left-0 px-2.5 py-0.5 rounded-t bg-[#0F1115] text-white text-[12px] font-medium shadow-xs cursor-grab active:cursor-grabbing flex items-center gap-1.5 z-20"
        >
          <span>{node.title || 'Frame 1'}</span>
          {node.locked && <Lock className="w-3 h-3 opacity-80" />}
        </div>
      )}

      {/* Lucidchart Outer Blue Selection Bounding Frame (image9.png / image10.png) */}
      {isSelected && !presentationActive && (
        <div className="pointer-events-none absolute -inset-[1px] border-[1.5px] border-[#2888FA] z-10" />
      )}

      {/* Divider Rendering */}
      {isDivider && (
        <div className="w-full h-full flex items-center justify-center">
          {node.dividerOrientation === 'VERTICAL' ? (
            <div style={{ backgroundColor: node.borderColorHex || '#334155' }} className="w-[2.5px] h-full rounded-full" />
          ) : (
            <div style={{ backgroundColor: node.borderColorHex || '#334155' }} className="h-[2.5px] w-full rounded-full" />
          )}
        </div>
      )}

      {/* Main Card Surface */}
      {!isDivider && (
      <div
        style={{
          backgroundColor: isCustomVectorShape ? 'transparent' : cardBg,
          borderColor: isCustomVectorShape ? 'transparent' : borderColor,
          borderWidth: isCustomVectorShape || isTextNode ? 0 : isFrameNode ? 2 : isSticky ? 1 : 1,
          borderRadius: isCircle
            ? '9999px'
            : isSticky
              ? `${3 * uiScale}px`
              : isFrameNode
                ? '2px'
                : `${8 * uiScale}px`,
        }}
        className={`w-full h-full overflow-hidden flex flex-col ${
          isCustomVectorShape || isTextNode
            ? ''
            : isSticky
              ? 'border shadow-[0_8px_18px_-4px_rgba(15,23,42,0.22)]'
              : isFrameNode
                ? 'border shadow-xs'
                : 'border shadow-md'
        } transition-opacity relative`}
      >
        {isCustomVectorShape && (
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
            {node.shapeKind === 'RECTANGLE' && (
              <rect x="2.5" y="2.5" width="95" height="95" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'ROUNDED_RECT' && (
              <rect x="2.5" y="2.5" width="95" height="95" rx="14" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'CIRCLE' && (
              <ellipse cx="50" cy="50" rx="47" ry="47" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'DIAMOND' && (
              <polygon points="50,3 97,50 50,97 3,50" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'TRIANGLE' && (
              <polygon points="50,4 96,95 4,95" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'PILL' && (
              <rect x="3" y="6" width="94" height="88" rx="44" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'CLOUD' && (
              <path d="M22 76h55a16 16 0 0 0 3-31.6A22 22 0 0 0 37 32a17 17 0 0 0-15 44Z" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'STAR' && (
              <polygon points="50,4 61,35 95,38 69,60 77,94 50,76 23,94 31,60 5,38 39,35" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'RIGHT_ARROW' && (
              <polygon points="4,28 62,28 62,8 96,50 62,92 62,72 4,72" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'DOUBLE_ARROW' && (
              <polygon points="4,50 28,12 28,32 72,32 72,12 96,50 72,88 72,68 28,68 28,88" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'PARALLELOGRAM' && (
              <polygon points="16,4 97,4 84,96 3,96" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'HEXAGON' && (
              <polygon points="20,4 80,4 97,50 80,96 20,96 3,50" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'OCTAGON' && (
              <polygon points="30,4 70,4 96,30 96,70 70,96 30,96 4,70 4,30" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'CALLOUT' && (
              <path d="M5 6h90v66H44L20 94V72H5V6Z" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
            )}
            {node.shapeKind === 'DATABASE' && (
              <>
                <path d="M4,18 L4,82 A46,14 0 0,0 96,82 L96,18" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
                <ellipse cx="50" cy="18" rx="46" ry="14" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
              </>
            )}
            {node.shapeKind === 'DOCUMENT' && (
              <>
                <rect x="4" y="6" width="92" height="88" fill={shapeFill} stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 2} strokeDasharray={strokeDash} />
                <line x1="16" y1="6" x2="16" y2="94" stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 1.8} />
                <line x1="84" y1="6" x2="84" y2="94" stroke={node.borderStyle === 'none' ? 'none' : shapeStroke} strokeWidth={node.borderWidth ?? 1.8} />
              </>
            )}
            {node.shapeKind === 'BRACE' && (
              <path d="M22 6c10 0 14 6 14 18v14c0 8 4 12 12 12-8 0-12 4-12 12v14c0 12-4 18-14 18" fill="none" stroke={shapeStroke} strokeWidth={node.borderWidth ?? 2.5} strokeLinecap="round" />
            )}
          </svg>
        )}

        {/* Header Bar (for non-shape, non-sticky, non-text, non-frame nodes) */}
        {node.type !== 'SHAPE' && node.type !== 'TEXT' && !isSticky && !isFrameNode && (
          <div
            style={{
              backgroundColor: node.colorHex,
              padding: `${4 * uiScale}px ${8 * uiScale}px`,
              fontSize: `${12 * uiScale}px`,
            }}
            className="flex items-center gap-1.5 text-slate-950 font-bold shrink-0 cursor-grab active:cursor-grabbing"
          >
            {node.slideOrder != null && (
              <span className="px-1.5 py-0.5 rounded bg-black/30 text-white text-[10px]">
                #{node.slideOrder}
              </span>
            )}
            <span className="truncate flex-1">{node.title || node.type}</span>
            {zoom > 0.35 && (
              <div className="flex items-center gap-1 shrink-0">
                {backlinksCount > 0 && <span className="text-[10px]">🔗{backlinksCount}</span>}
                {node.type === 'FRAME' ? (
                  <button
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
            )}
          </div>
        )}

        {/* Body */}
        {zoom >= 0.22 && (
          <div
            style={{ padding: `${8 * uiScale}px`, fontSize: `${11.5 * uiScale}px` }}
            className={`flex-1 min-h-0 flex flex-col overflow-hidden ${textPrimary}`}
          >
            {node.type === 'TEXT' && (
              <div
                style={{
                  fontSize: `${(node.fontSize ?? 14) * uiScale}px`,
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
                    autoFocus
                    value={inlineTitle}
                    onChange={(e) => setInlineTitle(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        (e.target as HTMLTextAreaElement).blur();
                      }
                    }}
                    onBlur={() => {
                      setInlineEditing(false);
                      onUpdateNode({ ...node, title: inlineTitle, updatedAt: Date.now() }, true);
                    }}
                    className="w-full h-full bg-white/95 text-slate-900 rounded px-2 py-1 outline-none border border-[#2888FA] resize-none"
                  />
                ) : (
                  <div className={`whitespace-pre-wrap leading-snug w-full ${node.title === 'Type something' ? 'text-[#9CA3AF]' : ''}`}>
                    {node.title || 'Type something'}
                  </div>
                )}
              </div>
            )}

            {node.type === 'NOTE' && isSticky && (
              <div className="flex flex-col h-full justify-center items-center text-center px-1">
                {inlineEditing ? (
                  <textarea
                    autoFocus
                    value={inlineBody || inlineTitle}
                    onChange={(e) => {
                      setInlineTitle(e.target.value);
                      setInlineBody(e.target.value);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        (e.target as HTMLTextAreaElement).blur();
                      }
                    }}
                    onBlur={() => {
                      setInlineEditing(false);
                      onUpdateNode({ ...node, title: inlineTitle, content: inlineBody, updatedAt: Date.now() }, true);
                    }}
                    className="w-full h-full bg-white/80 text-slate-900 rounded p-1.5 text-center outline-none border border-[#2888FA] resize-none"
                  />
                ) : (
                  <div
                    style={{ fontSize: `${(node.fontSize ?? 14) * uiScale}px` }}
                    className="font-medium whitespace-pre-wrap leading-snug break-words w-full"
                  >
                    {node.content || node.title || 'Double-click sticky'}
                  </div>
                )}
              </div>
            )}

            {node.type === 'NOTE' && !isSticky && (
              <div className="flex flex-col h-full gap-1.5 overflow-hidden">
                {node.content && (
                  <p className="whitespace-pre-wrap leading-snug line-clamp-5 opacity-90">
                    {node.content}
                  </p>
                )}
                {node.checklist.length > 0 && (
                  <div className="flex flex-col gap-1 overflow-hidden">
                    {node.checklist.slice(0, 4).map((item) => (
                      <button
                        key={item.id}
                        onClick={(e) => {
                          e.stopPropagation();
                          onUpdateNode({
                            ...node,
                            checklist: node.checklist.map((c) =>
                              c.id === item.id ? { ...c, checked: !c.checked } : c
                            ),
                          });
                        }}
                        className="flex items-center gap-1.5 text-left hover:opacity-80"
                      >
                        {item.checked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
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
                      onClick={(e) => {
                        e.stopPropagation();
                        onCopyText(node.content);
                      }}
                      className="p-0.5 rounded hover:bg-slate-500/25"
                      title="Copy code"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <pre className="flex-1 min-h-0 rounded-md bg-[#16181D] p-2 font-mono text-[10.5px] leading-relaxed overflow-auto text-left">
                  <code>{highlightCode(node.content)}</code>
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
                  fontSize: `${(node.fontSize ?? 13) * uiScale}px`,
                  fontWeight: node.fontWeight ?? 'bold',
                  color: node.textColorHex || undefined,
                }}
                className="w-full h-full flex items-center justify-center text-center relative z-10 px-2"
              >
                {inlineEditing ? (
                  <input
                    autoFocus
                    value={inlineTitle}
                    onChange={(e) => setInlineTitle(e.target.value)}
                    onBlur={() => {
                      setInlineEditing(false);
                      if (inlineTitle !== node.title) {
                        onUpdateNode({ ...node, title: inlineTitle, updatedAt: Date.now() }, true);
                      }
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      if (e.key === 'Escape') setInlineEditing(false);
                    }}
                    className="w-full text-center bg-white/90 text-slate-900 rounded px-1.5 py-0.5 outline-none border border-[#2888FA]"
                  />
                ) : (
                  node.title
                )}
              </div>
            )}

            {node.type === 'FRAME' && (() => {
              const ck = node.containerKind || 'FRAME';
              return (
                <div className="flex flex-col justify-between h-full relative">
                  {ck === 'SWIMLANE' || ck === 'MULTILANE_POOL' ? (
                    <div className="flex-1 border border-[#CBD5E1] rounded overflow-hidden flex flex-col text-[10px]">
                      {['Lane 1 · Intake', 'Lane 2 · Process', ...(ck === 'MULTILANE_POOL' ? ['Lane 3 · QA & Ship'] : [])].map((ln, idx) => (
                        <div key={ln} className={`flex-1 flex items-center px-2 ${idx > 0 ? 'border-t border-[#CBD5E1]' : ''}`}>
                          <span className="font-semibold text-[#475569]">{ln}</span>
                        </div>
                      ))}
                    </div>
                  ) : ck === 'TABLE' || ck === 'DYNAMIC_TABLE' ? (
                    <div className="flex-1 border border-[#CBD5E1] rounded overflow-hidden grid grid-cols-3 grid-rows-3 text-[10px]">
                      {['Item', 'Owner', 'Status', 'Task A', 'Design', 'Active', 'Task B', 'Eng', 'Review'].map((cell, idx) => (
                        <div
                          key={idx}
                          className={`px-2 py-1 border-[#E2E8F0] border-r border-b truncate ${idx < 3 ? 'bg-[#F8FAFC] font-bold' : ''}`}
                        >
                          {cell}
                        </div>
                      ))}
                    </div>
                  ) : ck === 'TIMELINE' ? (
                    <div className="flex-1 flex flex-col justify-center px-3">
                      <div className="relative h-1 bg-[#2888FA]/30 rounded-full my-3">
                        <div className="absolute inset-x-0 -top-1.5 flex justify-between text-[10px] font-bold text-[#1E293B]">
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
                    <div className="flex-1 rounded bg-[#FFFBEB] border border-[#FDE68A] p-2.5 text-[11px] text-[#374151] whitespace-pre-wrap">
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

                  {/* Bottom-right Lucidchart "Grid layout" button inside Frame (image8.png) */}
                  {(ck === 'FRAME' || ck === 'GRID_FRAME' || ck === 'CONTAINER') && (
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
          className={`absolute -top-2.5 -right-2.5 px-2 py-0.5 rounded-full text-[11px] font-bold shadow-md border flex items-center gap-1 z-30 transition-transform ${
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

      {/* Lucidchart 4 Corner Resize Handles + Rotation Handle (image9.png / image10.png) */}
      {isSelected && !presentationActive && (
        <>
          <div
            onPointerDown={(e) => {
              e.stopPropagation();
              onResizeStartNode(node.id, e);
            }}
            className="absolute -bottom-1.5 -right-1.5 w-3 h-3 rounded-[2px] bg-white border-[1.5px] border-[#2888FA] cursor-nwse-resize shadow-xs z-20"
            title="Drag to resize"
          />
          <div className="pointer-events-none absolute -top-1.5 -left-1.5 w-2.5 h-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2888FA] z-20" />
          <div className="pointer-events-none absolute -top-1.5 -right-1.5 w-2.5 h-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2888FA] z-20" />
          <div className="pointer-events-none absolute -bottom-1.5 -left-1.5 w-2.5 h-2.5 rounded-[2px] bg-white border-[1.5px] border-[#2888FA] z-20" />
          {onRotateStartNode && (
            <button
              onPointerDown={(e) => {
                e.stopPropagation();
                onRotateStartNode(node.id, e);
              }}
              className="absolute -top-5 -left-5 w-4 h-4 rounded-full bg-white/90 hover:bg-[#EFF6FF] text-[#2888FA] flex items-center justify-center cursor-grab z-20"
              title="Drag to rotate"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          )}
        </>
      )}

      {/* Edge Ports (slightly outside border matching Lucidchart screenshot) */}
      {isSelected && zoom >= 0.35 && !presentationActive && !isDivider && (
        <>
          {(['TOP', 'RIGHT', 'BOTTOM', 'LEFT'] as PortSide[]).map((port) => {
            const posClass =
              port === 'TOP'
                ? '-top-4 left-1/2 -translate-x-1/2'
                : port === 'RIGHT'
                  ? '-right-4 top-1/2 -translate-y-1/2'
                  : port === 'BOTTOM'
                    ? '-bottom-4 left-1/2 -translate-x-1/2'
                    : '-left-4 top-1/2 -translate-y-1/2';
            return (
              <div
                key={port}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onStartConnect(node.id, port, portWorldPosition(node, port), e);
                }}
                title={`Drag from ${port.toLowerCase()} port to connect`}
                className={`absolute ${posClass} w-3 h-3 rounded-full bg-[#BFDBFE] hover:bg-[#2888FA] border-[1.5px] border-[#2888FA] cursor-crosshair shadow-xs z-20 hover:scale-125 transition-transform`}
              />
            );
          })}
        </>
      )}
    </div>
  );
};

export const NodeCard = memo(NodeCardInner);
