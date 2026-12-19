export type NodeType = 'NOTE' | 'IMAGE' | 'PDF' | 'CODE' | 'VOICE' | 'SHAPE' | 'FRAME';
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
export type ConnectorStyle = 'BEZIER' | 'ORTHOGONAL' | 'STRAIGHT';
export type CanvasToolMode = 'SELECT' | 'PAN' | 'BOX_SELECT' | 'PEN' | 'HIGHLIGHTER';
export type BoardViewMode = 'CANVAS' | 'KANBAN' | 'TABLE';
export type TransformKind = 'MIND_MAP' | 'FLOWCHART' | 'PRESENTATION';

export type AiMode = 'DISABLED' | 'ON_DEVICE' | 'LOCAL_SERVER' | 'BYO_API';
export type LocalServerPreset = 'OLLAMA' | 'LM_STUDIO' | 'CUSTOM_LAN';
export type CloudApiPreset = 'OPENAI' | 'GEMINI' | 'ANTHROPIC' | 'OPENROUTER' | 'GROQ' | 'CUSTOM';

export type AuthProviderKind = 'email' | 'google' | 'microsoft' | 'claude' | 'slack' | 'sso';

export interface UserAccount {
  id: string;
  email: string;
  name: string;
  provider: AuthProviderKind;
  passwordHash?: string;
  passwordSalt?: string;
  workspaceName: string;
  plan: 'Free' | 'Individual' | 'Team' | 'Enterprise';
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
  { name: 'Lucid Orange', hex: '#FA7811' },
  { name: 'Lucid Indigo', hex: '#635DFF' },
  { name: 'Lucid Blue', hex: '#2888FA' },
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
