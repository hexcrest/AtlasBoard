import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowUpFromLine,
  Calendar,
  CheckCircle2,
  ClipboardPaste,
  Code2,
  Eraser,
  Expand,
  FileText,
  Film,
  Flame,
  Frame as FrameIcon,
  Grid,
  Hand,
  Highlighter,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  Link2,
  MessageCircleMore,
  Mic,
  Monitor,
  MousePointer2,
  Paintbrush,
  PenTool,
  Plus,
  Search,
  Smartphone,
  Smile,
  Sparkles,
  Square,
  StickyNote,
  Table2,
  Wand2,
  X,
} from 'lucide-react';
import {
  CanvasToolMode,
  ConnectorStyle,
  ContainerKind,
  LUCID_PEN_SPECTRUM,
  LUCID_STICKY_FANS,
  PendingPlacement,
  ShapeKind,
} from '../types';
import { ToolTooltip } from './ToolTooltip';
import { extractPasteUrl } from '../utils/linkPreview';

/* ---------- 1. Select Flyout Menu (image5.png) ---------- */
export const LucidSelectMenu: React.FC<{
  toolMode: CanvasToolMode;
  canPaintFormat: boolean;
  onSelectMode: (mode: CanvasToolMode) => void;
  onStartPaintFormat: () => void;
  onClose: () => void;
}> = ({ toolMode, canPaintFormat, onSelectMode, onStartPaintFormat, onClose }) => {
  const items: Array<{ mode: CanvasToolMode; label: string; shortcut: string; icon: React.ReactNode }> = [
    { mode: 'SELECT', label: 'Select', shortcut: 'V', icon: <MousePointer2 className="w-4 h-4" /> },
    { mode: 'PAN', label: 'Pan', shortcut: 'H', icon: <Hand className="w-4 h-4" /> },
    { mode: 'EXPAND', label: 'Expand', shortcut: 'X', icon: <Expand className="w-4 h-4" /> },
    { mode: 'LASER', label: 'Laser pointer', shortcut: 'Z', icon: <Flame className="w-4 h-4" /> },
    { mode: 'CURSOR_CHAT', label: 'Cursor chat', shortcut: '.', icon: <MessageCircleMore className="w-4 h-4" /> },
    { mode: 'FREEHAND_SELECT', label: 'Freehand select', shortcut: 'Ctrl Alt S', icon: <Sparkles className="w-4 h-4" /> },
  ];

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute left-12 top-0 z-[70] w-60 rounded-xl bg-white text-[#282C33] border border-[#DFE3E8] shadow-2xl py-1.5 text-[13px]"
    >
      {items.map((it) => {
        const active = toolMode === it.mode;
        return (
          <button
            key={it.mode}
            onClick={() => {
              onSelectMode(it.mode);
              onClose();
            }}
            className={`w-full px-3.5 py-2 flex items-center justify-between gap-2 text-left transition-colors ${
              active ? 'bg-[#F2F3F5] font-semibold text-[#18191D]' : 'hover:bg-[#FAFBFC]'
            }`}
          >
            <span className="flex items-center gap-2.5 text-[#374151] whitespace-nowrap">
              {it.icon}
              <span>{it.label}</span>
            </span>
            <kbd className="px-1.5 py-0.5 rounded bg-[#F2F3F5] border border-[#E5E7EB] text-[10px] font-mono text-[#6B7280] whitespace-nowrap shrink-0">
              {it.shortcut}
            </kbd>
          </button>
        );
      })}
      <div className="my-1 border-t border-[#E5E7EB]" />
      <button
        disabled={!canPaintFormat && toolMode !== 'PAINT_FORMAT'}
        onClick={() => {
          onStartPaintFormat();
          onClose();
        }}
        className={`w-full px-3.5 py-2 flex items-center gap-2.5 text-left ${
          toolMode === 'PAINT_FORMAT'
            ? 'bg-[#FFF7ED] text-[#AB4200] font-semibold'
            : canPaintFormat
              ? 'hover:bg-[#FAFBFC] text-[#374151]'
              : 'text-[#9CA3AF] cursor-not-allowed'
        }`}
      >
        <Paintbrush className="w-4 h-4" />
        <span>Paint format</span>
      </button>
    </div>
  );
};

