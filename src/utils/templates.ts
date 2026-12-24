import {
  BoardConnector,
  CanvasNode,
  ChecklistItem,
  KanbanStatus,
  NodeType,
  ShapeKind,
  SnapshotPayload,
  uid,
} from '../types';

export interface StarterTemplate {
  id: string;
  name: string;
  subtitle: string;
  accentHex: string;
  build: (boardId: string, now: number) => SnapshotPayload;
}

function makeNode(
  boardId: string,
  type: NodeType,
  title: string,
  content: string,
  x: number,
  y: number,
  width: number,
  height: number,
  colorHex: string,
  tags: string[],
  kanbanStatus: KanbanStatus,
  now: number,
  extra?: Partial<CanvasNode>
): CanvasNode {
  return {
    id: uid(),
    boardId,
    type,
    title,
    content,
    x,
    y,
    width,
    height,
    colorHex,
    tags,
    checklist: [],
    mediaId: null,
    codeLanguage: 'typescript',
    pdfPage: 0,
    pdfPageCount: 0,
    audioDurationMs: 0,
    shapeKind: 'RECTANGLE',
    subBoardId: null,
    kanbanStatus,
    slideOrder: null,
    zIndex: 1,
    createdAt: now,
    updatedAt: now,
    ...extra,
  };
}

