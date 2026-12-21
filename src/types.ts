export type NodeType = 'NOTE' | 'TEXT' | 'IMAGE' | 'PDF' | 'CODE' | 'VOICE' | 'SHAPE' | 'FRAME';
export type ShapeKind =
  | 'RECTANGLE'
  | 'ROUNDED_RECT'
  | 'DIAMOND'
  | 'CIRCLE'
  | 'PILL'
  | 'DATABASE'
  | 'DOCUMENT'
  | 'PARALLELOGRAM'
  | 'HEXAGON'
  | 'FRAME';
export type KanbanStatus = 'NONE' | 'TODO' | 'DOING' | 'DONE';
export type PortSide = 'TOP' | 'RIGHT' | 'BOTTOM' | 'LEFT';
export type ConnectorStyle = 'BEZIER' | 'ORTHOGONAL' | 'STRAIGHT' | 'SKETCH';
export type GridStyle = 'SQUARE' | 'DOT' | 'NONE';
export type CanvasToolMode =
  | 'SELECT'
  | 'PAN'
  | 'BOX_SELECT'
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
  joinCode?: string;
  driveFileId?: string;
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
  borderColorHex?: string;
  textColorHex?: string;
  fontSize?: number;
  fontWeight?: 'normal' | 'bold';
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
  createdAt: number;
  updatedAt: number;
}

export interface BoardConnector {
  id: string;
  boardId: string;
  fromNodeId: string;
  toNodeId: string;
  fromPort: PortSide;
  toPort: PortSide;
  label: string;
  style: ConnectorStyle;
  colorHex: string;
  hasArrowHead: boolean;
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