/* ---------- 2. Sticky Notes Fanned Drawer (image2.png) ---------- */
export const LucidStickyDrawer: React.FC<{
  onArmSticky: (colorHex: string, text?: string) => void;
  onArmBulkStickies: (lines: string[], colorHex: string) => void;
  onClose: () => void;
}> = ({ onArmSticky, onArmBulkStickies, onClose }) => {
  const [quickText, setQuickText] = useState('');
  const [selectedHex, setSelectedHex] = useState<string>('#FCE038');
  const [showBank, setShowBank] = useState(false);

  const bankPresets = [
    { label: 'User Insight', hex: '#FCE038', text: 'User Insight: ' },
    { label: 'Idea / Hypothesis', hex: '#68ADFA', text: 'Idea: ' },
    { label: 'Action Item', hex: '#3E9C42', text: '[ ] Action item' },
    { label: 'Pain Point / Blocker', hex: '#F86B6B', text: 'Blocker: ' },
    { label: 'Question', hex: '#D68DFB', text: 'Question: ' },
  ];

  const handleSubmitText = () => {
    const lines = quickText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length > 1) {
      onArmBulkStickies(lines, selectedHex);
      onClose();
    } else if (lines.length === 1) {
      onArmSticky(selectedHex, lines[0]);
      onClose();
    }
  };

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute left-12 top-0 z-[70] w-[290px] max-h-[calc(100vh-84px)] overflow-y-auto rounded-xl bg-white text-[#282C33] border border-[#DFE3E8] shadow-2xl p-3.5"
    >
      {/* 4 Curved Sticky Fans */}
      <div className="space-y-3 py-1">
        {LUCID_STICKY_FANS.map((row, rIdx) => (
          <div key={rIdx} className="flex items-center justify-center pt-1 pb-1">
            {row.map((hex, idx) => {
              const norm = (idx - 4) / 4; // -1 .. +1
              const arcY = norm * norm * 8;
              const angle = norm * 10;
              const isSelected = selectedHex.toLowerCase() === hex.toLowerCase();
              return (
                <ToolTooltip key={`${rIdx}-${idx}`} label={quickText.trim() ? 'Pick sticky color' : 'Click board to place sticky'} shortcut={rIdx === 1 && idx === 7 ? 'N' : undefined}>
                  <button
                    onClick={() => {
                      setSelectedHex(hex);
                      if (!quickText.trim()) {
                        onArmSticky(hex);
                        onClose();
                      }
                    }}
                    style={{
                      backgroundColor: hex,
                      transform: `translateY(${arcY}px) rotate(${angle}deg)`,
                      marginLeft: idx === 0 ? 0 : '-6px',
                    }}
                    className={`w-7 h-7 rounded-[2px] border shadow-[0_2px_6px_rgba(15,23,42,0.2)] hover:scale-125 hover:z-20 transition-transform relative ${
                      isSelected ? 'border-[#2888FA] ring-2 ring-[#2888FA]' : 'border-black/15'
                    }`}
                    aria-label={`Sticky Note ${hex}`}
                  />
                </ToolTooltip>
              );
            })}
          </div>
        ))}
      </div>

      {/* Add Stickies Input */}
      <div className="mt-3 pt-2.5 border-t border-[#E5E7EB]">
        <div className="flex items-center gap-2 text-[13px] font-medium text-[#282C33] mb-1.5">
          <StickyNote className="w-4 h-4 text-[#4B5563]" />
          <span>Add stickies to the canvas</span>
        </div>
        <textarea
          rows={quickText.includes('\n') ? 3 : 1}
          value={quickText}
          onChange={(e) => setQuickText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              handleSubmitText();
            }
          }}
          placeholder="Type sticky text & press Enter..."
          className="w-full border-b border-[#9CA3AF] focus:border-[#2888FA] bg-transparent py-1 text-xs outline-none resize-none placeholder:text-[#6B7280]"
        />
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="text-[11px] text-[#6B7280] leading-snug">
            Paste lines to batch-place
          </p>
          {quickText.trim() && (
            <button
              type="button"
              onClick={handleSubmitText}
              className="px-2.5 py-1 rounded bg-[#282C33] text-white text-[11px] font-semibold hover:bg-[#111318] shrink-0"
            >
              Add ({quickText.split(/\r?\n/).filter((l) => l.trim()).length})
            </button>
          )}
        </div>
      </div>

      {/* Footer: Sticky note bank */}
      <div className="mt-3 pt-2.5 border-t border-[#E5E7EB]">
        <button
          onClick={() => setShowBank((v) => !v)}
          className="w-full py-1.5 px-2 rounded-lg hover:bg-[#FAFBFC] flex items-center justify-center gap-2.5 text-[13px] font-medium text-[#282C33]"
        >
          <span className="w-6 h-6 rounded border border-[#E5E7EB] bg-white flex items-center justify-center shadow-2xs">
            <span className="w-3.5 h-3.5 rounded-[1px] bg-[#FCE038] border border-black/20" />
          </span>
          <span>Sticky note bank</span>
        </button>

        {showBank && (
          <div className="mt-2 grid grid-cols-1 gap-1 pt-2 border-t border-[#F2F3F5]">
            {bankPresets.map((bp) => (
              <button
                key={bp.label}
                onClick={() => {
                  onArmSticky(bp.hex, bp.text);
                  onClose();
                }}
                className="w-full px-2.5 py-1.5 rounded-lg hover:bg-[#FAFBFC] flex items-center gap-2 text-left text-xs border border-[#E5E7EB]"
              >
                <span className="w-3.5 h-3.5 rounded-[2px] border border-black/15 shrink-0" style={{ backgroundColor: bp.hex }} />
                <span className="font-medium truncate">{bp.label}</span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ---------- 3. Shapes 4x4 Lucidchart Grid (image4.png) ---------- */
export const LUCID_SHAPE_ITEMS: Array<{
  kind: ShapeKind;
  label: string;
  shortcut?: string;
  svg: React.ReactNode;
}> = [
  {
    kind: 'RECTANGLE',
    label: 'Process',
    shortcut: 'R',
    svg: <rect x="4" y="6" width="16" height="12" fill="none" stroke="currentColor" strokeWidth="1.6" />,
  },
  {
    kind: 'CIRCLE',
    label: 'Circle',
    shortcut: 'O',
    svg: <circle cx="12" cy="12" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" />,
  },
  {
    kind: 'DIAMOND',
    label: 'Decision',
    shortcut: 'D',
    svg: <polygon points="12,4 20,12 12,20 4,12" fill="none" stroke="currentColor" strokeWidth="1.6" />,
  },
  {
    kind: 'TRIANGLE',
    label: 'Triangle',
    svg: <polygon points="12,5 20,19 4,19" fill="none" stroke="currentColor" strokeWidth="1.6" />,
  },
  {
    kind: 'PILL',
    label: 'Terminator',
    svg: <rect x="4" y="7" width="16" height="10" rx="5" fill="none" stroke="currentColor" strokeWidth="1.6" />,
  },
  {
    kind: 'CLOUD',
    label: 'Cloud',
    svg: (
      <path
        d="M7 17h10a3.5 3.5 0 0 0 .5-6.96A4.5 4.5 0 0 0 9 9.5 3.5 3.5 0 0 0 7 17Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    ),
  },
  {
    kind: 'STAR',
    label: 'Star',
    svg: (
      <polygon
        points="12,4 14.3,9.2 20,9.7 15.6,13.4 17,19 12,15.9 7,19 8.4,13.4 4,9.7 9.7,9.2"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    ),
  },
  {
    kind: 'RIGHT_ARROW',
    label: 'Right Arrow',
    svg: (
      <polygon
        points="4,9 14,9 14,6 20,12 14,18 14,15 4,15"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    ),
  },
  {
    kind: 'PARALLELOGRAM',
    label: 'Data / I-O',
    svg: <polygon points="7,6 20,6 17,18 4,18" fill="none" stroke="currentColor" strokeWidth="1.6" />,
  },
  {
    kind: 'HEXAGON',
    label: 'Prepare',
    svg: <polygon points="7,5 17,5 21,12 17,19 7,19 3,12" fill="none" stroke="currentColor" strokeWidth="1.6" />,
  },
  {
    kind: 'OCTAGON',
    label: 'Octagon',
    svg: <polygon points="9,4 15,4 20,9 20,15 15,20 9,20 4,15 4,9" fill="none" stroke="currentColor" strokeWidth="1.6" />,
  },
  {
    kind: 'DOUBLE_ARROW',
    label: 'Double Arrow',
    svg: (
      <polygon
        points="3,12 8,7 8,10 16,10 16,7 21,12 16,17 16,14 8,14 8,17"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
      />
    ),
  },
  {
    kind: 'CALLOUT',
    label: 'Callout',
    svg: (
      <path
        d="M4 6h16v10h-9l-4 3.5V16H4V6Z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
      />
    ),
  },
  {
    kind: 'DATABASE',
    label: 'Database',
    svg: (
      <>
        <ellipse cx="12" cy="7" rx="7" ry="2.8" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <path d="M5 7v10c0 1.55 3.13 2.8 7 2.8s7-1.25 7-2.8V7" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </>
    ),
  },
  {
    kind: 'DOCUMENT',
    label: 'Subroutine',
    svg: (
      <>
        <rect x="4" y="6" width="16" height="12" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <line x1="7.5" y1="6" x2="7.5" y2="18" stroke="currentColor" strokeWidth="1.4" />
        <line x1="16.5" y1="6" x2="16.5" y2="18" stroke="currentColor" strokeWidth="1.4" />
      </>
    ),
  },
  {
    kind: 'BRACE',
    label: 'Brace / Bracket',
    svg: (
      <path
        d="M7 5c2 0 2.5 1 2.5 3v2.5c0 1 .5 1.5 1.5 1.5-1 0-1.5.5-1.5 1.5V16c0 2-.5 3-2.5 3M13 12h6M13 9h4M13 15h4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    ),
  },
];

export const LucidShapesDrawer: React.FC<{
  onArmShape: (kind: ShapeKind, label: string) => void;
  onClose: () => void;
}> = ({ onArmShape, onClose }) => (
  <div
    onPointerDown={(e) => e.stopPropagation()}
    className="absolute left-12 top-0 z-50 w-[228px] rounded-xl bg-white text-[#282C33] border border-[#DFE3E8] shadow-2xl p-3"
  >
    <div className="grid grid-cols-4 gap-1.5">
      {LUCID_SHAPE_ITEMS.map((item) => (
        <ToolTooltip key={item.kind} label={item.label} shortcut={item.shortcut}>
          <button
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(
                'application/atlasboard-shape',
                JSON.stringify({ type: 'SHAPE', shapeKind: item.kind, title: '' }),
              );
            }}
            onClick={() => {
              onArmShape(item.kind, item.label);
              onClose();
            }}
            className="w-11 h-10 rounded-lg hover:bg-[#F2F3F5] active:bg-[#FFF7ED] text-[#282C33] flex items-center justify-center transition-colors"
            aria-label={item.label}
          >
            <svg viewBox="0 0 24 24" className="w-6 h-6">
              {item.svg}
            </svg>
          </button>
        </ToolTooltip>
      ))}
    </div>
  </div>
);

/* ---------- 4. Line Tool Menu (image6.png) ---------- */
export const LucidLineMenu: React.FC<{
  currentStyle: ConnectorStyle;
  onSelectStyle: (style: ConnectorStyle) => void;
  onArmDivider: (orientation: 'HORIZONTAL' | 'VERTICAL') => void;
  onClose: () => void;
}> = ({ currentStyle, onSelectStyle, onArmDivider, onClose }) => {
  const lineItems: Array<{ style: ConnectorStyle; label: string; svg: React.ReactNode }> = [
    {
      style: 'STRAIGHT',
      label: 'Straight line',
      svg: (
        <g stroke="currentColor" strokeWidth="1.6" fill="none">
          <line x1="4" y1="19" x2="19" y2="4" />
          <polygon points="19,4 13,5.5 17.5,10" fill="currentColor" stroke="none" />
        </g>
      ),
    },
    {
      style: 'ORTHOGONAL',
      label: 'Elbow line',
      svg: (
        <g stroke="currentColor" strokeWidth="1.6" fill="none">
          <path d="M4 18 H12 V6 H19" />
          <polygon points="20,6 15,3 15,9" fill="currentColor" stroke="none" />
        </g>
      ),
    },
    {
      style: 'BEZIER',
      label: 'Bendy line',
      svg: (
        <g stroke="currentColor" strokeWidth="1.6" fill="none">
          <path d="M5 18 Q16 18 17 6" />
          <polygon points="17,4 13.5,9 20,9.5" fill="currentColor" stroke="none" />
        </g>
      ),
    },
    {
      style: 'CYCLICAL',
      label: 'Cyclical line',
      svg: (
        <g stroke="currentColor" strokeWidth="1.5" fill="none">
          <path d="M6 11a6 6 0 0 1 11-3.2" />
          <polygon points="18.5,10 14,7.5 17.5,4.5" fill="currentColor" stroke="none" />
          <path d="M18 13a6 6 0 0 1-11 3.2" />
          <polygon points="5.5,14 10,16.5 6.5,19.5" fill="currentColor" stroke="none" />
        </g>
      ),
    },
  ];

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute left-12 top-0 z-[70] w-52 max-h-[calc(100vh-84px)] overflow-y-auto rounded-xl bg-white text-[#282C33] border border-[#DFE3E8] shadow-2xl py-1.5 text-[13px]"
    >
      {lineItems.map((it) => (
        <button
          key={it.style}
          onClick={() => {
            onSelectStyle(it.style);
            onClose();
          }}
          className={`w-full px-3.5 py-2 flex items-center gap-3 text-left ${
            currentStyle === it.style ? 'bg-[#F2F3F5] font-semibold' : 'hover:bg-[#FAFBFC]'
          }`}
        >
          <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0">
            {it.svg}
          </svg>
          <span>{it.label}</span>
        </button>
      ))}
      <div className="my-1 border-t border-[#E5E7EB]" />
      <button
        onClick={() => {
          onArmDivider('HORIZONTAL');
          onClose();
        }}
        className="w-full px-3.5 py-2 flex items-center gap-3 text-left hover:bg-[#FAFBFC]"
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0">
          <line x1="4" y1="12" x2="20" y2="12" stroke="currentColor" strokeWidth="1.6" />
        </svg>
        <span>Horizontal divider</span>
      </button>
      <button
        onClick={() => {
          onArmDivider('VERTICAL');
          onClose();
        }}
        className="w-full px-3.5 py-2 flex items-center gap-3 text-left hover:bg-[#FAFBFC]"
      >
        <svg viewBox="0 0 24 24" className="w-5 h-5 shrink-0">
          <line x1="12" y1="4" x2="12" y2="20" stroke="currentColor" strokeWidth="1.6" />
        </svg>
        <span>Vertical divider</span>
      </button>
    </div>
  );
};

/* ---------- 5. Frames & Structured Containers Menu (Lucidchart-style) ---------- */
export interface LucidContainerPresetItem {
  kind: ContainerKind;
  section: 'FRAMES' | 'CONTAINERS';
  label: string;
  defaultTitle?: string;
  shortcut?: string;
  sizeBadge?: string;
  w: number;
  h: number;
  icon: React.ReactNode;
}

export const LUCID_CONTAINER_ITEMS: LucidContainerPresetItem[] = [
  { kind: 'FRAME', section: 'FRAMES', label: 'Frame (Drag or Click)', defaultTitle: 'Frame', shortcut: 'F', w: 640, h: 420, icon: <FrameIcon className="w-4 h-4 text-[#2888FA]" /> },
  { kind: 'FRAME', section: 'FRAMES', label: 'Presentation 16:9', defaultTitle: 'Slide 16:9', sizeBadge: '960×540', w: 960, h: 540, icon: <Monitor className="w-4 h-4" /> },
  { kind: 'FRAME', section: 'FRAMES', label: 'Slide 4:3', defaultTitle: 'Slide 4:3', sizeBadge: '800×600', w: 800, h: 600, icon: <Monitor className="w-4 h-4" /> },
  { kind: 'FRAME', section: 'FRAMES', label: 'Desktop Screen', defaultTitle: 'Desktop', sizeBadge: '1024×640', w: 1024, h: 640, icon: <Monitor className="w-4 h-4" /> },
  { kind: 'FRAME', section: 'FRAMES', label: 'Mobile Device', defaultTitle: 'Mobile', sizeBadge: '375×720', w: 375, h: 720, icon: <Smartphone className="w-4 h-4" /> },
  { kind: 'FRAME', section: 'FRAMES', label: 'A4 Document', defaultTitle: 'A4 Page', sizeBadge: '595×842', w: 595, h: 842, icon: <FileText className="w-4 h-4" /> },
  { kind: 'GRID_FRAME', section: 'FRAMES', label: 'Grid layout frame', defaultTitle: 'Grid Frame', w: 600, h: 400, icon: <LayoutGrid className="w-4 h-4" /> },
  { kind: 'CONTAINER', section: 'CONTAINERS', label: 'Container', w: 400, h: 260, icon: <Square className="w-4 h-4" /> },
  { kind: 'SWIMLANE', section: 'CONTAINERS', label: 'Swim lane', w: 520, h: 280, icon: <Layers className="w-4 h-4" /> },
  { kind: 'MULTILANE_POOL', section: 'CONTAINERS', label: 'Multilane pool', w: 560, h: 360, icon: <Layers className="w-4 h-4" /> },
  { kind: 'TABLE', section: 'CONTAINERS', label: 'Table', w: 420, h: 220, icon: <Table2 className="w-4 h-4" /> },
  { kind: 'DYNAMIC_TABLE', section: 'CONTAINERS', label: 'Dynamic Table', w: 460, h: 260, icon: <Table2 className="w-4 h-4" /> },
  { kind: 'TIMELINE', section: 'CONTAINERS', label: 'Timeline', w: 560, h: 190, icon: <Calendar className="w-4 h-4" /> },
  { kind: 'MIND_MAP', section: 'CONTAINERS', label: 'Mind Map', w: 340, h: 200, icon: <Sparkles className="w-4 h-4" /> },
  { kind: 'TEXTPAD', section: 'CONTAINERS', label: 'Textpad', w: 320, h: 260, icon: <FileText className="w-4 h-4" /> },
  { kind: 'SMART_CONTAINER', section: 'CONTAINERS', label: 'Smart Container', w: 420, h: 280, icon: <Grid className="w-4 h-4" /> },
];

export const LucidFrameMenu: React.FC<{
  onArmContainer: (item: LucidContainerPresetItem) => void;
  onClose: () => void;
}> = ({ onArmContainer, onClose }) => {
  const frameItems = LUCID_CONTAINER_ITEMS.filter((i) => i.section === 'FRAMES');
  const containerItems = LUCID_CONTAINER_ITEMS.filter((i) => i.section === 'CONTAINERS');

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute left-12 top-1/2 -translate-y-1/2 z-[70] w-64 max-h-[calc(100dvh-130px)] overflow-y-auto rounded-xl bg-white text-[#282C33] border border-[#DFE3E8] shadow-2xl py-2 text-[12.5px]"
    >
      <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
        Frames (Draw or Click)
      </div>
      {frameItems.map((item) => (
        <button
          key={`${item.kind}-${item.label}`}
          onClick={() => {
            onArmContainer(item);
            onClose();
          }}
          className="w-full px-3.5 py-1.5 hover:bg-[#FFF7ED] flex items-center justify-between gap-2 text-left"
        >
          <span className="flex items-center gap-2.5 text-[#374151] min-w-0">
            {item.icon}
            <span className="truncate">{item.label}</span>
          </span>
          {item.shortcut ? (
            <kbd className="px-1.5 py-0.5 rounded bg-[#F2F3F5] border border-[#E5E7EB] text-[10px] font-mono text-[#6B7280] shrink-0">
              {item.shortcut}
            </kbd>
          ) : item.sizeBadge ? (
            <span className="text-[10px] font-mono text-[#9CA3AF] shrink-0">{item.sizeBadge}</span>
          ) : null}
        </button>
      ))}

      <hr className="my-1.5 border-[#F2F3F5]" />
      <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
        Containers &amp; Organizers
      </div>
      {containerItems.map((item) => (
        <button
          key={`${item.kind}-${item.label}`}
          onClick={() => {
            onArmContainer(item);
            onClose();
          }}
          className="w-full px-3.5 py-1.5 hover:bg-[#FAFBFC] flex items-center justify-between gap-2 text-left"
        >
          <span className="flex items-center gap-2.5 text-[#374151] min-w-0">
            {item.icon}
            <span className="truncate">{item.label}</span>
          </span>
        </button>
      ))}
    </div>
  );
};

/* ---------- 6. Image Tools Side Panel (image1.png) ---------- */
const BUILTIN_STOCK_ASSETS: Array<{
  id: string;
  cat: 'IMAGE' | 'GIF' | 'ICON' | 'BADGE' | 'STOCK';
  label: string;
  keywords: string;
  accent: string;
  svg: string;
}> = [
  {
    id: 'cloud-arch',
    cat: 'IMAGE',
    label: 'Cloud Server Diagram',
    keywords: 'cloud server network infrastructure',
    accent: '#2888FA',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120"><rect width="180" height="120" rx="12" fill="#EFF6FF"/><path d="M52 78h74a18 18 0 0 0 2.5-35.8A24 24 0 0 0 82 38a18 18 0 0 0-30 40Z" fill="#2888FA" opacity="0.22" stroke="#2888FA" stroke-width="3"/><text x="90" y="98" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="bold" fill="#1E40AF">Cloud Service</text></svg>`,
  },
  {
    id: 'analytics-chart',
    cat: 'IMAGE',
    label: 'Analytics Chart',
    keywords: 'chart graph growth analytics metrics',
    accent: '#10B981',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120"><rect width="180" height="120" rx="12" fill="#ECFDF5"/><rect x="30" y="64" width="22" height="34" rx="4" fill="#10B981"/><rect x="64" y="46" width="22" height="52" rx="4" fill="#34D399"/><rect x="98" y="32" width="22" height="66" rx="4" fill="#059669"/><rect x="132" y="20" width="22" height="78" rx="4" fill="#047857"/></svg>`,
  },
  {
    id: 'mobile-ui',
    cat: 'IMAGE',
    label: 'Mobile App Wireframe',
    keywords: 'phone mobile wireframe screen app ui',
    accent: '#635DFF',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120"><rect width="180" height="120" rx="12" fill="#EEF2FF"/><rect x="60" y="12" width="60" height="96" rx="10" fill="#FFFFFF" stroke="#635DFF" stroke-width="3"/><rect x="70" y="26" width="40" height="18" rx="4" fill="#635DFF" opacity="0.25"/><rect x="70" y="52" width="40" height="10" rx="3" fill="#CBD5E1"/><rect x="70" y="68" width="28" height="10" rx="3" fill="#CBD5E1"/></svg>`,
  },
  {
    id: 'workflow-sync',
    cat: 'GIF',
    label: 'Pulse Loop Sticker',
    keywords: 'gif sync pulse workflow arrow animated',
    accent: '#FA7811',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120"><rect width="180" height="120" rx="12" fill="#FFF7ED"/><circle cx="90" cy="60" r="34" fill="none" stroke="#FA7811" stroke-width="5" stroke-dasharray="14 8"/><text x="90" y="65" text-anchor="middle" font-family="sans-serif" font-size="14" font-weight="bold" fill="#C2410C">SYNC</text></svg>`,
  },
  {
    id: 'icon-user',
    cat: 'ICON',
    label: 'User Actor Icon',
    keywords: 'user person actor profile icon',
    accent: '#3B82F6',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><circle cx="60" cy="40" r="20" fill="#3B82F6"/><path d="M22 102c0-20 17-34 38-34s38 14 38 34" fill="#3B82F6" opacity="0.85"/></svg>`,
  },
  {
    id: 'icon-shield',
    cat: 'ICON',
    label: 'Security Shield',
    keywords: 'security lock shield auth privacy icon',
    accent: '#0EA5E9',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120"><path d="M60 12L20 28v32c0 26 17 44 40 50 23-6 40-24 40-50V28L60 12z" fill="#0EA5E9" opacity="0.2" stroke="#0EA5E9" stroke-width="5"/><path d="M44 60l11 11 22-24" fill="none" stroke="#0284C7" stroke-width="6" stroke-linecap="round"/></svg>`,
  },
  {
    id: 'badge-approved',
    cat: 'BADGE',
    label: 'Approved Stamp',
    keywords: 'approved check done verified badge',
    accent: '#16A34A',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 80"><rect x="6" y="10" width="168" height="60" rx="12" fill="#DCFCE7" stroke="#16A34A" stroke-width="4"/><text x="90" y="47" text-anchor="middle" font-family="sans-serif" font-size="22" font-weight="bold" fill="#15803D">APPROVED ✓</text></svg>`,
  },
  {
    id: 'badge-priority',
    cat: 'BADGE',
    label: 'High Priority Tag',
    keywords: 'priority urgent tag alert badge',
    accent: '#DC2626',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 80"><rect x="6" y="10" width="168" height="60" rx="12" fill="#FEE2E2" stroke="#DC2626" stroke-width="4"/><text x="90" y="47" text-anchor="middle" font-family="sans-serif" font-size="20" font-weight="bold" fill="#B91C1C">P0 PRIORITY</text></svg>`,
  },
  {
    id: 'stock-db',
    cat: 'STOCK',
    label: 'Database Cluster',
    keywords: 'database postgres storage sql stock',
    accent: '#8B5CF6',
    svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 180 120"><rect width="180" height="120" rx="12" fill="#F5F3FF"/><ellipse cx="90" cy="34" rx="42" ry="12" fill="#8B5CF6" opacity="0.3" stroke="#7C3AED" stroke-width="3"/><path d="M48 34v52c0 6.6 18.8 12 42 12s42-5.4 42-12V34" fill="#8B5CF6" opacity="0.16" stroke="#7C3AED" stroke-width="3"/></svg>`,
  },
];

export const LucidImageToolsDrawer: React.FC<{
  isRecordingVoice: boolean;
  onUploadImage: () => void;
  onPasteImage: () => void;
  onInsertLinkUrl?: (url: string) => void;
  onEmbedPdf: () => void;
  onToggleVoice: () => void;
  onArmPlacement: (placement: PendingPlacement) => void;
  onClose: () => void;
}> = ({ isRecordingVoice, onUploadImage, onPasteImage, onInsertLinkUrl, onEmbedPdf, onToggleVoice, onArmPlacement, onClose }) => {
  const [query, setQuery] = useState('');
  const [urlInput, setUrlInput] = useState('');
  const [tab, setTab] = useState<'IMAGE' | 'GIF' | 'ICON' | 'BADGE' | 'STOCK' | 'CARDS'>('IMAGE');

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return BUILTIN_STOCK_ASSETS.filter((a) => {
      if (q) return a.label.toLowerCase().includes(q) || a.keywords.includes(q);
      return a.cat === tab;
    });
  }, [query, tab]);

  const tabItems: Array<{ id: typeof tab; label: string; icon: React.ReactNode }> = [
    { id: 'IMAGE', label: 'Images', icon: <ImageIcon className="w-4 h-4" /> },
    { id: 'GIF', label: 'GIFs', icon: <Film className="w-4 h-4" /> },
    { id: 'ICON', label: 'Icons', icon: <Smile className="w-4 h-4" /> },
    { id: 'BADGE', label: 'Checkmarks & Badges', icon: <CheckCircle2 className="w-4 h-4" /> },
    { id: 'STOCK', label: 'Files & Capture', icon: <ArrowUpFromLine className="w-4 h-4" /> },
    { id: 'CARDS', label: 'Cards & Code', icon: <Sparkles className="w-4 h-4" /> },
  ];

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="w-[272px] h-full border-r border-[#DFE3E8] bg-white text-[#282C33] flex flex-col shrink-0 z-30 shadow-xl"
    >
      {/* Top Bar */}
      <div className="px-3.5 py-3 border-b border-[#F2F3F5] flex items-center gap-2.5">
        <ToolTooltip label="Close Image tools" shortcut="Esc" position="bottom" align="start">
          <button onClick={onClose} className="p-1 rounded hover:bg-[#F2F3F5]" aria-label="Back">
            <ArrowLeft className="w-4 h-4" />
          </button>
        </ToolTooltip>
        <span className="text-[14px] font-bold">Image tools</span>
      </div>

      {/* Search + Upload */}
      <div className="px-3 pt-3 pb-2 flex items-center gap-2">
        <div className="flex-1 relative">
          <Search className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search"
            className="w-full rounded-md border border-[#CED4DB] focus:border-[#2888FA] pl-8 pr-2.5 py-1.5 text-xs outline-none"
          />
        </div>
        <ToolTooltip label="Upload Image / File" shortcut="Alt+I" align="end">
          <button
            onClick={onUploadImage}
            className="p-2 rounded-md border border-[#CED4DB] hover:bg-[#F2F3F5]"
            aria-label="Upload image"
          >
            <ArrowUpFromLine className="w-3.5 h-3.5" />
          </button>
        </ToolTooltip>
      </div>

      {/* Embed URL / Link Preview Card Bar */}
      {onInsertLinkUrl && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const parsed = extractPasteUrl(urlInput);
            if (parsed) {
              onInsertLinkUrl(parsed);
              setUrlInput('');
            }
          }}
          className="px-3 pb-2 flex items-center gap-1.5"
        >
          <div className="flex-1 relative">
            <Link2 className="w-3.5 h-3.5 text-[#6B7280] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="Paste link (https://...)"
              aria-label="Insert Link URL"
              className="w-full rounded-md border border-[#CED4DB] focus:border-[#2888FA] pl-8 pr-2 py-1 text-[11px] outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={!extractPasteUrl(urlInput)}
            className="px-2 py-1 rounded-md bg-[#2888FA] hover:bg-[#1071E5] text-white text-[11px] font-semibold disabled:opacity-40"
          >
            Add
          </button>
        </form>
      )}

      {/* Icon Tabs */}
      <div className="px-2 border-b border-[#E5E7EB] grid grid-cols-6">
        {tabItems.map((t) => (
          <ToolTooltip key={t.id} label={t.label}>
            <button
              onClick={() => setTab(t.id)}
              className={`w-full py-2 flex items-center justify-center border-b-2 transition-colors ${
                tab === t.id
                  ? 'border-[#282C33] text-[#282C33]'
                  : 'border-transparent text-[#6B7280] hover:text-[#282C33]'
              }`}
              aria-label={t.label}
            >
              {t.icon}
            </button>
          </ToolTooltip>
        ))}
      </div>

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {tab === 'CARDS' && !query.trim() ? (
          <div className="space-y-1.5 text-xs">
            <button
              onClick={() => {
                onArmPlacement({
                  label: 'Note Card',
                  partial: {
                    type: 'NOTE',
                    title: 'Note Card',
                    content: 'Double-click to edit Markdown or checklists.',
                    colorHex: '#FA7811',
                    width: 250,
                    height: 165,
                  },
                });
                onClose();
              }}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] hover:bg-[#FAFBFC] flex items-center justify-between"
            >
              <span className="flex items-center gap-2 font-medium"><StickyNote className="w-3.5 h-3.5 text-[#FA7811]" /> Note Card</span>
              <kbd className="text-[10px] font-mono bg-[#F2F3F5] px-1.5 py-0.5 rounded">Alt+N</kbd>
            </button>
            <button
              onClick={() => {
                onArmPlacement({
                  label: 'Code Block',
                  partial: {
                    type: 'CODE',
                    title: 'Code Block',
                    content: 'function process(input: string) {\n  return input.trim();\n}',
                    colorHex: '#635DFF',
                    width: 310,
                    height: 185,
                  },
                });
                onClose();
              }}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] hover:bg-[#FAFBFC] flex items-center justify-between"
            >
              <span className="flex items-center gap-2 font-medium"><Code2 className="w-3.5 h-3.5 text-[#635DFF]" /> Code Block</span>
              <kbd className="text-[10px] font-mono bg-[#F2F3F5] px-1.5 py-0.5 rounded">Alt+C</kbd>
            </button>
            <button
              onClick={onUploadImage}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] hover:bg-[#FAFBFC] flex items-center justify-between"
            >
              <span className="flex items-center gap-2 font-medium"><ImageIcon className="w-3.5 h-3.5 text-[#2888FA]" /> Image / Screenshot</span>
              <kbd className="text-[10px] font-mono bg-[#F2F3F5] px-1.5 py-0.5 rounded">Alt+I</kbd>
            </button>
            <button
              onClick={onPasteImage}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] hover:bg-[#FAFBFC] flex items-center justify-between"
            >
              <span className="flex items-center gap-2 font-medium"><ClipboardPaste className="w-3.5 h-3.5 text-slate-600" /> Paste Clipboard Image</span>
              <kbd className="text-[10px] font-mono bg-[#F2F3F5] px-1.5 py-0.5 rounded">Ctrl+V</kbd>
            </button>
            <button
              onClick={onEmbedPdf}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] hover:bg-[#FAFBFC] flex items-center justify-between"
            >
              <span className="flex items-center gap-2 font-medium"><FileText className="w-3.5 h-3.5 text-rose-500" /> Embed PDF</span>
              <kbd className="text-[10px] font-mono bg-[#F2F3F5] px-1.5 py-0.5 rounded">Shift+D</kbd>
            </button>
            <button
              onClick={onToggleVoice}
              className="w-full px-3 py-2 rounded-lg border border-[#E5E7EB] hover:bg-[#FAFBFC] flex items-center justify-between"
            >
              <span className="flex items-center gap-2 font-medium"><Mic className="w-3.5 h-3.5 text-rose-500" /> {isRecordingVoice ? 'Stop Recording' : 'Voice Memo'}</span>
              <kbd className="text-[10px] font-mono bg-[#F2F3F5] px-1.5 py-0.5 rounded">Alt+R</kbd>
            </button>
          </div>
        ) : null}

        {matches.length > 0 ? (
          <div className="grid grid-cols-2 gap-2">
            {matches.map((asset) => {
              const dataUri = `data:image/svg+xml;utf8,${encodeURIComponent(asset.svg)}`;
              return (
                <button
                  key={asset.id}
                  onClick={() => {
                    onArmPlacement({
                      label: asset.label,
                      partial: {
                        type: 'IMAGE',
                        title: asset.label,
                        content: dataUri,
                        colorHex: asset.accent,
                        width: 220,
                        height: 150,
                      },
                    });
                    onClose();
                  }}
                  className="rounded-xl border border-[#E5E7EB] hover:border-[#2888FA] bg-[#FAFBFC] p-2 flex flex-col items-center gap-1.5 text-center transition-colors"
                >
                  <img src={dataUri} alt={asset.label} className="w-full h-16 object-contain" />
                  <span className="text-[10.5px] font-medium text-[#374151] leading-tight line-clamp-2">{asset.label}</span>
                </button>
              );
            })}
          </div>
        ) : (
          (query.trim().length > 0 || tab !== 'CARDS') && (
            <div className="py-10 text-center space-y-2 text-[#6B7280]">
              <Search className="w-8 h-8 mx-auto opacity-40" />
              <p className="text-xs px-4">
                No local assets matched <strong className="text-[#282C33]">"{query}"</strong> — upload any image or paste with Ctrl+V.
              </p>
            </div>
          )
        )}
      </div>

      <div className="px-3.5 py-2.5 border-t border-[#F2F3F5] text-[11px] text-[#6B7280] flex items-center justify-between">
        <span>Instant local vector library</span>
        <button onClick={onUploadImage} className="text-[#2888FA] font-semibold hover:underline">
          Upload file
        </button>
      </div>
    </div>
  );
};