export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'process_flowchart',
    name: 'Process Flowchart',
    subtitle: 'Classic start-to-finish decision workflow with swimlane steps',
    accentHex: '#FA7811',
    build: (boardId, now) => {
      const start = makeNode(boardId, 'SHAPE', 'Start Request', '', 340, 60, 180, 70, '#FA7811', ['flowchart'], 'DONE', now, { shapeKind: 'PILL' });
      const review = makeNode(boardId, 'SHAPE', 'Validate Inputs', '', 330, 180, 200, 90, '#2888FA', ['flowchart'], 'DOING', now, { shapeKind: 'ROUNDED_RECT' });
      const decision = makeNode(boardId, 'SHAPE', 'Approved?', '', 340, 320, 180, 120, '#635DFF', ['decision'], 'DOING', now, { shapeKind: 'DIAMOND' });
      const db = makeNode(boardId, 'SHAPE', 'Save to Store', '', 130, 490, 180, 100, '#10B981', ['data'], 'DONE', now, { shapeKind: 'DATABASE' });
      const notify = makeNode(boardId, 'SHAPE', 'Send Revision', '', 540, 490, 180, 95, '#FB7185', ['alert'], 'TODO', now, { shapeKind: 'DOCUMENT' });
      return {
        nodes: [start, review, decision, db, notify],
        connectors: [
          { id: uid(), boardId, fromNodeId: start.id, toNodeId: review.id, fromPort: 'BOTTOM', toPort: 'TOP', label: '', style: 'ORTHOGONAL', colorHex: '#64748B', hasArrowHead: true },
          { id: uid(), boardId, fromNodeId: review.id, toNodeId: decision.id, fromPort: 'BOTTOM', toPort: 'TOP', label: '', style: 'ORTHOGONAL', colorHex: '#64748B', hasArrowHead: true },
          { id: uid(), boardId, fromNodeId: decision.id, toNodeId: db.id, fromPort: 'LEFT', toPort: 'TOP', label: 'Yes', style: 'ORTHOGONAL', colorHex: '#10B981', hasArrowHead: true },
          { id: uid(), boardId, fromNodeId: decision.id, toNodeId: notify.id, fromPort: 'RIGHT', toPort: 'TOP', label: 'No', style: 'ORTHOGONAL', colorHex: '#FB7185', hasArrowHead: true },
        ],
        strokes: [],
      };
    },
  },
  {
    id: 'system_architecture',
    name: 'System Architecture',
    subtitle: 'Offline-first web client, IndexedDB store, inference router & edges',
    accentHex: '#38BDF8',
    build: (boardId, now) => {
      const client = makeNode(
        boardId, 'NOTE', 'Infinite Canvas Client',
        'Pan/zoom viewport (5%-500%), keyboard shortcuts, touch gestures & offline cache.',
        80, 160, 260, 155, '#38BDF8', ['ui', 'pwa'], 'DONE', now
      );
      const router = makeNode(
        boardId, 'SHAPE', 'Local Router',
        'Routes queries to IndexedDB or optional AI provider.',
        430, 160, 220, 130, '#8B5CF6', ['core'], 'DOING', now,
        { shapeKind: 'DIAMOND' }
      );
      const db = makeNode(
        boardId, 'CODE', 'IndexedDB Store',
        'const tx = db.transaction("nodes", "readwrite");\ntx.objectStore("nodes").put(node);',
        740, 60, 290, 160, '#10B981', ['db', 'offline'], 'DONE', now,
        { codeLanguage: 'typescript' }
      );
      const ai = makeNode(
        boardId, 'NOTE', 'Zero-Account AI Engine',
        'Optional WebLLM / Ollama / BYO Key.\nMakes zero network calls when Disabled.',
        740, 270, 290, 155, '#F59E0B', ['ai', 'privacy'], 'TODO', now
      );
      const connectors: BoardConnector[] = [
        { id: uid(), boardId, fromNodeId: client.id, toNodeId: router.id, fromPort: 'RIGHT', toPort: 'LEFT', label: 'Intent', style: 'BEZIER', colorHex: '#38BDF8', hasArrowHead: true },
        { id: uid(), boardId, fromNodeId: router.id, toNodeId: db.id, fromPort: 'RIGHT', toPort: 'LEFT', label: 'Persist', style: 'BEZIER', colorHex: '#10B981', hasArrowHead: true },
        { id: uid(), boardId, fromNodeId: router.id, toNodeId: ai.id, fromPort: 'RIGHT', toPort: 'LEFT', label: 'Optional AI', style: 'BEZIER', colorHex: '#F59E0B', hasArrowHead: true },
      ];
      return { nodes: [client, router, db, ai], connectors, strokes: [] };
    },
  },
  {
    id: 'weekly_study_planner',
    name: 'Weekly Study Planner',
    subtitle: 'Time-blocked study cards with interactive checklists',
    accentHex: '#F59E0B',
    build: (boardId, now) => {
      const c1: ChecklistItem[] = [
        { id: uid(), text: 'Read Chapter 4 & annotate', checked: true },
        { id: uid(), text: 'Solve 5 practice problems', checked: false },
      ];
      const c2: ChecklistItem[] = [
        { id: uid(), text: 'Implement prototype', checked: true },
        { id: uid(), text: 'Record voice summary memo', checked: false },
      ];
      const c3: ChecklistItem[] = [
        { id: uid(), text: 'Transform notes to Mind Map', checked: false },
        { id: uid(), text: 'Run Presentation Mode review', checked: false },
      ];
      const mon = makeNode(boardId, 'NOTE', 'Mon - Tue: Core Theory', 'Deep work block 09:00 - 11:30', 80, 100, 260, 200, '#F59E0B', ['study', 'week'], 'DONE', now, { checklist: c1 });
      const wed = makeNode(boardId, 'NOTE', 'Wed - Thu: Applied Lab', 'Build mini prototype and benchmark.', 390, 100, 260, 200, '#8B5CF6', ['lab', 'week'], 'DOING', now, { checklist: c2 });
      const fri = makeNode(boardId, 'NOTE', 'Fri - Sun: Review & Recall', 'Spaced repetition + mock quiz.', 700, 100, 260, 200, '#38BDF8', ['review', 'week'], 'TODO', now, { checklist: c3 });
      return {
        nodes: [mon, wed, fri],
        connectors: [
          { id: uid(), boardId, fromNodeId: mon.id, toNodeId: wed.id, fromPort: 'RIGHT', toPort: 'LEFT', label: 'Apply', style: 'BEZIER', colorHex: '#F59E0B', hasArrowHead: true },
          { id: uid(), boardId, fromNodeId: wed.id, toNodeId: fri.id, fromPort: 'RIGHT', toPort: 'LEFT', label: 'Consolidate', style: 'BEZIER', colorHex: '#8B5CF6', hasArrowHead: true },
        ],
        strokes: [],
      };
    },
  },
  {
    id: 'app_roadmap',
    name: 'App Roadmap',
    subtitle: 'Now / Next / Later product milestones',
    accentHex: '#8B5CF6',
    build: (boardId, now) => {
      const nowCard = makeNode(boardId, 'NOTE', 'Now (v1.0 Core)', 'Infinite canvas, IndexedDB offline storage, PWA cache, .atlas archives.', 80, 120, 265, 190, '#10B981', ['milestone'], 'DONE', now, {
        checklist: [
          { id: uid(), text: 'Infinite Zoom 5%-500%', checked: true },
          { id: uid(), text: 'Offline Auto-Transform', checked: true },
        ],
      });
      const nextCard = makeNode(boardId, 'NOTE', 'Next (v1.1 Power)', 'WebGPU local LLM, cross-board backlinks, inline PDF reader.', 395, 120, 265, 190, '#38BDF8', ['milestone'], 'DOING', now, {
        checklist: [
          { id: uid(), text: 'Streaming AI Chat Panel', checked: true },
          { id: uid(), text: 'Cross-board Backlinks', checked: false },
        ],
      });
      const laterCard = makeNode(boardId, 'FRAME', 'Later (v1.2 Sub-Boards)', 'Double-click this frame to explore nested child tasks!', 710, 120, 265, 190, '#8B5CF6', ['future'], 'TODO', now, { shapeKind: 'FRAME', containerKind: 'FRAME', zIndex: 0 });
      return {
        nodes: [nowCard, nextCard, laterCard],
        connectors: [
          { id: uid(), boardId, fromNodeId: nowCard.id, toNodeId: nextCard.id, fromPort: 'RIGHT', toPort: 'LEFT', label: 'Ship', style: 'ORTHOGONAL', colorHex: '#10B981', hasArrowHead: true },
          { id: uid(), boardId, fromNodeId: nextCard.id, toNodeId: laterCard.id, fromPort: 'RIGHT', toPort: 'LEFT', label: 'Expand', style: 'ORTHOGONAL', colorHex: '#38BDF8', hasArrowHead: true },
        ],
        strokes: [],
      };
    },
  },
  {
    id: 'cornell_notes',
    name: 'Cornell Notes',
    subtitle: 'Cues column, detailed notes & bottom synthesis summary',
    accentHex: '#10B981',
    build: (boardId, now) => {
      const cues = makeNode(boardId, 'NOTE', 'Cues & Questions', '- Why local-first?\n- How does zoom math stay crisp?\n- What triggers network?', 80, 80, 240, 300, '#F59E0B', ['cornell', 'cues'], 'NONE', now);
      const main = makeNode(boardId, 'NOTE', 'Detailed Lecture Notes', '1. Persist every node & stroke in IndexedDB immediately.\n2. Store images, PDFs & voice memos as local Blobs.\n3. Screen-to-world transform: (screen - pan) / zoom.', 350, 80, 440, 300, '#38BDF8', ['cornell', 'notes'], 'NONE', now);
      const summary = makeNode(boardId, 'NOTE', 'Summary', 'Offline-first design guarantees zero lock-in, instant startup, and full privacy with optional local AI acceleration.', 80, 410, 710, 130, '#10B981', ['cornell', 'summary'], 'DONE', now);
      return {
        nodes: [cues, main, summary],
        connectors: [
          { id: uid(), boardId, fromNodeId: cues.id, toNodeId: main.id, fromPort: 'RIGHT', toPort: 'LEFT', label: 'Prompt', style: 'BEZIER', colorHex: '#F59E0B', hasArrowHead: true },
          { id: uid(), boardId, fromNodeId: main.id, toNodeId: summary.id, fromPort: 'BOTTOM', toPort: 'TOP', label: 'Synthesize', style: 'BEZIER', colorHex: '#10B981', hasArrowHead: true },
        ],
        strokes: [],
      };
    },
  },
  {
    id: 'swot_matrix',
    name: 'SWOT Matrix',
    subtitle: '2x2 Strengths, Weaknesses, Opportunities, Threats grid',
    accentHex: '#FB7185',
    build: (boardId, now) => ({
      nodes: [
        makeNode(boardId, 'NOTE', 'Strengths', '- 100% offline & zero telemetry\n- Fast infinite canvas & IndexedDB\n- Works on desktop & mobile browsers', 80, 80, 290, 200, '#10B981', ['swot'], 'DONE', now),
        makeNode(boardId, 'NOTE', 'Weaknesses', '- Browser storage limits for huge models\n- Manual .atlas export for device sync', 410, 80, 290, 200, '#FB7185', ['swot'], 'TODO', now),
        makeNode(boardId, 'NOTE', 'Opportunities', '- WebGPU local LLM privacy demand\n- Student & engineering diagramming', 80, 320, 290, 200, '#38BDF8', ['swot'], 'DOING', now),
        makeNode(boardId, 'NOTE', 'Threats', '- Cloud lock-in suites\n- Incognito ephemeral storage', 410, 320, 290, 200, '#F59E0B', ['swot'], 'NONE', now),
      ],
      connectors: [],
      strokes: [],
    }),
  },
];

