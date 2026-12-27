export type NodeType = 'NOTE' | 'TEXT' | 'IMAGE' | 'LINK' | 'PDF' | 'CODE' | 'VOICE' | 'SHAPE' | 'FRAME' | 'DIVIDER';
export type ShapeKind =
  | 'RECTANGLE'
  | 'ROUNDED_RECT'
  | 'DIAMOND'
  | 'CIRCLE'
  | 'PILL'
  | 'TRIANGLE'
  | 'CLOUD'
  | 'STAR'
  | 'RIGHT_ARROW'
  | 'DOUBLE_ARROW'
  | 'PARALLELOGRAM'
  | 'HEXAGON'
  | 'OCTAGON'
  | 'CALLOUT'
  | 'DATABASE'
  | 'DOCUMENT'
  | 'BRACE'
  | 'FRAME';
export type ContainerKind =
  | 'FRAME'
  | 'GRID_FRAME'
  | 'CONTAINER'
  | 'TEXTPAD'
  | 'DYNAMIC_TABLE'
  | 'TABLE'
  | 'TIMELINE'
  | 'MIND_MAP'
  | 'SWIMLANE'
  | 'MULTILANE_POOL'
  | 'SMART_CONTAINER';
export type KanbanStatus = 'NONE' | 'TODO' | 'DOING' | 'DONE';
export type PortSide = 'TOP' | 'RIGHT' | 'BOTTOM' | 'LEFT';
export type ConnectorStyle = 'BEZIER' | 'ORTHOGONAL' | 'STRAIGHT' | 'CYCLICAL' | 'SKETCH';
export type ConnectorArrowEnd =
  | 'NONE'
  | 'ARROW'
  | 'TRIANGLE_FILLED'
  | 'TRIANGLE_HOLLOW'
  | 'DIAMOND_FILLED'
  | 'DIAMOND_HOLLOW'
  | 'OPEN_V'
  | 'BAR'
  | 'CIRCLE_FILLED';
export type ConnectorDashStyle = 'solid' | 'dashed' | 'long-dash' | 'dash-dot' | 'dotted' | 'tight-dot';
export type SharePermission = 'VIEW' | 'EDIT';
export type GridStyle = 'SQUARE' | 'DOT' | 'NONE';
export type CanvasToolMode =
  | 'SELECT'
  | 'PAN'
  | 'EXPAND'
  | 'FREEHAND_SELECT'
  | 'CURSOR_CHAT'
  | 'PAINT_FORMAT'
  | 'BOX_SELECT'
  | 'CONNECT'
  | 'PEN'
  | 'HIGHLIGHTER'
  | 'ERASER'
  | 'LASER'
  | 'COMMENT';
export type BoardViewMode = 'CANVAS' | 'KANBAN' | 'TABLE';
export type TransformKind = 'MIND_MAP' | 'FLOWCHART' | 'PRESENTATION';

export type AiMode = 'DISABLED' | 'ON_DEVICE' | 'LOCAL_SERVER' | 'BYO_API';
export type LocalServerPreset = 'OLLAMA' | 'LM_STUDIO' | 'CUSTOM_LAN';
export type CloudApiPreset = 'OPENAI' | 'GEMINI' | 'ANTHROPIC' | 'OPENROUTER' | 'GROQ' | 'CUSTOM';

export type AuthProviderKind = 'email' | 'google';

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  provider: AuthProviderKind;
  picture?: string;
  passwordHash?: string;
  passwordSalt?: string;
  workspaceName: string;
  plan: 'Free';
  avatarColor: string;
  createdAt: number;
  lastLoginAt: number;
}

export interface Folder {
  id: string;
  ownerId: string;
  name: string;
  parentId?: string | null;
  colorHex?: string;
  createdAt: number;
}

export interface ChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface Board {
  id: string;
  ownerId: string;
  title: string;
  folderId?: string | null;
  parentBoardId?: string | null;
  parentNodeId?: string | null;
  starred?: boolean;
  trashed?: boolean;
  shared?: boolean;
  sharePermission?: SharePermission;
  joinCode?: string;
  driveFileId?: string;
  driveFolderId?: string | null;
  boardNotes?: string;
  workspace?: string;
  viewportX: number;
  viewportY: number;
  viewportZoom: number;
  createdAt: number;
  updatedAt: number;
  lastOpenedAt?: number;
}

