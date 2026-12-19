import React, { useEffect, useRef, useState } from 'react';
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  Maximize2,
  Pause,
  Play,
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
  aiActive: boolean;
  presentationActive: boolean;
  votingActive?: boolean;
  onVoteNode?: (id: string) => void;
  onSelect: (id: string, additive: boolean) => void;
  onDragStartNode: (id: string, e: React.PointerEvent) => void;
  onResizeStartNode: (id: string, e: React.PointerEvent) => void;
  onStartConnect: (nodeId: string, port: PortSide, worldStart: { x: number; y: number }, e: React.PointerEvent) => void;
  onUpdateNode: (updated: CanvasNode, recordUndo?: boolean) => void;
  onOpenEditor: (id: string) => void;
  onOpenSubBoard: (node: CanvasNode) => void;
  onOpenPdfFullscreen: (id: string) => void;
  onSpotlightToggle: (id: string) => void;
  onCopyText: (text: string) => void;
  onAiCodeAction: (node: CanvasNode, refactor: boolean) => void;
}

export const NodeCard: React.FC<NodeCardProps> = ({
  node,
  zoom,
  pan,
  darkTheme,
  isSelected,
  isDimmed,
  backlinksCount,
  aiActive,
  presentationActive,
  votingActive,
  onVoteNode,
  onSelect,
  onDragStartNode,
  onResizeStartNode,
  onStartConnect,
  onUpdateNode,
  onOpenEditor,
  onOpenSubBoard,
  onOpenPdfFullscreen,
  onSpotlightToggle,
  onCopyText,
  onAiCodeAction,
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
  const cardBg = isTextNode
    ? 'transparent'
    : isSticky
      ? node.stickyFillHex!
      : node.type === 'FRAME'
        ? `${node.colorHex}14`
        : node.type === 'SHAPE'
          ? `${node.colorHex}24`
          : darkTheme
            ? '#2B2D31'
            : '#FFFFFF';

  const borderColor = isSelected
    ? darkTheme
      ? '#38BDF8'
      : '#2888FA'
    : isTextNode
      ? 'transparent'
      : isSticky
        ? 'rgba(15,23,42,0.12)'
        : node.type === 'FRAME'
          ? `${node.colorHex}AA`
          : darkTheme
            ? '#3F424B'
            : '#DCE2EC';

  const textPrimary = isSticky
    ? node.stickyFillHex === '#334155'
      ? 'text-white'
      : 'text-slate-900'
    : darkTheme
      ? 'text-slate-100'
      : 'text-slate-900';
  const textSecondary = darkTheme ? 'text-slate-400' : 'text-slate-500';
  const isCircle = node.type === 'SHAPE' && node.shapeKind === 'CIRCLE';
  const isDiamond = node.type === 'SHAPE' && node.shapeKind === 'DIAMOND';
  const isCustomVectorShape =
    node.type === 'SHAPE' &&
    ['DIAMOND', 'PILL', 'DATABASE', 'DOCUMENT', 'PARALLELOGRAM', 'HEXAGON'].includes(node.shapeKind);

  return (
    <div
      style={{
        transform: `translate(${screenX}px, ${screenY}px)`,
        width: w,
        height: h,
        opacity: isDimmed ? 0.22 : 1,
      }}
      className="absolute top-0 left-0 select-none group"
      onPointerDown={(e) => {
        if (e.button !== 0 || inlineEditing) return;
        e.stopPropagation();
        onSelect(node.id, e.shiftKey || e.ctrlKey || e.metaKey);
        if (!node.locked) onDragStartNode(node.id, e);
        longPressTimer.current = window.setTimeout(() => {
          onSpotlightToggle(node.id);
        }, 650);
      }}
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
      {/* Main Card Surface */}
      <div
        style={{
          backgroundColor: isCustomVectorShape ? 'transparent' : cardBg,
          borderColor: isCustomVectorShape ? 'transparent' : borderColor,
          borderWidth: isCustomVectorShape || (isTextNode && !isSelected) ? 0 : isSelected ? 2 : node.type === 'FRAME' ? 2 : 1,
          borderRadius: isCircle
            ? '9999px'
            : isSticky
              ? `${3 * uiScale}px`
              : node.type === 'SHAPE' && node.shapeKind === 'ROUNDED_RECT'
                ? `${18 * uiScale}px`
                : `${10 * uiScale}px`,
        }}
        className={`w-full h-full overflow-hidden flex flex-col ${
          isCustomVectorShape || isTextNode ? '' : isSticky ? 'border shadow-[0_8px_18px_-4px_rgba(15,23,42,0.22)]' : 'border shadow-md'
        } transition-opacity relative`}
      >
        {isCustomVectorShape && (
          <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none">
            {node.shapeKind === 'DIAMOND' && (
              <polygon
                points="50,3 97,50 50,97 3,50"
                fill={`${node.colorHex}26`}
                stroke={isSelected ? '#2888FA' : node.colorHex}
                strokeWidth="2.5"
              />
            )}
            {node.shapeKind === 'PILL' && (
              <rect
                x="3"
                y="6"
                width="94"
                height="88"
                rx="44"
                fill={`${node.colorHex}26`}
                stroke={isSelected ? '#2888FA' : node.colorHex}
                strokeWidth="2.5"
              />
            )}
            {node.shapeKind === 'PARALLELOGRAM' && (
              <polygon
                points="16,4 97,4 84,96 3,96"
                fill={`${node.colorHex}26`}
                stroke={isSelected ? '#2888FA' : node.colorHex}
                strokeWidth="2.5"
              />
            )}
            {node.shapeKind === 'HEXAGON' && (
              <polygon
                points="20,4 80,4 97,50 80,96 20,96 3,50"
                fill={`${node.colorHex}26`}
                stroke={isSelected ? '#2888FA' : node.colorHex}
                strokeWidth="2.5"
              />
            )}
            {node.shapeKind === 'DATABASE' && (
              <>
                <path
                  d="M4,18 L4,82 A46,14 0 0,0 96,82 L96,18"
                  fill={`${node.colorHex}26`}
                  stroke={isSelected ? '#2888FA' : node.colorHex}
                  strokeWidth="2.5"
                />
                <ellipse
                  cx="50"
                  cy="18"
                  rx="46"
                  ry="14"
                  fill={`${node.colorHex}3D`}
                  stroke={isSelected ? '#2888FA' : node.colorHex}
                  strokeWidth="2.5"
                />
              </>
            )}
            {node.shapeKind === 'DOCUMENT' && (
              <path
                d="M4,5 L96,5 L96,82 Q73,68 50,82 T4,82 Z"
                fill={`${node.colorHex}26`}
                stroke={isSelected ? '#2888FA' : node.colorHex}
                strokeWidth="2.5"
              />
            )}
          </svg>
        )}

        {/* Header Bar (for non-shape, non-sticky, non-text nodes) */}
        {node.type !== 'SHAPE' && node.type !== 'TEXT' && !isSticky && (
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
                  fontSize: `${(node.fontSize ?? 18) * uiScale}px`,
                  fontWeight: node.fontWeight ?? 'bold',
                  color: node.textColorHex || (darkTheme ? '#F1F5F9' : '#282C33'),
                }}
                className="w-full h-full flex items-center"
              >
                {inlineEditing ? (
                  <textarea
                    autoFocus
                    value={inlineTitle}
                    onChange={(e) => setInlineTitle(e.target.value)}
                    onBlur={() => {
                      setInlineEditing(false);
                      onUpdateNode({ ...node, title: inlineTitle, updatedAt: Date.now() }, true);
                    }}
                    className="w-full h-full bg-white/95 text-slate-900 rounded px-2 py-1 outline-none border border-[#2888FA] resize-none"
                  />
                ) : (
                  <div className="whitespace-pre-wrap leading-snug">{node.title || 'Double-click to edit text'}</div>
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

            {node.type === 'IMAGE' && (
              <div className="flex flex-col h-full gap-1">
                <div className="flex-1 min-h-0 rounded-md overflow-hidden bg-black/20 flex items-center justify-center">
                  {imageUrl ? (
                    <img src={imageUrl} alt={node.title} className="w-full h-full object-cover" draggable={false} />
                  ) : (
                    <ImageIcon className="w-8 h-8 opacity-40" />
                  )}
                </div>
                {node.content && <p className={`truncate text-[10.5px] ${textSecondary}`}>{node.content}</p>}
              </div>
            )}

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
                    {aiActive && (
                      <>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onAiCodeAction(node, false);
                          }}
                          className="text-purple-400 hover:underline flex items-center gap-0.5"
                        >
                          <Sparkles className="w-2.5 h-2.5" /> Explain
                        </button>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            onAiCodeAction(node, true);
                          }}
                          className="text-emerald-400 hover:underline"
                        >
                          Refactor
                        </button>
                      </>
                    )}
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

            {node.type === 'FRAME' && (
              <div className="flex flex-col justify-between h-full">
                <p className={`text-[11px] ${textSecondary} line-clamp-3`}>
                  {node.content || 'Double-click to open nested sub-board'}
                </p>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenSubBoard(node);
                  }}
                  className="self-start px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-400 text-[11px] font-medium hover:bg-sky-500/30"
                >
                  Enter Sub-Board →
                </button>
              </div>
            )}
          </div>
        )}
      </div>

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

      {/* Resize Handle */}
      {isSelected && !presentationActive && (
        <div
          onPointerDown={(e) => {
            e.stopPropagation();
            onResizeStartNode(node.id, e);
          }}
          className="absolute -bottom-1.5 -right-1.5 w-4 h-4 rounded bg-sky-400 border-2 border-white cursor-nwse-resize shadow z-20"
          title="Drag to resize"
        />
      )}

      {/* Edge Ports */}
      {isSelected && zoom >= 0.35 && !presentationActive && (
        <>
          {(['TOP', 'RIGHT', 'BOTTOM', 'LEFT'] as PortSide[]).map((port) => {
            const posClass =
              port === 'TOP'
                ? '-top-2 left-1/2 -translate-x-1/2'
                : port === 'RIGHT'
                  ? '-right-2 top-1/2 -translate-y-1/2'
                  : port === 'BOTTOM'
                    ? '-bottom-2 left-1/2 -translate-x-1/2'
                    : '-left-2 top-1/2 -translate-y-1/2';
            return (
              <div
                key={port}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onStartConnect(node.id, port, portWorldPosition(node, port), e);
                }}
                title={`Drag from ${port.toLowerCase()} port to connect`}
                className={`absolute ${posClass} w-3.5 h-3.5 rounded-full bg-sky-400 border-2 border-white cursor-crosshair shadow z-20 hover:scale-125 transition-transform`}
              />
            );
          })}
        </>
      )}
    </div>
  );
};