export function createWelcomeBoard(boardId: string, now: number): SnapshotPayload {
  const hero = makeNode(
    boardId,
    'NOTE',
    'Welcome to AtlasBoard',
    'Real-time online whiteboard & diagramming.\n- Google Drive AtlasBoard/ folder sync\n- Drag port dots to connect cards\n- Select 2+ cards to Auto-Transform!',
    110,
    110,
    305,
    205,
    '#F59E0B',
    ['welcome', 'guide'],
    'DONE',
    now,
    {
      checklist: [
        { id: uid(), text: 'Try Box Select + Transform', checked: false },
        { id: uid(), text: 'Open Templates or AI Settings', checked: false },
      ],
    }
  );
  const code = makeNode(
    boardId,
    'CODE',
    'Online Collaboration Engine',
    'function syncBoard(nodes: CanvasNode[]) {\n  // Real-time cursors, reactions, voting & comments\n  // Auto-saved to Google Drive AtlasBoard/ folder\n}',
    495,
    85,
    330,
    175,
    '#8B5CF6',
    ['typescript', 'offline'],
    'DOING',
    now,
    { codeLanguage: 'typescript' }
  );
  const subFrame = makeNode(
    boardId,
    'FRAME',
    'Project Sub-Board',
    'Double-click to zoom inside this nested child canvas!',
    495,
    305,
    330,
    155,
    '#38BDF8',
    ['subboard'],
    'TODO',
    now,
    { shapeKind: 'FRAME', containerKind: 'FRAME', zIndex: 0 }
  );
  return {
    nodes: [hero, code, subFrame],
    connectors: [
      { id: uid(), boardId, fromNodeId: hero.id, toNodeId: code.id, fromPort: 'RIGHT', toPort: 'LEFT', label: 'Powered by', style: 'BEZIER', colorHex: '#F59E0B', hasArrowHead: true },
      { id: uid(), boardId, fromNodeId: hero.id, toNodeId: subFrame.id, fromPort: 'BOTTOM', toPort: 'LEFT', label: 'Nest inside', style: 'BEZIER', colorHex: '#38BDF8', hasArrowHead: true },
    ],
    strokes: [],
  };
}