export interface CanvasNode {
  id: string;
  boardId: string;
  type: NodeType;
  title: string;
  content: string;
  x: number;
  y: number;
  width: number;
  height: number;
  colorHex: string;
  fillHex?: string;
  borderColorHex?: string;
  borderStyle?: 'solid' | 'dashed' | 'dotted' | 'none';
  borderWidth?: number;
  textColorHex?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'bold';
  fontFamily?: string;
  textAlign?: 'left' | 'center' | 'right';
  rotation?: number;
  containerKind?: ContainerKind;
  dividerOrientation?: 'HORIZONTAL' | 'VERTICAL';
  tags: string[];
  checklist: ChecklistItem[];
  mediaId?: string | null;
  codeLanguage: string;
  pdfPage: number;
  pdfPageCount: number;
  audioDurationMs: number;
  waveform?: number[];
  shapeKind: ShapeKind;
  subBoardId?: string | null;
  kanbanStatus: KanbanStatus;
  slideOrder?: number | null;
  zIndex: number;
  locked?: boolean;
  votes?: number;
  stickyFillHex?: string;
  imageFit?: 'contain' | 'cover';
  linkUrl?: string;
  linkSiteName?: string;
  linkDescription?: string;
  linkFavicon?: string;
  linkImages?: string[];
  linkImageIndex?: number;
  createdAt: number;
  updatedAt: number;
}

export const ATLAS_FONTS: Array<{ label: string; value: string }> = [
  { label: 'Inter', value: 'Inter, sans-serif' },
  { label: 'Arial', value: 'Arial, Helvetica, sans-serif' },
  { label: 'Georgia', value: 'Georgia, serif' },
  { label: 'Times New Roman', value: '"Times New Roman", Times, serif' },
  { label: 'Courier New', value: '"Courier New", monospace' },
  { label: 'Verdana', value: 'Verdana, sans-serif' },
  { label: 'Trebuchet MS', value: '"Trebuchet MS", sans-serif' },
  { label: 'Comic Sans', value: '"Comic Sans MS", cursive, sans-serif' },
];

export interface BoardConnector {
  id: string;
  boardId: string;
  fromNodeId: string;
  toNodeId: string;
  fromPoint?: { x: number; y: number };
  toPoint?: { x: number; y: number };
  fromPort: PortSide;
  toPort: PortSide;
  label: string;
  style: ConnectorStyle;
  colorHex: string;
  hasArrowHead: boolean;
  startArrow?: ConnectorArrowEnd;
  endArrow?: ConnectorArrowEnd;
  strokeWidth?: number;
  dashStyle?: ConnectorDashStyle;
  doubleLine?: boolean;
  lineJump?: boolean;
  textPill?: boolean;
  endpointScale?: number;
  locked?: boolean;
  dashed?: boolean;
}

export interface StrokePoint {
  x: number;
  y: number;
}

export interface FreehandStroke {
  id: string;
  boardId: string;
  points: StrokePoint[];
  colorHex: string;
  strokeWidth: number;
  isHighlighter: boolean;
  createdAt: number;
}

export interface NodeLink {
  id: string;
  sourceNodeId: string;
  sourceBoardId: string;
  targetNodeId: string;
  targetBoardId: string;
  label: string;
  createdAt: number;
}

export interface SnapshotPayload {
  nodes: CanvasNode[];
  connectors: BoardConnector[];
  strokes: FreehandStroke[];
  links?: NodeLink[];
}

export interface BoardSnapshot {
  id: string;
  boardId: string;
  label: string;
  payload: SnapshotPayload;
  createdAt: number;
}

export interface MediaRecord {
  id: string;
  mimeType: string;
  name: string;
  blob: Blob;
  createdAt: number;
}

export interface AlignmentGuide {
  isVertical: boolean;
  position: number;
}

export interface SearchHit {
  node: CanvasNode;
  board: Board;
  snippet: string;
}

export interface AiSettings {
  mode: AiMode;
  onDeviceModelId: string;
  localServerPreset: LocalServerPreset;
  localServerUrl: string;
  localServerModel: string;
  cloudPreset: CloudApiPreset;
  cloudBaseUrl: string;
  cloudModel: string;
}

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  timestamp: number;
}

export const CARD_PALETTE = [
  { name: 'Amber Orange', hex: '#FA7811' },
  { name: 'Electric Indigo', hex: '#635DFF' },
  { name: 'Sky Blue', hex: '#2888FA' },
  { name: 'Emerald', hex: '#10B981' },
  { name: 'Coral', hex: '#FB7185' },
  { name: 'Amber', hex: '#F59E0B' },
  { name: 'Purple', hex: '#B723F6' },
  { name: 'Slate', hex: '#475569' },
] as const;

export const KANBAN_LABELS: Record<KanbanStatus, string> = {
  NONE: 'Backlog',
  TODO: 'To Do',
  DOING: 'Doing',
  DONE: 'Done',
};

export const LOCAL_SERVER_DEFAULTS: Record<LocalServerPreset, { label: string; url: string }> = {
  OLLAMA: { label: 'Ollama', url: 'http://localhost:11434/v1' },
  LM_STUDIO: { label: 'LM Studio', url: 'http://localhost:1234/v1' },
  CUSTOM_LAN: { label: 'Custom LAN', url: 'http://192.168.1.100:11434/v1' },
};