/* ---------- 7. Pen Tool Full Spectrum Drawer (image7.png) ---------- */
export const LucidPenDrawer: React.FC<{
  toolMode: CanvasToolMode;
  penColor: string;
  penWidth: number;
  hasStrokes: boolean;
  onChangeWidth: (w: number) => void;
  onChangeColor: (hex: string) => void;
  onSelectMode: (mode: CanvasToolMode) => void;
  onClearInk: () => void;
  onClose: () => void;
}> = ({
  toolMode,
  penColor,
  penWidth,
  hasStrokes,
  onChangeWidth,
  onChangeColor,
  onSelectMode,
  onClearInk,
  onClose,
}) => {
  const widths = [2, 4, 7, 10, 14];
  const [showClearMenu, setShowClearMenu] = useState(false);

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute left-12 bottom-0 z-[70] w-[212px] max-h-[calc(100dvh-110px)] overflow-y-auto rounded-xl bg-white text-[#282C33] border border-[#DFE3E8] shadow-2xl p-3 space-y-2.5"
    >
      {/* Stroke Thickness Dots */}
      <div className="flex items-center justify-between px-1">
        {widths.map((w) => {
          const active = penWidth === w;
          const dotSize = Math.max(4, Math.min(18, w + 3));
          return (
            <ToolTooltip key={w} label={`${w}px Stroke`}>
              <button
                onClick={() => onChangeWidth(w)}
                aria-label={`${w}px stroke`}
                className={`w-7 h-7 rounded-full flex items-center justify-center ${
                  active ? 'ring-2 ring-[#2888FA]' : 'hover:bg-[#F2F3F5]'
                }`}
              >
                <span
                  style={{ width: dotSize, height: dotSize }}
                  className="rounded-full bg-[#1F2937] block"
                />
              </button>
            </ToolTooltip>
          );
        })}
      </div>

      {/* 5 x 10 Full Color Spectrum Matrix */}
      <div className="grid grid-cols-5 border border-[#E5E7EB] rounded p-0.5 gap-px bg-[#E5E7EB]">
        {LUCID_PEN_SPECTRUM.flatMap((row, rIdx) =>
          row.map((hex, cIdx) => {
            const isLightSwatch = ['#FFFFFF', '#F9FAFB', '#E5E7EB', '#FCF29C', '#E0F2FE', '#DCFCE7', '#FEF08A', '#FDE68A'].includes(hex.toUpperCase());
            const isSelected = penColor.toLowerCase() === hex.toLowerCase();
            return (
              <button
                key={`${rIdx}-${cIdx}`}
                onClick={() => {
                  onChangeColor(hex);
                  if (toolMode !== 'HIGHLIGHTER') onSelectMode('PEN');
                }}
                style={{ backgroundColor: hex }}
                className={`h-5 w-full transition-transform hover:scale-110 hover:z-10 ${
                  isSelected
                    ? `ring-2 ring-inset ${isLightSwatch ? 'ring-[#282C33]' : 'ring-white'} z-10`
                    : ''
                }`}
                aria-label={`Color ${hex}`}
              />
            );
          }),
        )}
      </div>

      {/* Selected Swatch + Custom Picker */}
      <div className="flex items-center gap-2">
        <div
          style={{ backgroundColor: penColor }}
          className="w-7 h-7 rounded border-2 border-[#282C33] shrink-0"
        />
        <label className="w-7 h-7 rounded hover:bg-[#F2F3F5] flex items-center justify-center cursor-pointer" title="Custom Color">
          <Plus className="w-4 h-4 text-[#4B5563]" />
          <input
            type="color"
            value={penColor}
            onChange={(e) => {
              onChangeColor(e.target.value);
              if (toolMode !== 'HIGHLIGHTER') onSelectMode('PEN');
            }}
            className="sr-only"
          />
        </label>
        <button onClick={onClose} className="ml-auto p-1 rounded hover:bg-[#F2F3F5] text-[#6B7280]" aria-label="Close">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Bottom Mode Strip: Magic/Pen · Highlighter · Eraser */}
      <div className="pt-2 border-t border-[#E5E7EB] grid grid-cols-3 gap-1">
        <ToolTooltip label="Pen / Smart Ink" shortcut="P">
          <button
            onClick={() => {
              onSelectMode('PEN');
              onClose();
            }}
            className={`w-full py-2 rounded-lg flex items-center justify-center ${
              toolMode === 'PEN' ? 'bg-[#FFF7ED] text-[#AB4200]' : 'hover:bg-[#F2F3F5] text-[#374151]'
            }`}
            aria-label="Pen (P)"
          >
            <Wand2 className="w-4 h-4" />
          </button>
        </ToolTooltip>
        <ToolTooltip label="Highlighter" shortcut="M">
          <button
            onClick={() => {
              onSelectMode('HIGHLIGHTER');
              onClose();
            }}
            className={`w-full py-2 rounded-lg flex items-center justify-center ${
              toolMode === 'HIGHLIGHTER' ? 'bg-[#FFF7ED] text-[#AB4200]' : 'hover:bg-[#F2F3F5] text-[#374151]'
            }`}
            aria-label="Highlighter (M)"
          >
            <Highlighter className="w-4 h-4" />
          </button>
        </ToolTooltip>
        <div className="relative">
          <ToolTooltip label="Eraser" shortcut="E" disabled={showClearMenu}>
            <button
              onClick={() => {
                onSelectMode('ERASER');
                if (hasStrokes) setShowClearMenu((v) => !v);
                else onClose();
              }}
              className={`w-full py-2 rounded-lg flex items-center justify-center gap-0.5 ${
                toolMode === 'ERASER' ? 'bg-[#FFF7ED] text-[#AB4200]' : 'hover:bg-[#F2F3F5] text-[#374151]'
              }`}
              aria-label="Eraser (E)"
            >
              <Eraser className="w-4 h-4" />
            </button>
          </ToolTooltip>
          {showClearMenu && hasStrokes && (
            <button
              onClick={() => {
                onClearInk();
                setShowClearMenu(false);
                onClose();
              }}
              className="absolute bottom-10 right-0 z-[80] whitespace-nowrap px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-600 shadow-xl text-xs font-semibold hover:bg-rose-50"
            >
              Clear All Ink
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