export const CLOUD_PRESETS: Record<CloudApiPreset, { label: string; url: string; model: string }> = {
  OPENAI: { label: 'OpenAI', url: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  GEMINI: { label: 'Google Gemini', url: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-2.5-flash' },
  ANTHROPIC: { label: 'Anthropic Claude', url: 'https://api.anthropic.com/v1', model: 'claude-3-5-haiku-latest' },
  OPENROUTER: { label: 'OpenRouter', url: 'https://openrouter.ai/api/v1', model: 'meta-llama/llama-3.3-70b-instruct' },
  GROQ: { label: 'Groq', url: 'https://api.groq.com/openai/v1', model: 'llama-3.3-70b-versatile' },
  CUSTOM: { label: 'Custom OpenAI-Compatible', url: 'https://api.example.com/v1', model: 'gpt-4o-mini' },
};

export interface CommentReply {
  id: string;
  authorName: string;
  text: string;
  createdAt: number;
}

export interface CanvasComment {
  id: string;
  boardId: string;
  x: number;
  y: number;
  nodeId?: string | null;
  authorName: string;
  authorPicture?: string;
  text: string;
  resolved: boolean;
  replies: CommentReply[];
  createdAt: number;
}

export interface RemoteCursor {
  clientId: string;
  name: string;
  color: string;
  x: number;
  y: number;
  laserTrail?: { x: number; y: number; t: number }[];
  updatedAt: number;
}

export interface EmojiReactionEvent {
  id: string;
  emoji: string;
  label: string;
  senderName: string;
  xPercent: number;
  createdAt: number;
}

export interface CollabTimerState {
  running: boolean;
  remainingSec: number;
  durationSec: number;
  updatedAt: number;
}

export const MIRO_STICKY_PALETTE = [
  '#FFF9B1', '#F5D128', '#F8961E', '#F9C74F', '#D4F5DD', '#A7F3D0',
  '#B6E8FF', '#7CD4FD', '#D8C7FF', '#C4B5FD', '#FFCCE5', '#FDA4AF',
  '#FFFFFF', '#E5E7EB', '#FEF08A', '#FDE047', '#FDBA74', '#FB7185',
  '#86EFAC', '#34D399', '#60A5FA', '#A78BFA', '#F472B6', '#334155',
] as const;

export const LUCID_STICKY_FANS: readonly (readonly string[])[] = [
  ['#5B5FF6', '#8387F9', '#C8CBFD', '#A832F5', '#D68DFB', '#F0D5FD', '#D81B9C', '#FA7BD4', '#FBC9EC'],
  ['#E11D1D', '#F86B6B', '#FAC5C5', '#C24D00', '#FA8C28', '#FCD5A7', '#F5BD00', '#FCE038', '#FCF29C'],
  ['#0B7D0B', '#3E9C42', '#BEE6C0', '#007B6D', '#00BD9D', '#B2F2E6', '#106EE8', '#68ADFA', '#C7E0FD'],
  ['#806E50', '#BCB096', '#E3DCC3', '#0B0B0D', '#474F59', '#6A717D', '#99A1AB', '#CDD2D8', '#FFFFFF'],
] as const;

export const LUCID_PEN_SPECTRUM: readonly (readonly string[])[] = [
  ['#615CF2', '#8B87FA', '#C7C6FB', '#E5E7EB', '#F9FAFB'],
  ['#B830F7', '#D68AF9', '#F0D4FC', '#FFFFFF', '#E5E7EB'],
  ['#D81B92', '#F97CC9', '#FDC8E8', '#D1D5DB', '#9CA3AF'],
  ['#E11D1D', '#F66D6D', '#FAC4C4', '#9CA3AF', '#6B7280'],
  ['#C84B00', '#FA8B28', '#FCD6A7', '#6B7280', '#4B5563'],
  ['#F5BD00', '#FCE038', '#FCF29C', '#4B5563', '#374151'],
  ['#0D7A0B', '#4AA948', '#BDE5BC', '#374151', '#1F2937'],
  ['#007C6D', '#00C29E', '#B3F1E5', '#1F2937', '#111827'],
  ['#0F6AE8', '#66ACFA', '#C8E0FD', '#111827', '#000000'],
  ['#827052', '#BDB299', '#E5DFC7', '#000000', '#000000'],
] as const;

export const MIRO_REACTIONS = [
  { emoji: '👍', label: 'Thumbs up' },
  { emoji: '❤️', label: 'Love it' },
  { emoji: '🔥', label: 'Fire' },
  { emoji: '😮', label: 'WOW' },
  { emoji: '🎉', label: 'Celebrate' },
  { emoji: '👋', label: 'Hey' },
] as const;

export interface PendingPlacement {
  label: string;
  partial: Partial<CanvasNode> & { type: CanvasNode['type'] };
  bulkLines?: string[];
}

export function uid(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  return 'id-' + Math.random().toString(36).slice(2) + '-' + Date.now().toString(36);
}

export function generateJoinCode(): string {
  const num = Math.floor(100000 + Math.random() * 900000);
  return `${String(num).slice(0, 3)}-${String(num).slice(3)}`;
}
