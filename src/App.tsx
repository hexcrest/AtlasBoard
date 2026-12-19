import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  BoxSelect,
  BrainCircuit,
  Check,
  Cloud,
  ClipboardPaste,
  Code2,
  Columns3,
  Eraser,
  Eye,
  FileText,
  Flame,
  FolderPlus,
  Grid,
  Hand,
  HelpCircle,
  Highlighter,
  History,
  ImagePlus,
  LayoutGrid,
  Link2,
  LogOut,
  Menu,
  MessageSquare,
  Mic,
  Moon,
  MousePointer2,
  PanelLeft,
  PenTool,
  Plus,
  Presentation,
  Radio,
  Redo2,
  Search,
  Share2,
  Smile,
  Sparkles,
  StickyNote,
  Sun,
  Timer,
  Type,
  Undo2,
  Users,
  Vote,
  X,
} from 'lucide-react';
import {
  AiChatMessage,
  AiSettings,
  Board,
  BoardConnector,
  BoardSnapshot,
  BoardViewMode,
  CARD_PALETTE,
  CanvasComment,
  CanvasNode,
  CanvasToolMode,
  CollabTimerState,
  ConnectorStyle,
  EmojiReactionEvent,
  Folder,
  FreehandStroke,
  GridStyle,
  MIRO_REACTIONS,
  NodeLink,
  PortSide,
  RemoteCursor,
  ShapeKind,
  SnapshotPayload,
  StrokePoint,
  TransformKind,
  UserAccount,
  generateJoinCode,
  uid,
} from './types';
import {
  getValidDriveAccessToken,
  hasGoogleClientId,
  listDriveBoards,
  loadBoardFromDrive,
  saveBoardToDrive,
  signInWithGooglePopup,
} from './services/googleDrive';
import {
  CollabRoomSession,
  fetchSharedBoardFromCloud,
  publishBoardToCloud,
} from './services/realtimeCollab';
import { CloudSetupModal, MiroStickyPopover, ShareBoardModal } from './components/CloudSyncModals';
import { DEFAULT_AI_SETTINGS, dbStore } from './storage/indexedDb';
import {
  clearSession,
  getActiveSessionUser,
  loginOrRegisterWithProvider,
} from './storage/authStore';
import { STARTER_TEMPLATES, StarterTemplate } from './utils/templates';
import { transformSelectionOffline } from './utils/transformEngine';
import { getPdfPageCountFromBlob } from './utils/pdfHelper';
import {
  exportBoardAsAtlasZip,
  exportBoardAsMarkdown,
  exportBoardAsPdf,
  exportBoardAsPng,
  importBoardFromAtlasZip,
  triggerDownload,
} from './utils/exportArchive';
import {
  buildNodesContext,
  collectAiCompletion,
  requestExpandIdeas,
  requestSemanticTransform,
  streamAiCompletion,
} from './ai/aiEngine';
import { LandingPage } from './components/LandingPage';
import { AuthScreen } from './components/AuthScreen';
import { DocumentsHome, HomeFolderView } from './components/DocumentsHome';
import { InfiniteCanvas } from './components/InfiniteCanvas';
import { AtlasIconMark } from './components/AtlasBrand';
import {
  BacklinksPanel,
  ConnectorEditorModal,
  ExportBackupModal,
  FullscreenPdfModal,
  GlobalSearchModal,
  KanbanView,
  LinkPickerModal,
  NodeEditorModal,
  SnapshotsModal,
  TableView,
  TemplatesModal,
} from './components/BoardPanels';
import { AiChatPanel, AiSettingsModal } from './components/AiPanels';

type AppRoute =
  | { view: 'landing' }
  | { view: 'login' }
  | { view: 'home'; folderId: HomeFolderView }
  | { view: 'document'; documentId: string };

function parseHashRoute(isLoggedIn: boolean): AppRoute {
  const hash = window.location.hash || '';
  if (hash.startsWith('#/document/')) {
    const id = hash.slice('#/document/'.length).split('?')[0];
    if (id) return isLoggedIn ? { view: 'document', documentId: id } : { view: 'login' };
  }
  if (hash.startsWith('#/home') || hash.startsWith('#/documents') || window.location.pathname === '/documents') {
    const qIdx = hash.indexOf('folder_id=');
    const folderId = qIdx >= 0 ? hash.slice(qIdx + 'folder_id='.length).split('&')[0] : 'recent';
    return isLoggedIn ? { view: 'home', folderId } : { view: 'login' };
  }
  if (hash.startsWith('#/login') || hash.startsWith('#/signup')) {
    return isLoggedIn ? { view: 'home', folderId: 'recent' } : { view: 'login' };
  }
  if (hash.startsWith('#/landing')) {
    return { view: 'landing' };
  }
  return isLoggedIn ? { view: 'home', folderId: 'recent' } : { view: 'landing' };
}

const SHAPE_LIBRARY: Array<{ kind: ShapeKind; label: string; glyph: string }> = [
  { kind: 'RECTANGLE', label: 'Process', glyph: '▭' },
  { kind: 'ROUNDED_RECT', label: 'Rounded', glyph: '▢' },
  { kind: 'DIAMOND', label: 'Decision', glyph: '◇' },
  { kind: 'PILL', label: 'Terminator', glyph: '⬭' },
  { kind: 'CIRCLE', label: 'Circle', glyph: '○' },
  { kind: 'DATABASE', label: 'Database', glyph: '⛁' },
  { kind: 'DOCUMENT', label: 'Document', glyph: '📄' },
  { kind: 'PARALLELOGRAM', label: 'Data / I-O', glyph: '▱' },
  { kind: 'HEXAGON', label: 'Prepare', glyph: '⬡' },
];

export function App() {
  const [ready, setReady] = useState(false);
  const [currentUser, setCurrentUser] = useState<UserAccount | null>(null);
  const [route, setRoute] = useState<AppRoute>({ view: 'landing' });
  const [pendingTemplateId, setPendingTemplateId] = useState<string | null>(null);

  // Lucidchart editor defaults to crisp Light Paper Grid (#FAFBFC)
  const [darkTheme, setDarkTheme] = useState(false);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [allBoards, setAllBoards] = useState<Board[]>([]);
  const [allNodes, setAllNodes] = useState<CanvasNode[]>([]);
  const [allConnectors, setAllConnectors] = useState<BoardConnector[]>([]);
  const [allStrokes, setAllStrokes] = useState<FreehandStroke[]>([]);
  const [nodeLinks, setNodeLinks] = useState<NodeLink[]>([]);
  const [allSnapshots, setAllSnapshots] = useState<BoardSnapshot[]>([]);

  const [activeBoardId, setActiveBoardId] = useState('');
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  const [toolMode, setToolMode] = useState<CanvasToolMode>('SELECT');
  const [viewMode, setViewMode] = useState<BoardViewMode>('CANVAS');
  const [gridStyle, setGridStyle] = useState<GridStyle>('SQUARE');
  const [defaultConnectorStyle, setDefaultConnectorStyle] = useState<ConnectorStyle>('BEZIER');
  const [penColor, setPenColor] = useState('#FA7811');
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(new Set());
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null);
  const [spotlightNodeId, setSpotlightNodeId] = useState<string | null>(null);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [showShapeDrawer, setShowShapeDrawer] = useState(false);

  // Google Drive & Online Real-Time Collaboration state
  const [driveConnected, setDriveConnected] = useState(() => Boolean(getValidDriveAccessToken()));
  const [driveSyncing, setDriveSyncing] = useState(false);
  const [showCloudSetup, setShowCloudSetup] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [boardComments, setBoardComments] = useState<CanvasComment[]>([]);
  const [remoteCursors, setRemoteCursors] = useState<RemoteCursor[]>([]);
  const [showRemoteCursors, setShowRemoteCursors] = useState(true);
  const [peerCount, setPeerCount] = useState(1);
  const [reactions, setReactions] = useState<EmojiReactionEvent[]>([]);
  const [votingActive, setVotingActive] = useState(false);
  const [collabTimer, setCollabTimer] = useState<CollabTimerState>({
    running: false,
    remainingSec: 300,
    durationSec: 300,
    updatedAt: Date.now(),
  });
  const [showStickyPopover, setShowStickyPopover] = useState(false);
  const [showFacilitationPopover, setShowFacilitationPopover] = useState(false);
  const [showBurgerMenu, setShowBurgerMenu] = useState(false);
  const [showBoardNotes, setShowBoardNotes] = useState(false);
  const [boardNotesDraft, setBoardNotesDraft] = useState('');
  const [showHelpModal, setShowHelpModal] = useState(false);
  const collabSessionRef = useRef<CollabRoomSession | null>(null);
  const clientIdRef = useRef(uid());

  // Modals & side panels
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [fullscreenPdfNodeId, setFullscreenPdfNodeId] = useState<string | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showAiSettings, setShowAiSettings] = useState(false);
  const [showAiChat, setShowAiChat] = useState(false);
  const [showBacklinks, setShowBacklinks] = useState(false);
  const [linkPickerNodeId, setLinkPickerNodeId] = useState<string | null>(null);
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [editingDocTitle, setEditingDocTitle] = useState(false);
  const [docTitleDraft, setDocTitleDraft] = useState('');
  const [showConnectorPopover, setShowConnectorPopover] = useState(false);
  const [showPenPopover, setShowPenPopover] = useState(false);
  const [showBottomViewMenu, setShowBottomViewMenu] = useState(false);

  // Presentation mode
  const [presentationActive, setPresentationActive] = useState(false);
  const [presentationSlideIds, setPresentationSlideIds] = useState<string[]>([]);
  const [presentationIndex, setPresentationIndex] = useState(0);

  // Voice recording
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStartRef = useRef<number>(0);

  // AI state
  const [aiSettings, setAiSettings] = useState<AiSettings>(DEFAULT_AI_SETTINGS);
  const [aiChatMessages, setAiChatMessages] = useState<AiChatMessage[]>([]);
  const [aiStreamingBuffer, setAiStreamingBuffer] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const undoMapRef = useRef<Map<string, SnapshotPayload[]>>(new Map());
  const redoMapRef = useRef<Map<string, SnapshotPayload[]>>(new Map());
  const [undoTick, setUndoTick] = useState(0);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    if (next.view === 'landing') window.location.hash = '#/landing';
    else if (next.view === 'login') window.location.hash = '#/login';
    else if (next.view === 'home') window.location.hash = `#/home?folder_id=${next.folderId}`;
    else if (next.view === 'document') window.location.hash = `#/document/${next.documentId}`;
  }, []);

  const reloadWorkspaceData = useCallback(async () => {
    const [fList, bList, nList, cList, sList, lList, snapList] = await Promise.all([
      dbStore.getAllFolders(),
      dbStore.getAllBoards(),
      dbStore.getAllNodes(),
      dbStore.getAllConnectors(),
      dbStore.getAllStrokes(),
      dbStore.getAllLinks(),
      dbStore.getAllSnapshots(),
    ]);
    bList.sort((a, b) => a.createdAt - b.createdAt);
    setFolders(fList);
    setAllBoards(bList);
    setAllNodes(nList);
    setAllConnectors(cList);
    setAllStrokes(sList);
    setNodeLinks(lList);
    setAllSnapshots(snapList);
    return { bList, nList };
  }, []);

  // Bootstrap app
  useEffect(() => {
    (async () => {
      const [user, savedTheme, savedAi] = await Promise.all([
        getActiveSessionUser(),
        dbStore.getPref<boolean>('darkTheme'),
        dbStore.getPref<AiSettings>('aiSettings'),
      ]);
      if (savedTheme !== undefined) setDarkTheme(savedTheme);
      if (savedAi) setAiSettings(savedAi);

      const { bList } = await reloadWorkspaceData();
      setCurrentUser(user);
      const initialRoute = parseHashRoute(Boolean(user));
      setRoute(initialRoute);
      if (initialRoute.view === 'document') {
        let doc = bList.find((b) => b.id === initialRoute.documentId);
        if (!doc) {
          const remote = await fetchSharedBoardFromCloud(initialRoute.documentId);
          if (remote) {
            doc = {
              ...remote.board,
              ownerId: user?.id ?? remote.board.ownerId,
              shared: true,
            };
            await dbStore.saveBoard(doc);
            await dbStore.replaceBoardContent(doc.id, remote.nodes, remote.connectors, remote.strokes);
            if (remote.comments?.length) {
              await dbStore.setPref(`comments_${doc.id}`, remote.comments);
            }
            await reloadWorkspaceData();
          }
        }
        if (doc) {
          setActiveBoardId(doc.id);
          setPan({ x: doc.viewportX, y: doc.viewportY });
          setZoom(doc.viewportZoom || 1);
        } else if (user) {
          navigate({ view: 'home', folderId: 'recent' });
        }
      }
      setReady(true);
    })();
  }, [reloadWorkspaceData, navigate]);

  // Listen to browser hash back/forward
  useEffect(() => {
    const onHash = () => {
      const next = parseHashRoute(Boolean(currentUser));
      setRoute(next);
      if (next.view === 'document') {
        const doc = allBoards.find((b) => b.id === next.documentId);
        if (doc) {
          setActiveBoardId(doc.id);
          setPan({ x: doc.viewportX, y: doc.viewportY });
          setZoom(doc.viewportZoom || 1);
        }
      }
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [currentUser, allBoards]);

  const activeBoard = useMemo(() => allBoards.find((b) => b.id === activeBoardId) ?? null, [allBoards, activeBoardId]);
  const boardNodes = useMemo(
    () => allNodes.filter((n) => n.boardId === activeBoardId).sort((a, b) => a.zIndex - b.zIndex),
    [allNodes, activeBoardId]
  );
  const boardConnectors = useMemo(() => allConnectors.filter((c) => c.boardId === activeBoardId), [allConnectors, activeBoardId]);
  const boardStrokes = useMemo(() => allStrokes.filter((s) => s.boardId === activeBoardId), [allStrokes, activeBoardId]);
  const boardSnapshots = useMemo(
    () => allSnapshots.filter((s) => s.boardId === activeBoardId).sort((a, b) => b.createdAt - a.createdAt),
    [allSnapshots, activeBoardId]
  );

  // Google Drive connect & sync helpers
  const syncSingleBoardToDrive = useCallback(
    async (targetBoard: Board, silent = false) => {
      const tok = getValidDriveAccessToken();
      if (!tok) {
        if (!silent) setShowCloudSetup(true);
        return;
      }
      setDriveSyncing(true);
      try {
        const bNodes = allNodes.filter((n) => n.boardId === targetBoard.id);
        const bConns = allConnectors.filter((c) => c.boardId === targetBoard.id);
        const bStrokes = allStrokes.filter((s) => s.boardId === targetBoard.id);
        const bComments = (await dbStore.getPref<CanvasComment[]>(`comments_${targetBoard.id}`)) || [];
        const { fileId, syncedAt } = await saveBoardToDrive(tok, {
          board: targetBoard,
          nodes: bNodes,
          connectors: bConns,
          strokes: bStrokes,
          comments: bComments,
        });
        const updated: Board = { ...targetBoard, driveFileId: fileId, updatedAt: syncedAt };
        await dbStore.saveBoard(updated);
        setAllBoards((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
        if (!silent) showToast('Saved to Google Drive (AtlasBoard/)');
      } catch (err) {
        if (!silent) showToast(`Drive Error: ${(err as Error).message}`);
      } finally {
        setDriveSyncing(false);
      }
    },
    [allNodes, allConnectors, allStrokes, showToast],
  );

  const syncAllFromGoogleDrive = useCallback(async () => {
    const tok = getValidDriveAccessToken();
    if (!tok || !currentUser) return;
    setDriveSyncing(true);
    try {
      const files = await listDriveBoards(tok);
      let importedCount = 0;
      for (const f of files) {
        const payload = await loadBoardFromDrive(tok, f.id);
        const local = allBoards.find((b) => b.id === payload.board.id || b.driveFileId === f.id);
        if (!local || payload.syncedAt > (local.updatedAt || 0)) {
          const syncedBoard: Board = {
            ...payload.board,
            ownerId: currentUser.id,
            driveFileId: f.id,
          };
          await dbStore.saveBoard(syncedBoard);
          await dbStore.replaceBoardContent(
            syncedBoard.id,
            payload.nodes || [],
            payload.connectors || [],
            payload.strokes || [],
          );
          if (payload.comments?.length) {
            await dbStore.setPref(`comments_${syncedBoard.id}`, payload.comments);
          }
          importedCount++;
        }
      }
      await reloadWorkspaceData();
      showToast(
        importedCount > 0
          ? `Synced ${importedCount} board(s) from Google Drive`
          : `Google Drive AtlasBoard/ folder up to date (${files.length} files)`,
      );
    } catch (err) {
      showToast(`Drive Sync: ${(err as Error).message}`);
    } finally {
      setDriveSyncing(false);
    }
  }, [allBoards, currentUser, reloadWorkspaceData, showToast]);

  const handleConnectGoogleDrive = useCallback(async () => {
    if (!hasGoogleClientId()) {
      setShowCloudSetup(true);
      return;
    }
    try {
      const { profile } = await signInWithGooglePopup('consent');
      setDriveConnected(true);
      if (currentUser && (profile.picture || profile.name)) {
        const updatedUser: UserAccount = {
          ...currentUser,
          name: profile.name || currentUser.name,
          picture: profile.picture || currentUser.picture,
        };
        await dbStore.saveUser(updatedUser);
        setCurrentUser(updatedUser);
      }
      await syncAllFromGoogleDrive();
    } catch (err) {
      showToast((err as Error).message);
    }
  }, [currentUser, syncAllFromGoogleDrive, showToast]);

  // Load comments & connect realtime session whenever active board changes
  useEffect(() => {
    if (!activeBoardId) {
      setBoardComments([]);
      return;
    }
    void dbStore.getPref<CanvasComment[]>(`comments_${activeBoardId}`).then((saved) => {
      setBoardComments(saved || []);
    });
    const b = allBoards.find((x) => x.id === activeBoardId);
    setBoardNotesDraft(b?.boardNotes || '');
  }, [activeBoardId]);

  useEffect(() => {
    if (route.view !== 'document' || !activeBoardId || !currentUser) {
      collabSessionRef.current?.disconnect();
      collabSessionRef.current = null;
      setRemoteCursors([]);
      setPeerCount(1);
      return;
    }
    const session = new CollabRoomSession(
      activeBoardId,
      clientIdRef.current,
      currentUser.name,
      currentUser.avatarColor,
      {
        onCursorsChange: (list) => setRemoteCursors(list),
        onReaction: (ev) => {
          setReactions((prev) => [...prev.slice(-12), ev]);
          window.setTimeout(() => {
            setReactions((prev) => prev.filter((x) => x.id !== ev.id));
          }, 2600);
        },
        onTimerSync: (tm) => setCollabTimer(tm),
        onBoardPatch: (snap) => {
          void dbStore
            .replaceBoardContent(activeBoardId, snap.nodes, snap.connectors, snap.strokes)
            .then(() => {
              setAllNodes((prev) => [...prev.filter((n) => n.boardId !== activeBoardId), ...snap.nodes]);
              setAllConnectors((prev) => [...prev.filter((c) => c.boardId !== activeBoardId), ...snap.connectors]);
              setAllStrokes((prev) => [...prev.filter((s) => s.boardId !== activeBoardId), ...snap.strokes]);
              if (snap.comments) setBoardComments(snap.comments);
            });
        },
        onCommentAdded: (cm) => {
          setBoardComments((prev) => {
            const next = [...prev.filter((x) => x.id !== cm.id), cm];
            void dbStore.setPref(`comments_${activeBoardId}`, next);
            return next;
          });
        },
        onPeerCountChange: (count) => setPeerCount(count),
      },
    );
    session.connect();
    collabSessionRef.current = session;
    return () => {
      session.disconnect();
      collabSessionRef.current = null;
    };
  }, [route.view, activeBoardId, currentUser]);

  // Shared board timer tick
  useEffect(() => {
    if (!collabTimer.running) return;
    const id = window.setInterval(() => {
      setCollabTimer((prev) => {
        if (!prev.running) return prev;
        if (prev.remainingSec <= 1) {
          showToast('Timer finished!');
          return { ...prev, running: false, remainingSec: 0, updatedAt: Date.now() };
        }
        return { ...prev, remainingSec: prev.remainingSec - 1, updatedAt: Date.now() };
      });
    }, 1000);
    return () => clearInterval(id);
  }, [collabTimer.running, showToast]);

  const broadcastCurrentBoard = useCallback(
    (overrideNodes?: CanvasNode[], overrideConns?: BoardConnector[], overrideStrokes?: FreehandStroke[], overrideComments?: CanvasComment[]) => {
      const b = allBoards.find((x) => x.id === activeBoardId);
      if (!b) return;
      const snap = {
        board: b,
        nodes: overrideNodes ?? boardNodes,
        connectors: overrideConns ?? boardConnectors,
        strokes: overrideStrokes ?? boardStrokes,
        comments: overrideComments ?? boardComments,
        updatedAt: Date.now(),
      };
      collabSessionRef.current?.sendBoardPatch(snap);
      if (b.shared) {
        void publishBoardToCloud(snap).then((ok) => {
          if (ok) setCloudSynced(true);
        });
      }
    },
    [allBoards, activeBoardId, boardNodes, boardConnectors, boardStrokes, boardComments],
  );

  // Root document & its multi-page tabs (Page 1, Page 2, ...)
  const rootDocument = useMemo(() => {
    const byId = new Map(allBoards.map((b) => [b.id, b]));
    let cur = activeBoard;
    while (cur?.parentBoardId) {
      cur = byId.get(cur.parentBoardId) ?? null;
    }
    return cur;
  }, [allBoards, activeBoard]);

  const documentPages = useMemo(() => {
    if (!rootDocument) return [];
    const childPages = allBoards.filter((b) => b.parentBoardId === rootDocument.id && !b.parentNodeId);
    return [rootDocument, ...childPages];
  }, [allBoards, rootDocument]);

  const breadcrumbs = useMemo(() => {
    const byId = new Map(allBoards.map((b) => [b.id, b]));
    const chain: Board[] = [];
    let cur = activeBoard;
    while (cur) {
      chain.unshift(cur);
      cur = cur.parentBoardId ? byId.get(cur.parentBoardId) ?? null : null;
    }
    return chain;
  }, [allBoards, activeBoard]);

  const currentPayload = useCallback(
    (): SnapshotPayload => ({ nodes: boardNodes, connectors: boardConnectors, strokes: boardStrokes }),
    [boardNodes, boardConnectors, boardStrokes]
  );

  const pushUndo = useCallback(() => {
    if (!activeBoardId) return;
    const stack = undoMapRef.current.get(activeBoardId) ?? [];
    stack.push(currentPayload());
    if (stack.length > 50) stack.shift();
    undoMapRef.current.set(activeBoardId, stack);
    redoMapRef.current.set(activeBoardId, []);
    setUndoTick((t) => t + 1);
  }, [activeBoardId, currentPayload]);

  const applyBoardPayload = useCallback(async (boardId: string, payload: SnapshotPayload) => {
    await dbStore.replaceBoardContent(boardId, payload.nodes, payload.connectors, payload.strokes);
    setAllNodes((prev) => [...prev.filter((n) => n.boardId !== boardId), ...payload.nodes]);
    setAllConnectors((prev) => [...prev.filter((c) => c.boardId !== boardId), ...payload.connectors]);
    setAllStrokes((prev) => [...prev.filter((s) => s.boardId !== boardId), ...payload.strokes]);
  }, []);

  const handleUndo = useCallback(async () => {
    const stack = undoMapRef.current.get(activeBoardId);
    if (!stack || stack.length === 0) return;
    const prev = stack.pop()!;
    const redo = redoMapRef.current.get(activeBoardId) ?? [];
    redo.push(currentPayload());
    redoMapRef.current.set(activeBoardId, redo);
    setUndoTick((t) => t + 1);
    await applyBoardPayload(activeBoardId, prev);
  }, [activeBoardId, currentPayload, applyBoardPayload]);

  const handleRedo = useCallback(async () => {
    const redo = redoMapRef.current.get(activeBoardId);
    if (!redo || redo.length === 0) return;
    const next = redo.pop()!;
    const stack = undoMapRef.current.get(activeBoardId) ?? [];
    stack.push(currentPayload());
    undoMapRef.current.set(activeBoardId, stack);
    setUndoTick((t) => t + 1);
    await applyBoardPayload(activeBoardId, next);
  }, [activeBoardId, currentPayload, applyBoardPayload]);

  const commitViewport = useCallback(
    async (nextPan = pan, nextZoom = zoom) => {
      if (!activeBoard) return;
      const updated = {
        ...activeBoard,
        viewportX: nextPan.x,
        viewportY: nextPan.y,
        viewportZoom: nextZoom,
        updatedAt: Date.now(),
      };
      setAllBoards((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      await dbStore.saveBoard(updated);
    },
    [activeBoard, pan, zoom]
  );

  const focusOnNode = useCallback(
    (node: CanvasNode, targetZoom = 1) => {
      const vw = window.innerWidth - (showShapeDrawer ? 224 : 0) - (showBacklinks ? 304 : 0) - (showAiChat ? 320 : 0);
      const vh = window.innerHeight - 130;
      const nz = Math.min(2, Math.max(0.25, targetZoom));
      const nx = vw / 2 - (node.x + node.width / 2) * nz;
      const ny = vh / 2 - (node.y + node.height / 2) * nz;
      setZoom(nz);
      setPan({ x: nx, y: ny });
      void commitViewport({ x: nx, y: ny }, nz);
    },
    [showShapeDrawer, showBacklinks, showAiChat, commitViewport]
  );

  const openDocument = useCallback(
    async (boardId: string, options?: { focusNodeId?: string; openAi?: boolean }) => {
      if (activeBoardId) await commitViewport();
      const b = allBoards.find((x) => x.id === boardId);
      if (!b) return;
      const touched = { ...b, lastOpenedAt: Date.now() };
      setAllBoards((prev) => prev.map((x) => (x.id === touched.id ? touched : x)));
      await dbStore.saveBoard(touched);

      setActiveBoardId(b.id);
      setSelectedNodeIds(new Set());
      setSelectedConnectorId(null);
      setSpotlightNodeId(null);
      setEditingNodeId(null);
      setPan({ x: b.viewportX, y: b.viewportY });
      setZoom(b.viewportZoom || 1);
      navigate({ view: 'document', documentId: b.id });

      if (options?.openAi) {
        setShowAiChat(true);
        if (aiSettings.mode === 'DISABLED') setShowAiSettings(true);
      }
      if (options?.focusNodeId) {
        const target = allNodes.find((n) => n.id === options.focusNodeId);
        if (target) {
          setSelectedNodeIds(new Set([target.id]));
          setTimeout(() => focusOnNode(target, 1.0), 40);
        }
      }
    },
    [activeBoardId, allBoards, allNodes, aiSettings.mode, commitViewport, focusOnNode, navigate]
  );

  const createBlankBoard = useCallback(
    async (folderId?: string | null, openAiOnLaunch = false) => {
      if (!currentUser) return;
      const now = Date.now();
      const nb: Board = {
        id: uid(),
        ownerId: currentUser.id,
        title: 'Blank document',
        folderId: folderId ?? null,
        parentBoardId: null,
        parentNodeId: null,
        starred: false,
        trashed: false,
        shared: false,
        joinCode: generateJoinCode(),
        workspace: currentUser.workspaceName,
        viewportX: 0,
        viewportY: 0,
        viewportZoom: 1,
        createdAt: now,
        updatedAt: now,
        lastOpenedAt: now,
      };
      await dbStore.saveBoard(nb);
      setAllBoards((prev) => [...prev, nb]);
      setActiveBoardId(nb.id);
      setPan({ x: 0, y: 0 });
      setZoom(1);
      navigate({ view: 'document', documentId: nb.id });
      if (openAiOnLaunch) {
        setShowAiChat(true);
        if (aiSettings.mode === 'DISABLED') setShowAiSettings(true);
      }
    },
    [currentUser, aiSettings.mode, navigate]
  );

  const createFromTemplate = useCallback(
    async (spec: StarterTemplate, ownerIdOverride?: string) => {
      const ownerId = ownerIdOverride ?? currentUser?.id;
      if (!ownerId) return;
      const now = Date.now();
      const b: Board = {
        id: uid(),
        ownerId,
        title: spec.name,
        folderId: null,
        parentBoardId: null,
        parentNodeId: null,
        starred: false,
        trashed: false,
        shared: false,
        joinCode: generateJoinCode(),
        workspace: currentUser?.workspaceName ?? 'Personal Workspace',
        viewportX: 0,
        viewportY: 0,
        viewportZoom: 1,
        createdAt: now,
        updatedAt: now,
        lastOpenedAt: now,
      };
      const payload = spec.build(b.id, now);
      await dbStore.saveBoard(b);
      await dbStore.replaceBoardContent(b.id, payload.nodes, payload.connectors, payload.strokes);
      await reloadWorkspaceData();
      setActiveBoardId(b.id);
      setPan({ x: 0, y: 0 });
      setZoom(1);
      navigate({ view: 'document', documentId: b.id });
    },
    [currentUser, reloadWorkspaceData, navigate]
  );

  const handleAuthenticated = useCallback(
    async (user: UserAccount) => {
      setCurrentUser(user);
      const hasDrive = Boolean(getValidDriveAccessToken());
      setDriveConnected(hasDrive);
      await reloadWorkspaceData();
      if (pendingTemplateId) {
        const tpl = STARTER_TEMPLATES.find((t) => t.id === pendingTemplateId);
        setPendingTemplateId(null);
        if (tpl) {
          await createFromTemplate(tpl, user.id);
          return;
        }
      }
      navigate({ view: 'home', folderId: 'recent' });
    },
    [pendingTemplateId, reloadWorkspaceData, createFromTemplate, navigate]
  );

  const fitToScreen = useCallback(() => {
    if (boardNodes.length === 0) {
      setZoom(1);
      setPan({ x: 0, y: 0 });
      return;
    }
    const minX = Math.min(...boardNodes.map((n) => n.x)) - 80;
    const minY = Math.min(...boardNodes.map((n) => n.y)) - 80;
    const maxX = Math.max(...boardNodes.map((n) => n.x + n.width)) + 80;
    const maxY = Math.max(...boardNodes.map((n) => n.y + n.height)) + 80;
    const vw = window.innerWidth - (showShapeDrawer ? 280 : 80);
    const vh = window.innerHeight - 170;
    const nz = Math.min(1.3, Math.max(0.05, Math.min(vw / Math.max(200, maxX - minX), vh / Math.max(200, maxY - minY))));
    const nx = vw / 2 - ((minX + maxX) / 2) * nz;
    const ny = vh / 2 - ((minY + maxY) / 2) * nz;
    setZoom(nz);
    setPan({ x: nx, y: ny });
    void commitViewport({ x: nx, y: ny }, nz);
  }, [boardNodes, showShapeDrawer, commitViewport]);

  const viewportCenterWorld = useCallback(() => {
    const vw = (window.innerWidth - (showShapeDrawer ? 240 : 60)) / 2;
    const vh = (window.innerHeight - 120) / 2;
    return { x: (vw - pan.x) / zoom, y: (vh - pan.y) / zoom };
  }, [pan, zoom, showShapeDrawer]);

  const addNode = useCallback(
    async (partial: Partial<CanvasNode> & { type: CanvasNode['type'] }) => {
      pushUndo();
      const c = viewportCenterWorld();
      const now = Date.now();
      const w = partial.width ?? 220;
      const h = partial.height ?? 130;
      let targetX = Math.round((partial.x ?? c.x - w / 2) / 20) * 20;
      let targetY = Math.round((partial.y ?? c.y - h / 2) / 20) * 20;
      if (partial.x === undefined && partial.y === undefined) {
        const startX = targetX;
        let step = 0;
        const overlapsExisting = (tx: number, ty: number) =>
          boardNodes.some(
            (n) =>
              n.x < tx + w + 20 &&
              n.x + n.width + 20 > tx &&
              n.y < ty + h + 20 &&
              n.y + n.height + 20 > ty,
          );
        while (step < 18 && overlapsExisting(targetX, targetY)) {
          step++;
          const col = step % 3;
          const row = Math.floor(step / 3);
          targetX = startX + col * (Math.round((w + 40) / 20) * 20);
          targetY = Math.round((c.y - h / 2) / 20) * 20 + row * (Math.round((h + 40) / 20) * 20);
        }
      }
      const node: CanvasNode = {
        id: uid(),
        boardId: activeBoardId,
        title: 'New Node',
        content: '',
        x: targetX,
        y: targetY,
        width: w,
        height: h,
        colorHex: '#FA7811',
        tags: [],
        checklist: [],
        mediaId: null,
        codeLanguage: 'typescript',
        pdfPage: 0,
        pdfPageCount: 0,
        audioDurationMs: 0,
        shapeKind: 'RECTANGLE',
        subBoardId: null,
        kanbanStatus: 'NONE',
        slideOrder: null,
        zIndex: boardNodes.reduce((m, n) => Math.max(m, n.zIndex), 0) + 1,
        createdAt: now,
        updatedAt: now,
        ...partial,
      };
      setAllNodes((prev) => [...prev, node]);
      setSelectedNodeIds(new Set([node.id]));
      await dbStore.saveNode(node);
      return node;
    },
    [activeBoardId, boardNodes, pushUndo, viewportCenterWorld]
  );

  const handleFilesAdded = useCallback(
    async (files: FileList | File[], worldPos?: { x: number; y: number }) => {
      const list = Array.from(files);
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        const mediaId = uid();
        await dbStore.saveMedia({ id: mediaId, mimeType: file.type, name: file.name, blob: file, createdAt: Date.now() });
        if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
          const count = await getPdfPageCountFromBlob(file).catch(() => 1);
          await addNode({
            type: 'PDF',
            title: file.name,
            content: `PDF (${count} pages)`,
            mediaId,
            pdfPage: 0,
            pdfPageCount: count,
            width: 270,
            height: 310,
            colorHex: '#FB7185',
            x: worldPos ? worldPos.x + i * 30 : undefined,
            y: worldPos ? worldPos.y + i * 30 : undefined,
          });
        } else if (file.type.startsWith('image/')) {
          await addNode({
            type: 'IMAGE',
            title: file.name || 'Image',
            content: '',
            mediaId,
            width: 280,
            height: 230,
            colorHex: '#2888FA',
            x: worldPos ? worldPos.x + i * 30 : undefined,
            y: worldPos ? worldPos.y + i * 30 : undefined,
          });
        }
      }
    },
    [addNode]
  );

  const handlePasteClipboardImage = useCallback(async () => {
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const imgType = item.types.find((t) => t.startsWith('image/'));
        if (imgType) {
          const blob = await item.getType(imgType);
          const file = new File([blob], 'clipboard-image.png', { type: imgType });
          await handleFilesAdded([file]);
          return;
        }
      }
      showToast('No image found in clipboard');
    } catch {
      showToast('Use Ctrl+V directly on canvas to paste images');
    }
  }, [handleFilesAdded, showToast]);

  const toggleVoiceRecording = useCallback(async () => {
    if (!isRecordingVoice) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const rec = new MediaRecorder(stream);
        voiceChunksRef.current = [];
        rec.ondataavailable = (ev) => {
          if (ev.data.size > 0) voiceChunksRef.current.push(ev.data);
        };
        rec.onstop = async () => {
          stream.getTracks().forEach((t) => t.stop());
          const blob = new Blob(voiceChunksRef.current, { type: rec.mimeType || 'audio/webm' });
          const dur = Math.max(500, Date.now() - voiceStartRef.current);
          const mediaId = uid();
          await dbStore.saveMedia({ id: mediaId, mimeType: blob.type, name: 'voice-memo.webm', blob, createdAt: Date.now() });
          await addNode({
            type: 'VOICE',
            title: 'Voice Memo',
            content: `${Math.round(dur / 1000)}s recording`,
            mediaId,
            audioDurationMs: dur,
            waveform: Array.from({ length: 24 }, () => 0.25 + Math.random() * 0.72),
            width: 270,
            height: 135,
            colorHex: '#FB7185',
          });
        };
        rec.start();
        mediaRecorderRef.current = rec;
        voiceStartRef.current = Date.now();
        setIsRecordingVoice(true);
        showToast('Recording voice memo...');
      } catch {
        showToast('Microphone permission denied');
      }
    } else {
      mediaRecorderRef.current?.stop();
      mediaRecorderRef.current = null;
      setIsRecordingVoice(false);
    }
  }, [isRecordingVoice, addNode, showToast]);

  const createSnapshot = useCallback(
    async (label: string) => {
      if (!activeBoardId) return;
      const snap: BoardSnapshot = {
        id: uid(),
        boardId: activeBoardId,
        label,
        payload: currentPayload(),
        createdAt: Date.now(),
      };
      setAllSnapshots((prev) => [snap, ...prev]);
      await dbStore.saveSnapshot(snap);
    },
    [activeBoardId, currentPayload]
  );

  const handleDeleteSelected = useCallback(async () => {
    if (selectedConnectorId) {
      pushUndo();
      setAllConnectors((prev) => prev.filter((c) => c.id !== selectedConnectorId));
      await dbStore.deleteConnector(selectedConnectorId);
      setSelectedConnectorId(null);
      return;
    }
    if (selectedNodeIds.size === 0) return;
    pushUndo();
    const ids = new Set(selectedNodeIds);
    setAllNodes((prev) => prev.filter((n) => !ids.has(n.id)));
    setAllConnectors((prev) => prev.filter((c) => !ids.has(c.fromNodeId) && !ids.has(c.toNodeId)));
    setNodeLinks((prev) => prev.filter((l) => !ids.has(l.sourceNodeId) && !ids.has(l.targetNodeId)));
    setSelectedNodeIds(new Set());
    for (const id of ids) await dbStore.deleteNode(id);
  }, [selectedConnectorId, selectedNodeIds, pushUndo]);

  const handleTransformSelected = useCallback(
    async (kind: TransformKind) => {
      const selected = boardNodes.filter((n) => selectedNodeIds.has(n.id));
      if (selected.length < 2) {
        showToast('Select at least 2 shapes/cards to transform');
        return;
      }
      await createSnapshot(`Before ${kind.toLowerCase().replace('_', ' ')}`);
      pushUndo();

      let workingNodes = selected;
      let edgeLabels = new Map<string, string>();
      if (aiSettings.mode !== 'DISABLED' && kind !== 'PRESENTATION') {
        setAiBusy(true);
        try {
          const plan = await requestSemanticTransform(aiSettings, kind, selected);
          if (plan.length > 0) {
            const titleMap = new Map(plan.map((p) => [p.nodeId, p.title]));
            edgeLabels = new Map(plan.map((p) => [p.nodeId, p.edgeLabel ?? '']));
            workingNodes = selected.map((n) => ({ ...n, title: titleMap.get(n.id) || n.title }));
          }
        } catch {
          // fallback offline
        } finally {
          setAiBusy(false);
        }
      }

      const res = transformSelectionOffline(kind, activeBoardId, workingNodes, boardConnectors);
      const updatedMap = new Map(res.updatedNodes.map((n) => [n.id, n]));
      const nextNodes = boardNodes.map((n) => updatedMap.get(n.id) ?? n);

      let nextConns = boardConnectors;
      if (res.newConnectors.length > 0) {
        const selIds = new Set(res.updatedNodes.map((n) => n.id));
        const kept = boardConnectors.filter((c) => !(selIds.has(c.fromNodeId) && selIds.has(c.toNodeId)));
        const labeled = res.newConnectors.map((c) => ({ ...c, label: edgeLabels.get(c.toNodeId) || c.label }));
        nextConns = [...kept, ...labeled];
      }

      await applyBoardPayload(activeBoardId, { nodes: nextNodes, connectors: nextConns, strokes: boardStrokes });
      if (kind === 'PRESENTATION' && res.orderedSlideNodeIds.length > 0) {
        setPresentationSlideIds(res.orderedSlideNodeIds);
        setPresentationIndex(0);
        setPresentationActive(true);
        const first = nextNodes.find((n) => n.id === res.orderedSlideNodeIds[0]);
        if (first) focusOnNode(first, 1.15);
      } else {
        setTimeout(() => fitToScreen(), 20);
        showToast(`Transformed ${res.updatedNodes.length} items`);
      }
    },
    [
      boardNodes,
      selectedNodeIds,
      aiSettings,
      activeBoardId,
      boardConnectors,
      boardStrokes,
      createSnapshot,
      pushUndo,
      applyBoardPayload,
      focusOnNode,
      fitToScreen,
      showToast,
    ]
  );

  // Global keyboard shortcuts (only active in Document Editor)
  useEffect(() => {
    if (route.view !== 'document') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        setIsSpacePressed(true);
      }
      const inInput = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      const modalOpen = Boolean(
        editingNodeId || showSearch || showTemplates || showSnapshots || showExport || showAiSettings || fullscreenPdfNodeId || showShareDialog
      );

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setShowSearch(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !inInput && !modalOpen) {
        e.preventDefault();
        if (e.shiftKey) void handleRedo();
        else void handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !inInput && !modalOpen) {
        e.preventDefault();
        void handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !inInput && !modalOpen) {
        e.preventDefault();
        setSelectedNodeIds(new Set(boardNodes.map((n) => n.id)));
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !inInput && !modalOpen) {
        void handleDeleteSelected();
      } else if (e.key === 'Escape') {
        if (presentationActive) setPresentationActive(false);
        else if (showSearch) setShowSearch(false);
        else if (editingNodeId) setEditingNodeId(null);
        else setSelectedNodeIds(new Set());
      } else if (presentationActive && (e.key === 'ArrowRight' || e.key === 'PageDown')) {
        const next = Math.min(presentationSlideIds.length - 1, presentationIndex + 1);
        setPresentationIndex(next);
        const node = boardNodes.find((n) => n.id === presentationSlideIds[next]);
        if (node) focusOnNode(node, 1.15);
      } else if (presentationActive && (e.key === 'ArrowLeft' || e.key === 'PageUp')) {
        const prev = Math.max(0, presentationIndex - 1);
        setPresentationIndex(prev);
        const node = boardNodes.find((n) => n.id === presentationSlideIds[prev]);
        if (node) focusOnNode(node, 1.15);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setIsSpacePressed(false);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) void handleFilesAdded([f]);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('paste', onPaste);
    };
  }, [
    route.view,
    editingNodeId,
    showSearch,
    showTemplates,
    showSnapshots,
    showExport,
    showAiSettings,
    fullscreenPdfNodeId,
    showShareDialog,
    presentationActive,
    presentationIndex,
    presentationSlideIds,
    boardNodes,
    handleUndo,
    handleRedo,
    handleDeleteSelected,
    handleFilesAdded,
    focusOnNode,
  ]);

  if (!ready) {
    return (
      <div className="w-full h-full bg-[#FAFBFC] text-[#282C33] flex items-center justify-center text-sm font-semibold">
        Loading AtlasBoard Workspace...
      </div>
    );
  }

  // Route 1: Landing Page
  if (route.view === 'landing') {
    return (
      <LandingPage
        onGoLogin={() => navigate({ view: 'login' })}
        onQuickGoogleLogin={async () => {
          const user = await loginOrRegisterWithProvider({ provider: 'google', email: 'demo@gmail.com', name: 'Demo User', rememberMe: true });
          await handleAuthenticated(user);
        }}
        onOpenTemplateAfterAuth={(templateId) => {
          setPendingTemplateId(templateId);
          if (currentUser) {
            const tpl = STARTER_TEMPLATES.find((t) => t.id === templateId);
            if (tpl) void createFromTemplate(tpl);
          } else {
            navigate({ view: 'login' });
          }
        }}
      />
    );
  }

  // Route 2: Google Login (#/login)
  if (route.view === 'login' || !currentUser) {
    return (
      <AuthScreen
        onAuthenticated={(user) => void handleAuthenticated(user)}
        onJoinCodeSubmit={async (code) => {
          let target = allBoards.find((b) => b.joinCode === code && !b.trashed);
          if (!target) {
            const remote = await fetchSharedBoardFromCloud(code);
            if (remote) {
              target = { ...remote.board, shared: true };
              await dbStore.saveBoard(target);
              await dbStore.replaceBoardContent(target.id, remote.nodes, remote.connectors, remote.strokes);
              if (remote.comments?.length) await dbStore.setPref(`comments_${target.id}`, remote.comments);
            }
          }
          if (!target) return false;
          const guest = await loginOrRegisterWithProvider({ provider: 'google', email: 'guest@gmail.com', name: 'Guest Collaborator', rememberMe: true });
          setCurrentUser(guest);
          await reloadWorkspaceData();
          await openDocument(target.id);
          return true;
        }}
        onBackToLanding={() => navigate({ view: 'landing' })}
      />
    );
  }

  // Route 3: Documents Home (lucid.app/documents#/home?folder_id=recent)
  if (route.view === 'home') {
    return (
      <>
        <DocumentsHome
          user={currentUser}
          activeFolder={route.folderId}
          folders={folders}
          boards={allBoards}
          allNodes={allNodes}
          allConnectors={allConnectors}
          driveConnected={driveConnected}
          driveSyncing={driveSyncing}
          onSyncGoogleDrive={() => void syncAllFromGoogleDrive()}
          onConnectGoogleDrive={() => void handleConnectGoogleDrive()}
          onOpenCloudSettings={() => setShowCloudSetup(true)}
          onSelectFolder={(folderId) => navigate({ view: 'home', folderId })}
        onOpenBoard={(id, openAi) => void openDocument(id, { openAi })}
        onCreateBlankBoard={(folderId, openAi) => void createBlankBoard(folderId, openAi)}
        onCreateFromTemplate={(tpl) => void createFromTemplate(tpl)}
        onCreateFolder={async (name) => {
          const f: Folder = {
            id: uid(),
            ownerId: currentUser.id,
            name,
            parentId: null,
            colorHex: '#FA7811',
            createdAt: Date.now(),
          };
          await dbStore.saveFolder(f);
          setFolders((p) => [...p, f]);
        }}
        onDeleteFolder={async (folderId) => {
          await dbStore.deleteFolder(folderId);
          setFolders((p) => p.filter((f) => f.id !== folderId));
          if (route.folderId === folderId) navigate({ view: 'home', folderId: 'my-documents' });
        }}
        onRenameBoard={async (boardId, newTitle) => {
          const b = allBoards.find((x) => x.id === boardId);
          if (!b) return;
          const u = { ...b, title: newTitle, updatedAt: Date.now() };
          await dbStore.saveBoard(u);
          setAllBoards((p) => p.map((x) => (x.id === boardId ? u : x)));
        }}
        onToggleStar={async (boardId) => {
          const b = allBoards.find((x) => x.id === boardId);
          if (!b) return;
          const u = { ...b, starred: !b.starred };
          await dbStore.saveBoard(u);
          setAllBoards((p) => p.map((x) => (x.id === boardId ? u : x)));
        }}
        onDuplicateBoard={async (boardId) => {
          const orig = allBoards.find((x) => x.id === boardId);
          if (!orig) return;
          const now = Date.now();
          const newId = uid();
          const copyBoard: Board = {
            ...orig,
            id: newId,
            title: `${orig.title} (Copy)`,
            joinCode: generateJoinCode(),
            createdAt: now,
            updatedAt: now,
          };
          const nodeIdMap = new Map<string, string>();
          const origNodes = allNodes.filter((n) => n.boardId === boardId);
          const copiedNodes = origNodes.map((n) => {
            const nid = uid();
            nodeIdMap.set(n.id, nid);
            return { ...n, id: nid, boardId: newId, createdAt: now, updatedAt: now };
          });
          const copiedConns = allConnectors
            .filter((c) => c.boardId === boardId)
            .map((c) => ({
              ...c,
              id: uid(),
              boardId: newId,
              fromNodeId: nodeIdMap.get(c.fromNodeId) ?? c.fromNodeId,
              toNodeId: nodeIdMap.get(c.toNodeId) ?? c.toNodeId,
            }));
          await dbStore.saveBoard(copyBoard);
          await dbStore.replaceBoardContent(newId, copiedNodes, copiedConns, []);
          await reloadWorkspaceData();
        }}
        onMoveBoardToFolder={async (boardId, folderId) => {
          const b = allBoards.find((x) => x.id === boardId);
          if (!b) return;
          const u = { ...b, folderId, updatedAt: Date.now() };
          await dbStore.saveBoard(u);
          setAllBoards((p) => p.map((x) => (x.id === boardId ? u : x)));
        }}
        onTrashBoard={async (boardId, trashed) => {
          const b = allBoards.find((x) => x.id === boardId);
          if (!b) return;
          const u = { ...b, trashed, updatedAt: Date.now() };
          await dbStore.saveBoard(u);
          setAllBoards((p) => p.map((x) => (x.id === boardId ? u : x)));
        }}
        onDeleteBoardForever={async (boardId) => {
          await dbStore.deleteBoard(boardId);
          await reloadWorkspaceData();
        }}
        onImportAtlas={async (file) => {
          const imported = await importBoardFromAtlasZip(file);
          if (imported) {
            const u = { ...imported, ownerId: currentUser.id };
            await dbStore.saveBoard(u);
            await reloadWorkspaceData();
            await openDocument(u.id);
          }
        }}
        onSwitchWorkspace={async (ws) => {
          const u = { ...currentUser, workspaceName: ws };
          await dbStore.saveUser(u);
          setCurrentUser(u);
        }}
        onLogout={() => {
          clearSession();
          setCurrentUser(null);
          navigate({ view: 'login' });
        }}
      />
        {showCloudSetup && (
          <CloudSetupModal
            driveConnected={driveConnected}
            onConnectDrive={handleConnectGoogleDrive}
            onSyncDrive={syncAllFromGoogleDrive}
            onClose={() => {
              setDriveConnected(Boolean(getValidDriveAccessToken()));
              setShowCloudSetup(false);
            }}
          />
        )}
      </>
    );
  }

  // Route 4: Lucidchart-Exact Diagramming Editor (#/document/:id)
  const aiActive = aiSettings.mode !== 'DISABLED';
  const canUndo = (undoMapRef.current.get(activeBoardId)?.length ?? 0) > 0 && undoTick >= 0;
  const canRedo = (redoMapRef.current.get(activeBoardId)?.length ?? 0) > 0 && undoTick >= 0;
  const userInitials = currentUser.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className={`w-full h-full flex flex-col overflow-hidden ${darkTheme ? 'bg-[#1E1F22] text-slate-100' : 'bg-[#FAFBFC] text-[#282C33]'}`}>
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleFilesAdded(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) void handleFilesAdded(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Top Lucidchart + Miro Collaboration Editor Header + Formatting Bar */}
      {!presentationActive && (
        <header className={`relative z-50 border-b shrink-0 ${darkTheme ? 'bg-[#18191D] border-[#3F424B]' : 'bg-white border-[#DFE3E8]'}`}>
          {/* Top Document Bar */}
          <div className="h-12 px-3 flex items-center justify-between gap-2 border-b border-slate-500/15">
            <div className="flex items-center gap-2 min-w-0">
              <button
                onClick={() => {
                  void commitViewport();
                  navigate({ view: 'home', folderId: 'recent' });
                }}
                className="p-1.5 rounded-lg hover:bg-slate-500/15 flex items-center gap-1.5 text-xs font-semibold"
                title="Back to Documents Home"
              >
                <AtlasIconMark size={22} />
              </button>

              <button
                onClick={() => setShowShapeDrawer((v) => !v)}
                className={`p-1.5 rounded-lg ${showShapeDrawer ? 'bg-[#FFF7ED] text-[#CC4E00]' : 'hover:bg-slate-500/15'}`}
                title="Toggle Shapes & Media Panel"
              >
                <PanelLeft className="w-4 h-4" />
              </button>

              {editingDocTitle && activeBoard ? (
                <input
                  autoFocus
                  value={docTitleDraft}
                  onChange={(e) => setDocTitleDraft(e.target.value)}
                  onBlur={async () => {
                    if (docTitleDraft.trim()) {
                      const u = { ...activeBoard, title: docTitleDraft.trim(), updatedAt: Date.now() };
                      await dbStore.saveBoard(u);
                      setAllBoards((p) => p.map((b) => (b.id === u.id ? u : b)));
                    }
                    setEditingDocTitle(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                  }}
                  className="px-2 py-0.5 rounded border border-sky-400 bg-transparent text-sm font-bold outline-none"
                />
              ) : (
                <button
                  onClick={() => {
                    if (!activeBoard) return;
                    setDocTitleDraft(activeBoard.title);
                    setEditingDocTitle(true);
                  }}
                  className="font-bold text-sm truncate hover:underline max-w-[180px]"
                  title="Click to rename document"
                >
                  {activeBoard?.title ?? 'Untitled'}
                </button>
              )}

              {/* Lucidchart Draft / Live Status Pill */}
              <button
                onClick={async () => {
                  if (!activeBoard) return;
                  const updated = { ...activeBoard, shared: !activeBoard.shared, updatedAt: Date.now() };
                  await dbStore.saveBoard(updated);
                  setAllBoards((p) => p.map((b) => (b.id === updated.id ? updated : b)));
                  if (updated.shared) {
                    const ok = await publishBoardToCloud({
                      board: updated,
                      nodes: boardNodes,
                      connectors: boardConnectors,
                      strokes: boardStrokes,
                      comments: boardComments,
                      updatedAt: Date.now(),
                    });
                    setCloudSynced(ok);
                    showToast('Board is Live for collaborators');
                  } else {
                    showToast('Switched to Draft');
                  }
                }}
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                  activeBoard?.shared
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                    : darkTheme
                      ? 'bg-[#2B2D31] border-[#3F424B] text-slate-300'
                      : 'bg-[#F2F3F5] border-[#DFE3E8] text-[#4B5563]'
                }`}
                title="Toggle Draft / Live Collaboration Status"
              >
                <span className={`w-2 h-2 rounded-full ${activeBoard?.shared ? 'bg-emerald-500' : 'bg-[#635DFF]'}`} />
                {activeBoard?.shared ? 'Live' : 'Draft'}
              </button>

              {/* Hamburger Menu */}
              <div className="relative">
                <button
                  onClick={() => setShowBurgerMenu((v) => !v)}
                  className="p-1.5 rounded-lg hover:bg-slate-500/15"
                  title="Board Menu"
                >
                  <Menu className="w-4 h-4" />
                </button>
                {showBurgerMenu && (
                  <div className="absolute left-0 mt-1.5 w-60 rounded-xl border border-[#DFE3E8] bg-white text-[#282C33] shadow-2xl py-1.5 z-50 text-xs">
                    <div className="px-3.5 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
                      Board View
                    </div>
                    <div className="px-3 py-1 flex gap-1">
                      {(['CANVAS', 'KANBAN', 'TABLE'] as BoardViewMode[]).map((vm) => (
                        <button
                          key={vm}
                          onClick={() => {
                            setViewMode(vm);
                            setShowBurgerMenu(false);
                          }}
                          className={`flex-1 py-1 rounded text-[11px] font-semibold ${
                            viewMode === vm ? 'bg-[#282C33] text-white' : 'bg-[#FAFBFC] hover:bg-[#F2F3F5] text-[#282C33]'
                          }`}
                        >
                          {vm[0] + vm.slice(1).toLowerCase()}
                        </button>
                      ))}
                    </div>
                    <hr className="my-1 border-[#F2F3F5]" />
                    <button
                      onClick={() => { setShowBurgerMenu(false); setShowSearch(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center gap-2"
                    >
                      <Search className="w-3.5 h-3.5 text-[#282C33]" /> Find on Canvas (Ctrl+F)
                    </button>
                    <button
                      onClick={() => { setShowBurgerMenu(false); setShowBacklinks((v) => !v); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center gap-2"
                    >
                      <Link2 className="w-3.5 h-3.5 text-[#AB4200]" /> {showBacklinks ? 'Hide Backlinks Panel' : 'Backlinks Panel'}
                    </button>
                    <button
                      onClick={() => { setShowBurgerMenu(false); setShowTemplates(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center gap-2"
                    >
                      <LayoutGrid className="w-3.5 h-3.5 text-[#FA7811]" /> Templates Library
                    </button>
                    <button
                      onClick={() => { setShowBurgerMenu(false); setShowSnapshots(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center gap-2"
                    >
                      <History className="w-3.5 h-3.5 text-[#635DFF]" /> Version History
                    </button>
                    <button
                      onClick={() => {
                        setGridStyle((g) => (g === 'SQUARE' ? 'DOT' : g === 'DOT' ? 'NONE' : 'SQUARE'));
                      }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2"><Grid className="w-3.5 h-3.5 text-slate-600" /> Canvas Grid</span>
                      <span className="text-[10px] font-bold text-[#2888FA]">{gridStyle[0] + gridStyle.slice(1).toLowerCase()}</span>
                    </button>
                    <button
                      onClick={async () => {
                        const next = !darkTheme;
                        setDarkTheme(next);
                        await dbStore.setPref('darkTheme', next);
                      }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2">
                        {darkTheme ? <Sun className="w-3.5 h-3.5 text-amber-500" /> : <Moon className="w-3.5 h-3.5 text-slate-600" />} Theme
                      </span>
                      <span className="text-[10px] font-bold text-[#6B7280]">{darkTheme ? 'Dark' : 'Light'}</span>
                    </button>
                    <button
                      onClick={() => { setShowBurgerMenu(false); setShowAiSettings(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center justify-between"
                    >
                      <span className="flex items-center gap-2"><BrainCircuit className="w-3.5 h-3.5 text-[#2888FA]" /> Atlas AI Settings</span>
                      <span className="text-[10px] font-bold text-[#6B7280]">{aiSettings.mode === 'DISABLED' ? 'Off' : 'On'}</span>
                    </button>
                    <button
                      onClick={() => { setShowBurgerMenu(false); setShowExport(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center gap-2"
                    >
                      <FileText className="w-3.5 h-3.5 text-emerald-600" /> Export (.atlas, PNG, PDF, MD)
                    </button>
                    <button
                      onClick={() => { setShowBurgerMenu(false); setShowCloudSetup(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center gap-2"
                    >
                      <Cloud className="w-3.5 h-3.5 text-[#2888FA]" /> Google Drive &amp; Cloud Setup
                    </button>
                    <hr className="my-1 border-[#F2F3F5]" />
                    <button
                      onClick={() => {
                        setShowBurgerMenu(false);
                        navigate({ view: 'home', folderId: 'recent' });
                      }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center gap-2"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" /> Back to Documents Home
                    </button>
                  </div>
                )}
              </div>

              {/* Google Drive Sync Indicator */}
              <button
                onClick={() => {
                  if (activeBoard && driveConnected) void syncSingleBoardToDrive(activeBoard);
                  else setShowCloudSetup(true);
                }}
                className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-slate-500/15 text-[11px] font-medium"
                title={driveConnected ? 'Save board to Google Drive AtlasBoard/ folder' : 'Connect Google Drive'}
              >
                <Cloud className={`w-4 h-4 ${driveConnected ? 'text-[#2888FA]' : 'opacity-50'} ${driveSyncing ? 'animate-pulse' : ''}`} />
                <span className="hidden lg:inline">
                  {driveSyncing ? 'Syncing...' : activeBoard?.driveFileId ? 'Saved to Drive' : driveConnected ? 'Save to Drive' : 'Cloud Setup'}
                </span>
              </button>
            </div>

            {/* Right Cluster: Miro Facilitation + Cursors + Avatar + Present + Share + Copy Link */}
            <div className="flex items-center gap-1.5 text-xs">
              {/* Miro Facilitation & Reactions Bar */}
              <div className="relative">
                <button
                  onClick={() => setShowFacilitationPopover((v) => !v)}
                  className={`px-2.5 py-1.5 rounded-lg border flex items-center gap-1.5 font-medium transition-colors ${
                    collabTimer.running || votingActive || toolMode === 'LASER'
                      ? 'border-[#FA7811] bg-[#FFF7ED] text-[#AB4200]'
                      : darkTheme
                        ? 'border-[#3F424B] hover:bg-[#2B2D31]'
                        : 'border-[#DFE3E8] hover:bg-[#FAFBFC]'
                  }`}
                  title="Reactions, Timer, Voting & Laser Pointer"
                >
                  <Smile className="w-4 h-4 text-[#FA7811]" />
                  {collabTimer.running ? (
                    <span className="font-mono font-bold text-[11px]">
                      {Math.floor(collabTimer.remainingSec / 60)}:{String(collabTimer.remainingSec % 60).padStart(2, '0')}
                    </span>
                  ) : votingActive ? (
                    <span className="text-[11px] font-bold">Voting ON</span>
                  ) : (
                    <span className="hidden xl:inline">React</span>
                  )}
                </button>

                {showFacilitationPopover && (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute right-0 mt-1.5 w-72 rounded-2xl border border-[#DFE3E8] bg-white text-[#282C33] shadow-2xl p-3.5 z-50 space-y-3"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">Live Facilitation &amp; Reactions</span>
                      <button onClick={() => setShowFacilitationPopover(false)}>
                        <X className="w-3.5 h-3.5 text-[#6B7280]" />
                      </button>
                    </div>
                    <div className="grid grid-cols-6 gap-1">
                      {MIRO_REACTIONS.map((rx) => (
                        <button
                          key={rx.label}
                          onClick={() => {
                            const ev: EmojiReactionEvent = {
                              id: uid(),
                              emoji: rx.emoji,
                              label: rx.label,
                              senderName: currentUser.name.split(' ')[0],
                              xPercent: 25 + Math.random() * 50,
                              createdAt: Date.now(),
                            };
                            setReactions((p) => [...p.slice(-12), ev]);
                            window.setTimeout(() => {
                              setReactions((p) => p.filter((x) => x.id !== ev.id));
                            }, 2600);
                            collabSessionRef.current?.sendReaction(ev);
                          }}
                          className="py-1.5 rounded-lg hover:bg-[#FAFBFC] text-xl flex items-center justify-center border border-transparent hover:border-[#DFE3E8]"
                          title={rx.label}
                        >
                          {rx.emoji}
                        </button>
                      ))}
                    </div>
                    <hr className="border-[#F2F3F5]" />
                    <div className="grid grid-cols-2 gap-1.5 text-xs">
                      <button
                        onClick={() => {
                          setToolMode(toolMode === 'LASER' ? 'SELECT' : 'LASER');
                          setShowFacilitationPopover(false);
                        }}
                        className={`px-2.5 py-2 rounded-lg border font-medium flex items-center gap-1.5 ${
                          toolMode === 'LASER' ? 'bg-rose-50 border-rose-300 text-rose-600' : 'border-[#DFE3E8] hover:bg-[#FAFBFC]'
                        }`}
                      >
                        <Flame className="w-3.5 h-3.5 text-rose-500" /> Laser Pointer
                      </button>
                      <button
                        onClick={() => setVotingActive((v) => !v)}
                        className={`px-2.5 py-2 rounded-lg border font-medium flex items-center gap-1.5 ${
                          votingActive ? 'bg-[#FFF7ED] border-[#FA7811] text-[#AB4200]' : 'border-[#DFE3E8] hover:bg-[#FAFBFC]'
                        }`}
                      >
                        <Vote className="w-3.5 h-3.5 text-[#FA7811]" /> {votingActive ? 'End Voting' : 'Dot Voting'}
                      </button>
                      <button
                        onClick={() => {
                          const next: CollabTimerState = collabTimer.running
                            ? { ...collabTimer, running: false, updatedAt: Date.now() }
                            : {
                                running: true,
                                durationSec: 300,
                                remainingSec: collabTimer.remainingSec > 0 ? collabTimer.remainingSec : 300,
                                updatedAt: Date.now(),
                              };
                          setCollabTimer(next);
                          collabSessionRef.current?.sendTimer(next);
                        }}
                        className={`px-2.5 py-2 rounded-lg border font-medium flex items-center gap-1.5 ${
                          collabTimer.running ? 'bg-blue-50 border-[#2888FA] text-[#2888FA]' : 'border-[#DFE3E8] hover:bg-[#FAFBFC]'
                        }`}
                      >
                        <Timer className="w-3.5 h-3.5 text-[#2888FA]" /> {collabTimer.running ? 'Pause 5m' : 'Start 5m Timer'}
                      </button>
                      <button
                        onClick={() => {
                          setShowBoardNotes((v) => !v);
                          setShowFacilitationPopover(false);
                        }}
                        className="px-2.5 py-2 rounded-lg border border-[#DFE3E8] hover:bg-[#FAFBFC] font-medium flex items-center gap-1.5"
                      >
                        <FileText className="w-3.5 h-3.5 text-[#635DFF]" /> Board Notes
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Active Peers & Cursor Toggle */}
              <button
                onClick={() => setShowRemoteCursors((v) => !v)}
                className={`hidden md:inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                  showRemoteCursors ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-300 opacity-70'
                }`}
                title="Toggle Collaborator Cursors"
              >
                <Users className="w-3.5 h-3.5" />
                <span>{peerCount}</span>
                <Eye className="w-3 h-3" />
              </button>

              {/* Google Avatar */}
              {currentUser.picture ? (
                <img
                  src={currentUser.picture}
                  alt={currentUser.name}
                  className="w-7 h-7 rounded-full object-cover border border-[#DFE3E8] ml-0.5"
                  title={`${currentUser.name} (${currentUser.email})`}
                />
              ) : (
                <span
                  style={{ backgroundColor: currentUser.avatarColor }}
                  className="w-7 h-7 rounded-full text-white text-[11px] font-bold flex items-center justify-center ml-0.5"
                  title={`${currentUser.name} (${currentUser.email})`}
                >
                  {userInitials}
                </span>
              )}

              <button
                onClick={() => {
                  const ordered = [...boardNodes].sort(
                    (a, b) => (a.slideOrder ?? 9999) - (b.slideOrder ?? 9999) || a.y - b.y || a.x - b.x
                  );
                  if (!ordered.length) return;
                  setPresentationSlideIds(ordered.map((n) => n.id));
                  setPresentationIndex(0);
                  setPresentationActive(true);
                  focusOnNode(ordered[0], 1.15);
                }}
                className="p-1.5 rounded-lg hover:bg-slate-500/15"
                title="Present"
              >
                <Presentation className="w-4 h-4" />
              </button>

              <button
                onClick={() => setShowShareDialog(true)}
                className="px-3 py-1.5 rounded-lg bg-[#282C33] text-white font-semibold hover:bg-[#1a1d22] flex items-center gap-1.5"
              >
                <span>Share</span>
              </button>

              <button
                onClick={() => {
                  if (!activeBoard) return;
                  const shareUrl = `${window.location.origin}/#/document/${activeBoard.id}?share=1`;
                  void navigator.clipboard?.writeText(shareUrl);
                  showToast('Shareable board link copied');
                }}
                className="p-1.5 rounded-lg border border-[#CED4DB] hover:bg-slate-500/15"
                title="Copy Share Link"
              >
                <Link2 className="w-4 h-4" />
              </button>

              <button
                onClick={() => {
                  clearSession();
                  setCurrentUser(null);
                  navigate({ view: 'login' });
                }}
                className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-500"
                title="Log out"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Breadcrumbs only when drilled into a nested Sub-Board */}
          {breadcrumbs.length > 1 && (
            <div className="px-3 py-1 border-t border-slate-500/15 flex items-center gap-1.5 text-xs">
              <span className="opacity-60">Path:</span>
              {breadcrumbs.map((b, i) => (
                <React.Fragment key={b.id}>
                  {i > 0 && <span className="opacity-50">/</span>}
                  <button
                    onClick={() => void openDocument(b.id)}
                    className={i === breadcrumbs.length - 1 ? 'font-bold' : 'text-[#AB4200] hover:underline'}
                  >
                    {b.title}
                  </button>
                </React.Fragment>
              ))}
            </div>
          )}
        </header>
      )}

      {/* Main Editor Body */}
      <div className="flex-1 min-h-0 flex relative">
        {/* Left Vertical Tool Rail + Collapsible Shape Library */}
        {viewMode === 'CANVAS' && !presentationActive && (
          <div className="flex h-full shrink-0 z-40">
            {/* Exact Lucidchart + Miro Slim Vertical Tool Dock */}
            <div className={`w-12 border-r py-2 flex flex-col items-center gap-1 relative ${darkTheme ? 'bg-[#18191D] border-[#3F424B]' : 'bg-white border-[#DFE3E8]'}`}>
              <button
                onClick={() => setShowSearch(true)}
                className="w-9 h-9 rounded-lg bg-[#282C33] text-white flex items-center justify-center shadow-xs"
                title="Search Shapes & Cards (Ctrl+F)"
              >
                <Search className="w-4 h-4" />
              </button>
              <button
                onClick={() => {
                  if (aiActive) setShowAiChat((v) => !v);
                  else setShowAiSettings(true);
                }}
                className="w-9 h-9 rounded-lg bg-[#2888FA]/12 text-[#2888FA] flex items-center justify-center hover:bg-[#2888FA]/22"
                title="Atlas AI"
              >
                <Sparkles className="w-4 h-4" />
              </button>

              <hr className="w-7 border-slate-500/20 my-0.5" />

              {/* Cursor / Pan / Box Select */}
              <button
                onClick={() => setToolMode('SELECT')}
                title="Select / Pan (V)"
                className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                  toolMode === 'SELECT' ? 'bg-[#FFF7ED] text-[#CC4E00]' : 'hover:bg-slate-500/15'
                }`}
              >
                <MousePointer2 className="w-4 h-4" />
              </button>

              {/* Miro Sticky Note (24 colors + Bulk Mode) */}
              <button
                onClick={() => setShowStickyPopover((v) => !v)}
                title="Sticky Notes & Bulk Mode (N)"
                className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                  showStickyPopover ? 'bg-[#FEF3C7] text-[#B45309]' : 'hover:bg-slate-500/15'
                }`}
              >
                <StickyNote className="w-4 h-4" />
              </button>

              {/* Shapes Drawer Toggle */}
              <button
                onClick={() => setShowShapeDrawer((v) => !v)}
                title="Shapes Library (S)"
                className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                  showShapeDrawer ? 'bg-[#FFF7ED] text-[#CC4E00]' : 'hover:bg-slate-500/15'
                }`}
              >
                <LayoutGrid className="w-4 h-4" />
              </button>

              {/* Text Tool (T) */}
              <button
                onClick={() =>
                  void addNode({
                    type: 'TEXT',
                    title: 'Heading or note text',
                    colorHex: '#282C33',
                    fontSize: 20,
                    fontWeight: 'bold',
                    width: 240,
                    height: 60,
                  })
                }
                title="Add Text Box (T)"
                className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-slate-500/15"
              >
                <Type className="w-4 h-4" />
              </button>

              {/* Connector Style / Quick Connect Popover */}
              <div className="relative">
                <button
                  onClick={() => setShowConnectorPopover((v) => !v)}
                  title="Connector Line Style (drag any card port)"
                  className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                    showConnectorPopover ? 'bg-[#FFF7ED] text-[#CC4E00]' : 'hover:bg-slate-500/15'
                  }`}
                >
                  <ArrowLeft className="w-4 h-4 rotate-[135deg]" />
                </button>
                {showConnectorPopover && (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute left-12 top-0 z-50 w-44 rounded-xl bg-white text-[#282C33] border border-[#DFE3E8] shadow-2xl p-2 text-xs space-y-1"
                  >
                    <div className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
                      Connector Line
                    </div>
                    {(['BEZIER', 'ORTHOGONAL', 'STRAIGHT', 'SKETCH'] as ConnectorStyle[]).map((st) => (
                      <button
                        key={st}
                        onClick={() => {
                          setDefaultConnectorStyle(st);
                          setShowConnectorPopover(false);
                          showToast(`Connector: ${st[0] + st.slice(1).toLowerCase()} (drag any card port)`);
                        }}
                        className={`w-full px-2.5 py-1.5 rounded-lg text-left flex items-center justify-between ${
                          defaultConnectorStyle === st ? 'bg-[#FFF7ED] text-[#AB4200] font-bold' : 'hover:bg-[#FAFBFC]'
                        }`}
                      >
                        <span>{st[0] + st.slice(1).toLowerCase()}</span>
                        {defaultConnectorStyle === st && <Check className="w-3.5 h-3.5" />}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Frame / Section */}
              <button
                onClick={() =>
                  void addNode({
                    type: 'FRAME',
                    title: 'Section Frame',
                    content: 'Double-click to drill into sub-board',
                    shapeKind: 'FRAME',
                    colorHex: '#2888FA',
                    width: 340,
                    height: 220,
                  })
                }
                title="Add Frame / Sub-Board Container (F)"
                className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-slate-500/15"
              >
                <FolderPlus className="w-4 h-4" />
              </button>

              {/* Image / Media Upload */}
              <button
                onClick={() => imageInputRef.current?.click()}
                title="Insert Image / Media"
                className="w-9 h-9 rounded-lg flex items-center justify-center hover:bg-slate-500/15"
              >
                <ImagePlus className="w-4 h-4" />
              </button>

              {/* Pen / Highlighter / Eraser / Select / Pan / Comment */}
              {[
                { mode: 'PEN' as CanvasToolMode, icon: PenTool, label: 'Freehand Pen (P)' },
                { mode: 'HIGHLIGHTER' as CanvasToolMode, icon: Highlighter, label: 'Highlighter' },
                { mode: 'ERASER' as CanvasToolMode, icon: Eraser, label: 'Stroke Eraser' },
                { mode: 'BOX_SELECT' as CanvasToolMode, icon: BoxSelect, label: 'Marquee Box Select' },
                { mode: 'PAN' as CanvasToolMode, icon: Hand, label: 'Pan Hand (Space+Drag)' },
                { mode: 'COMMENT' as CanvasToolMode, icon: MessageSquare, label: 'Pin Comment (C)' },
              ].map((t) => (
                <button
                  key={t.mode}
                  onClick={() => {
                    setToolMode(t.mode);
                    setShowPenPopover(t.mode === 'PEN' || t.mode === 'HIGHLIGHTER');
                  }}
                  title={t.label}
                  className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                    toolMode === t.mode ? 'bg-[#FFF7ED] text-[#CC4E00]' : 'hover:bg-slate-500/15'
                  }`}
                >
                  <t.icon className="w-4 h-4" />
                </button>
              ))}

              {showPenPopover && (toolMode === 'PEN' || toolMode === 'HIGHLIGHTER') && (
                <div
                  onPointerDown={(e) => e.stopPropagation()}
                  className="absolute left-14 bottom-24 z-50 w-44 rounded-xl bg-white text-[#282C33] border border-[#DFE3E8] shadow-2xl p-2.5 text-xs space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-bold">Ink Color</span>
                    <button onClick={() => setShowPenPopover(false)}>
                      <X className="w-3.5 h-3.5 text-[#6B7280]" />
                    </button>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CARD_PALETTE.map((c) => (
                      <button
                        key={c.hex}
                        onClick={() => setPenColor(c.hex)}
                        style={{ backgroundColor: c.hex }}
                        className={`w-7 h-7 rounded-lg border ${penColor === c.hex ? 'ring-2 ring-[#2888FA] border-white' : 'border-black/15'}`}
                        title={c.name}
                      />
                    ))}
                  </div>
                </div>
              )}

              <button
                onClick={() => setShowShapeDrawer((v) => !v)}
                className={`mt-auto w-9 h-9 rounded-lg flex items-center justify-center ${
                  showShapeDrawer ? 'bg-[#FFF7ED] text-[#CC4E00]' : 'hover:bg-slate-500/15'
                }`}
                title="Toggle Shapes & Media Drawer"
              >
                <PanelLeft className="w-4 h-4" />
              </button>

              {showStickyPopover && (
                <MiroStickyPopover
                  onPickStickyColor={(hex) => {
                    void addNode({
                      type: 'NOTE',
                      title: 'Sticky Note',
                      content: 'Double-click to edit sticky note',
                      colorHex: hex,
                      stickyFillHex: hex,
                      width: 210,
                      height: 210,
                    });
                  }}
                  onBulkCreateStickies={(lines, hex) => {
                    const center = viewportCenterWorld();
                    const cols = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(lines.length))));
                    const baseTop =
                      boardNodes.length > 0
                        ? Math.max(...boardNodes.map((n) => n.y + n.height)) + 40
                        : center.y - 120;
                    const baseLeft =
                      boardNodes.length > 0
                        ? Math.min(...boardNodes.map((n) => n.x))
                        : center.x - (cols * 230) / 2;
                    lines.forEach((line, idx) => {
                      const col = idx % cols;
                      const row = Math.floor(idx / cols);
                      void addNode({
                        type: 'NOTE',
                        title: line,
                        content: line,
                        colorHex: hex,
                        stickyFillHex: hex,
                        x: baseLeft + col * 230,
                        y: baseTop + row * 230,
                        width: 210,
                        height: 210,
                      });
                    });
                    showToast(`Created ${lines.length} sticky notes`);
                  }}
                  onClose={() => setShowStickyPopover(false)}
                />
              )}
            </div>

            {/* Lucidchart Shapes & Content Library Panel */}
            {showShapeDrawer && (
              <div className={`w-64 border-r p-3 overflow-y-auto flex flex-col gap-4 ${darkTheme ? 'bg-[#23252A] border-[#3F424B]' : 'bg-white border-[#DFE3E8]'}`}>
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider opacity-60 mb-2">Flowchart Shapes</div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {SHAPE_LIBRARY.map((s) => (
                      <button
                        key={s.kind}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(
                            'application/atlasboard-shape',
                            JSON.stringify({ type: 'SHAPE', shapeKind: s.kind, title: s.label })
                          );
                        }}
                        onClick={() =>
                          void addNode({
                            type: 'SHAPE',
                            title: s.label,
                            shapeKind: s.kind,
                            colorHex: '#2888FA',
                            width: s.kind === 'DIAMOND' ? 160 : 175,
                            height: s.kind === 'DIAMOND' ? 115 : 85,
                          })
                        }
                        className={`px-1 py-2 rounded-lg border text-center hover:border-[#FA7811] flex flex-col items-center gap-1 cursor-grab active:cursor-grabbing ${
                          darkTheme ? 'border-[#3F424B] bg-[#2B2D31]' : 'border-[#DFE3E8] bg-[#FAFBFC]'
                        }`}
                        title={`Drag or click to add ${s.label}`}
                      >
                        <span className="text-base leading-none">{s.glyph}</span>
                        <span className="text-[9.5px] leading-tight whitespace-nowrap">{s.label}</span>
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider opacity-60 mb-2">Rich Cards & Media</div>
                  <div className="flex flex-col gap-1.5 text-xs">
                    <button
                      onClick={() => void addNode({ type: 'NOTE', title: 'Sticky Note', content: 'Double-click to edit Markdown or checklists.', colorHex: '#FA7811', width: 250, height: 165 })}
                      className="px-2.5 py-2 rounded-lg border border-slate-400/30 hover:border-[#FA7811] flex items-center gap-2 text-left"
                    >
                      <StickyNote className="w-4 h-4 text-[#FA7811]" /> Sticky Note
                    </button>
                    <button
                      onClick={() =>
                        void addNode({
                          type: 'CODE',
                          title: 'Code Block',
                          content: 'function process(input: string) {\n  return input.trim();\n}',
                          colorHex: '#635DFF',
                          width: 310,
                          height: 185,
                        })
                      }
                      className="px-2.5 py-2 rounded-lg border border-slate-400/30 hover:border-[#FA7811] flex items-center gap-2 text-left"
                    >
                      <Code2 className="w-4 h-4 text-[#635DFF]" /> Code Block
                    </button>
                    <button onClick={() => imageInputRef.current?.click()} className="px-2.5 py-2 rounded-lg border border-slate-400/30 hover:border-[#FA7811] flex items-center gap-2 text-left">
                      <ImagePlus className="w-4 h-4 text-[#2888FA]" /> Image / Screenshot
                    </button>
                    <button onClick={() => void handlePasteClipboardImage()} className="px-2.5 py-2 rounded-lg border border-slate-400/30 hover:border-[#FA7811] flex items-center gap-2 text-left">
                      <ClipboardPaste className="w-4 h-4 text-slate-500" /> Paste Image
                    </button>
                    <button onClick={() => pdfInputRef.current?.click()} className="px-2.5 py-2 rounded-lg border border-slate-400/30 hover:border-[#FA7811] flex items-center gap-2 text-left">
                      <FileText className="w-4 h-4 text-rose-500" /> Embed PDF
                    </button>
                    <button
                      onClick={() => void toggleVoiceRecording()}
                      className={`px-2.5 py-2 rounded-lg border flex items-center gap-2 text-left ${
                        isRecordingVoice ? 'border-rose-500 bg-rose-500/15 text-rose-500 font-bold' : 'border-slate-400/30 hover:border-[#FA7811]'
                      }`}
                    >
                      <Mic className="w-4 h-4 text-rose-500" /> {isRecordingVoice ? 'Stop Recording' : 'Voice Memo'}
                    </button>
                    <button
                      onClick={() =>
                        void addNode({
                          type: 'FRAME',
                          title: 'Sub-Board Container',
                          content: 'Double-click to open nested canvas',
                          shapeKind: 'FRAME',
                          colorHex: '#2888FA',
                          width: 280,
                          height: 175,
                        })
                      }
                      className="px-2.5 py-2 rounded-lg border border-slate-400/30 hover:border-[#FA7811] flex items-center gap-2 text-left"
                    >
                      <FolderPlus className="w-4 h-4 text-[#2888FA]" /> Sub-Board Frame
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Center Canvas / Kanban / Table */}
        <div className="flex-1 min-w-0 h-full relative">
          {viewMode === 'CANVAS' && (
            <InfiniteCanvas
              nodes={boardNodes}
              connectors={boardConnectors}
              strokes={boardStrokes}
              nodeLinks={nodeLinks}
              pan={pan}
              zoom={zoom}
              darkTheme={darkTheme}
              toolMode={toolMode}
              penColor={penColor}
              penWidth={4}
              snapToGrid={true}
              gridStyle={gridStyle}
              comments={boardComments}
              remoteCursors={remoteCursors}
              showRemoteCursors={showRemoteCursors}
              reactions={reactions}
              votingActive={votingActive}
              onVoteNode={async (id) => {
                const target = boardNodes.find((n) => n.id === id);
                if (!target) return;
                const u = { ...target, votes: (target.votes ?? 0) + 1, updatedAt: Date.now() };
                const nextNodes = allNodes.map((n) => (n.id === id ? u : n));
                setAllNodes(nextNodes);
                await dbStore.saveNode(u);
                broadcastCurrentBoard(nextNodes.filter((n) => n.boardId === activeBoardId));
              }}
              onAddCommentAt={async (worldPos, text) => {
                const cm: CanvasComment = {
                  id: uid(),
                  boardId: activeBoardId,
                  x: worldPos.x,
                  y: worldPos.y,
                  authorName: currentUser.name,
                  authorPicture: currentUser.picture,
                  text,
                  resolved: false,
                  replies: [],
                  createdAt: Date.now(),
                };
                const next = [...boardComments, cm];
                setBoardComments(next);
                await dbStore.setPref(`comments_${activeBoardId}`, next);
                collabSessionRef.current?.sendComment(cm);
                setToolMode('SELECT');
              }}
              onReplyComment={async (commentId, text) => {
                const next = boardComments.map((c) =>
                  c.id === commentId
                    ? {
                        ...c,
                        replies: [
                          ...c.replies,
                          { id: uid(), authorName: currentUser.name, text, createdAt: Date.now() },
                        ],
                      }
                    : c,
                );
                setBoardComments(next);
                await dbStore.setPref(`comments_${activeBoardId}`, next);
                const updated = next.find((c) => c.id === commentId);
                if (updated) collabSessionRef.current?.sendComment(updated);
              }}
              onToggleResolveComment={async (commentId) => {
                const next = boardComments.map((c) =>
                  c.id === commentId ? { ...c, resolved: !c.resolved } : c,
                );
                setBoardComments(next);
                await dbStore.setPref(`comments_${activeBoardId}`, next);
                const updated = next.find((c) => c.id === commentId);
                if (updated) collabSessionRef.current?.sendComment(updated);
              }}
              onDeleteComment={async (commentId) => {
                const next = boardComments.filter((c) => c.id !== commentId);
                setBoardComments(next);
                await dbStore.setPref(`comments_${activeBoardId}`, next);
              }}
              onCursorMove={(worldPos, laserTrail) => {
                collabSessionRef.current?.sendCursor(worldPos.x, worldPos.y, laserTrail);
              }}
              onDeleteStroke={async (strokeId) => {
                pushUndo();
                const nextStrokes = allStrokes.filter((s) => s.id !== strokeId);
                setAllStrokes(nextStrokes);
                await dbStore.deleteStroke(strokeId);
              }}
              selectedNodeIds={selectedNodeIds}
              selectedConnectorId={selectedConnectorId}
              spotlightNodeId={spotlightNodeId}
              isSpacePressed={isSpacePressed}
              aiActive={aiActive}
              presentationActive={presentationActive}
              presentationIndex={presentationIndex}
              presentationTotal={presentationSlideIds.length}
              onChangePanZoom={(p, z) => { setPan(p); setZoom(z); }}
              onCommitViewport={() => void commitViewport()}
              onSelectNodes={setSelectedNodeIds}
              onSelectConnector={setSelectedConnectorId}
              onMoveNodes={(updater) => setAllNodes((prev) => [...prev.filter((n) => n.boardId !== activeBoardId), ...updater(boardNodes)])}
              onPushUndo={pushUndo}
              onCommitNodes={async (updatedBoardNodes) => {
                setAllNodes((prev) => [...prev.filter((n) => n.boardId !== activeBoardId), ...updatedBoardNodes]);
                await Promise.all(updatedBoardNodes.map((n) => dbStore.saveNode(n)));
                broadcastCurrentBoard(updatedBoardNodes);
              }}
              onAddConnector={async (fromNodeId, fromPort, toNodeId, toPort) => {
                if (fromNodeId === toNodeId) return;
                pushUndo();
                const from = boardNodes.find((n) => n.id === fromNodeId);
                const conn: BoardConnector = {
                  id: uid(),
                  boardId: activeBoardId,
                  fromNodeId,
                  toNodeId,
                  fromPort,
                  toPort,
                  label: '',
                  style: defaultConnectorStyle,
                  colorHex: from?.colorHex ?? '#64748B',
                  hasArrowHead: true,
                };
                setAllConnectors((prev) => [...prev, conn]);
                await dbStore.saveConnector(conn);
              }}
              onAddStroke={async (points, isHighlighter) => {
                pushUndo();
                const stroke: FreehandStroke = {
                  id: uid(),
                  boardId: activeBoardId,
                  points,
                  colorHex: penColor,
                  strokeWidth: isHighlighter ? 14 : 4,
                  isHighlighter,
                  createdAt: Date.now(),
                };
                setAllStrokes((prev) => [...prev, stroke]);
                await dbStore.saveStroke(stroke);
              }}
              onOpenEditor={setEditingNodeId}
              onOpenSubBoard={async (frameNode) => {
                if (frameNode.subBoardId && allBoards.some((b) => b.id === frameNode.subBoardId)) {
                  await openDocument(frameNode.subBoardId);
                  return;
                }
                const now = Date.now();
                const sub: Board = {
                  id: uid(),
                  ownerId: currentUser.id,
                  title: frameNode.title || 'Sub-Board',
                  parentBoardId: activeBoardId,
                  parentNodeId: frameNode.id,
                  viewportX: 0,
                  viewportY: 0,
                  viewportZoom: 1,
                  createdAt: now,
                  updatedAt: now,
                };
                const updatedFrame = { ...frameNode, subBoardId: sub.id, updatedAt: now };
                await dbStore.saveBoard(sub);
                await dbStore.saveNode(updatedFrame);
                setAllBoards((prev) => [...prev, sub]);
                setAllNodes((prev) => prev.map((n) => (n.id === updatedFrame.id ? updatedFrame : n)));
                setActiveBoardId(sub.id);
                setPan({ x: 0, y: 0 });
                setZoom(1);
                navigate({ view: 'document', documentId: sub.id });
              }}
              onOpenPdfFullscreen={setFullscreenPdfNodeId}
              onSpotlightToggle={(id) => setSpotlightNodeId((cur) => (cur === id ? null : id))}
              onOpenLinkPicker={setLinkPickerNodeId}
              onDuplicateSelected={async () => {
                const sel = boardNodes.filter((n) => selectedNodeIds.has(n.id));
                if (!sel.length) return;
                pushUndo();
                const now = Date.now();
                const copies = sel.map((n) => ({ ...n, id: uid(), x: n.x + 32, y: n.y + 32, subBoardId: null, createdAt: now, updatedAt: now }));
                setAllNodes((prev) => [...prev, ...copies]);
                setSelectedNodeIds(new Set(copies.map((c) => c.id)));
                await Promise.all(copies.map((c) => dbStore.saveNode(c)));
              }}
              onAlignSelected={async () => {
                const sel = boardNodes.filter((n) => selectedNodeIds.has(n.id)).sort((a, b) => a.x - b.x);
                if (sel.length < 2) return;
                pushUndo();
                const avgY = Math.round(sel.reduce((s, n) => s + n.y, 0) / sel.length / 20) * 20;
                let cx = sel[0].x;
                const aligned = sel.map((n) => {
                  const u = { ...n, x: Math.round(cx / 20) * 20, y: avgY, updatedAt: Date.now() };
                  cx += n.width + 32;
                  return u;
                });
                const map = new Map(aligned.map((n) => [n.id, n]));
                setAllNodes((prev) => prev.map((n) => map.get(n.id) ?? n));
                await Promise.all(aligned.map((n) => dbStore.saveNode(n)));
              }}
              onDeleteSelected={() => void handleDeleteSelected()}
              onTransformSelected={(k) => void handleTransformSelected(k)}
              onAiSummarize={async () => {
                if (!activeBoard || !aiActive) return;
                const sel = boardNodes.filter((n) => selectedNodeIds.has(n.id));
                setAiBusy(true);
                try {
                  const summary = await collectAiCompletion(
                    aiSettings,
                    'Synthesize the selected diagram cards into a concise summary with bullet takeaways.',
                    buildNodesContext(activeBoard, sel.length ? sel : boardNodes)
                  );
                  const anchor = sel[0];
                  await addNode({
                    type: 'NOTE',
                    title: 'AI Summary',
                    content: summary,
                    colorHex: '#10B981',
                    x: anchor ? anchor.x + anchor.width + 140 : undefined,
                    y: anchor ? anchor.y : undefined,
                  });
                } catch (err) {
                  showToast(`AI Error: ${(err as Error).message}`);
                } finally {
                  setAiBusy(false);
                }
              }}
              onAiExpand={async (node) => {
                setAiBusy(true);
                try {
                  const ideas = await requestExpandIdeas(aiSettings, node);
                  if (!ideas.length) return;
                  pushUndo();
                  const startY = node.y - (ideas.length - 1) * 90;
                  for (let i = 0; i < ideas.length; i++) {
                    const child = await addNode({
                      type: 'NOTE',
                      title: ideas[i].title || `Idea ${i + 1}`,
                      content: ideas[i].body || '',
                      colorHex: CARD_PALETTE[(i + 1) % CARD_PALETTE.length].hex,
                      x: node.x + node.width + 140,
                      y: startY + i * 180,
                      width: 250,
                      height: 145,
                    });
                    const conn: BoardConnector = {
                      id: uid(),
                      boardId: activeBoardId,
                      fromNodeId: node.id,
                      toNodeId: child.id,
                      fromPort: 'RIGHT',
                      toPort: 'LEFT',
                      label: '',
                      style: defaultConnectorStyle,
                      colorHex: child.colorHex,
                      hasArrowHead: true,
                    };
                    setAllConnectors((prev) => [...prev, conn]);
                    await dbStore.saveConnector(conn);
                  }
                } catch (err) {
                  showToast(`AI Error: ${(err as Error).message}`);
                } finally {
                  setAiBusy(false);
                }
              }}
              onAiCodeAction={async (node, refactor) => {
                setAiBusy(true);
                try {
                  const task = refactor
                    ? `Refactor this ${node.codeLanguage} snippet for clarity.`
                    : `Explain what this ${node.codeLanguage} snippet does.`;
                  const out = await collectAiCompletion(aiSettings, task, node.content);
                  await addNode({
                    type: refactor ? 'CODE' : 'NOTE',
                    title: refactor ? `${node.title} (Refactored)` : `Explanation: ${node.title}`,
                    content: out,
                    codeLanguage: node.codeLanguage,
                    colorHex: refactor ? '#635DFF' : '#2888FA',
                    x: node.x + node.width + 120,
                    y: node.y,
                    width: 310,
                    height: 190,
                  });
                } catch (err) {
                  showToast(`AI Error: ${(err as Error).message}`);
                } finally {
                  setAiBusy(false);
                }
              }}
              onCopyText={(t) => {
                void navigator.clipboard?.writeText(t);
                showToast('Copied to clipboard');
              }}
              onFitToScreen={fitToScreen}
              onResetZoom={() => {
                const vw = window.innerWidth / 2;
                const vh = window.innerHeight / 2;
                const wx = (vw - pan.x) / zoom;
                const wy = (vh - pan.y) / zoom;
                setZoom(1);
                setPan({ x: vw - wx, y: vh - wy });
                void commitViewport({ x: vw - wx, y: vh - wy }, 1);
              }}
              onStepPresentation={(delta) => {
                const next = Math.min(presentationSlideIds.length - 1, Math.max(0, presentationIndex + delta));
                setPresentationIndex(next);
                const node = boardNodes.find((n) => n.id === presentationSlideIds[next]);
                if (node) focusOnNode(node, 1.15);
              }}
              onExitPresentation={() => setPresentationActive(false)}
              onDropFiles={(files, worldPos) => void handleFilesAdded(files, worldPos)}
              onDropShape={(shape, worldPos) => {
                const sk = (shape.shapeKind as ShapeKind) || 'RECTANGLE';
                const w = sk === 'DIAMOND' ? 160 : 175;
                const h = sk === 'DIAMOND' ? 115 : 85;
                void addNode({
                  type: 'SHAPE',
                  title: shape.title || 'Process',
                  shapeKind: sk,
                  colorHex: '#2888FA',
                  x: worldPos.x - w / 2,
                  y: worldPos.y - h / 2,
                  width: w,
                  height: h,
                });
              }}
              onQuickCreateConnected={async (fromId, fromPort, worldPos) => {
                const w = 175;
                const h = 85;
                const created = await addNode({
                  type: 'SHAPE',
                  title: 'Next Step',
                  shapeKind: 'ROUNDED_RECT',
                  colorHex: '#2888FA',
                  x: worldPos.x - w / 2,
                  y: worldPos.y - h / 2,
                  width: w,
                  height: h,
                });
                const opposite: Record<PortSide, PortSide> = { TOP: 'BOTTOM', BOTTOM: 'TOP', LEFT: 'RIGHT', RIGHT: 'LEFT' };
                const conn: BoardConnector = {
                  id: uid(),
                  boardId: activeBoardId,
                  fromNodeId: fromId,
                  toNodeId: created.id,
                  fromPort,
                  toPort: opposite[fromPort],
                  label: '',
                  style: defaultConnectorStyle,
                  colorHex: '#64748B',
                  hasArrowHead: true,
                };
                setAllConnectors((prev) => [...prev, conn]);
                await dbStore.saveConnector(conn);
              }}
              onBringToFront={async (ids) => {
                if (ids.size === 0) return;
                pushUndo();
                const maxZ = boardNodes.reduce((m, n) => Math.max(m, n.zIndex), 0);
                const updated = boardNodes.map((n) => (ids.has(n.id) ? { ...n, zIndex: maxZ + 1 } : n));
                setAllNodes((p) => [...p.filter((n) => n.boardId !== activeBoardId), ...updated]);
                await Promise.all(updated.filter((n) => ids.has(n.id)).map((n) => dbStore.saveNode(n)));
              }}
              onSendToBack={async (ids) => {
                if (ids.size === 0) return;
                pushUndo();
                const minZ = boardNodes.reduce((m, n) => Math.min(m, n.zIndex), 1);
                const updated = boardNodes.map((n) => (ids.has(n.id) ? { ...n, zIndex: minZ - 1 } : n));
                setAllNodes((p) => [...p.filter((n) => n.boardId !== activeBoardId), ...updated]);
                await Promise.all(updated.filter((n) => ids.has(n.id)).map((n) => dbStore.saveNode(n)));
              }}
              onToggleLock={async (ids) => {
                if (ids.size === 0) return;
                pushUndo();
                const updated = boardNodes.map((n) => (ids.has(n.id) ? { ...n, locked: !n.locked } : n));
                setAllNodes((p) => [...p.filter((n) => n.boardId !== activeBoardId), ...updated]);
                await Promise.all(updated.filter((n) => ids.has(n.id)).map((n) => dbStore.saveNode(n)));
              }}
              onChangeSelectedColor={async (hex) => {
                if (selectedNodeIds.size === 0) return;
                pushUndo();
                const updated = boardNodes.map((n) => {
                  if (!selectedNodeIds.has(n.id)) return n;
                  const isSticky = n.type === 'NOTE' && !!n.stickyFillHex;
                  return {
                    ...n,
                    colorHex: hex,
                    ...(isSticky ? { stickyFillHex: hex } : {}),
                    updatedAt: Date.now(),
                  };
                });
                setAllNodes((p) => [...p.filter((n) => n.boardId !== activeBoardId), ...updated]);
                await Promise.all(updated.filter((n) => selectedNodeIds.has(n.id)).map((n) => dbStore.saveNode(n)));
                broadcastCurrentBoard(updated);
              }}
              onAdjustSelectedFontSize={async (delta) => {
                if (selectedNodeIds.size === 0) return;
                pushUndo();
                const updated = boardNodes.map((n) =>
                  selectedNodeIds.has(n.id)
                    ? { ...n, fontSize: Math.min(48, Math.max(10, (n.fontSize ?? 14) + delta)), updatedAt: Date.now() }
                    : n,
                );
                setAllNodes((p) => [...p.filter((n) => n.boardId !== activeBoardId), ...updated]);
                await Promise.all(updated.filter((n) => selectedNodeIds.has(n.id)).map((n) => dbStore.saveNode(n)));
              }}
              onToggleSelectedBold={async () => {
                if (selectedNodeIds.size === 0) return;
                pushUndo();
                const updated = boardNodes.map((n) =>
                  selectedNodeIds.has(n.id)
                    ? { ...n, fontWeight: (n.fontWeight === 'bold' ? 'normal' : 'bold') as 'normal' | 'bold', updatedAt: Date.now() }
                    : n,
                );
                setAllNodes((p) => [...p.filter((n) => n.boardId !== activeBoardId), ...updated]);
                await Promise.all(updated.filter((n) => selectedNodeIds.has(n.id)).map((n) => dbStore.saveNode(n)));
              }}
            />
          )}

          {viewMode === 'KANBAN' && (
            <KanbanView
              nodes={boardNodes}
              darkTheme={darkTheme}
              onUpdateNode={async (u) => {
                pushUndo();
                setAllNodes((prev) => prev.map((n) => (n.id === u.id ? u : n)));
                await dbStore.saveNode(u);
              }}
              onOpenEditor={setEditingNodeId}
            />
          )}

          {viewMode === 'TABLE' && (
            <TableView
              nodes={boardNodes}
              darkTheme={darkTheme}
              onJumpToNode={(n) => {
                setViewMode('CANVAS');
                setSelectedNodeIds(new Set([n.id]));
                setTimeout(() => focusOnNode(n, 1), 30);
              }}
            />
          )}

          {(toast || aiBusy) && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 rounded-full border border-[#FA7811] bg-[#282C33] text-white px-4 py-1.5 text-xs font-medium shadow-xl">
              {aiBusy ? 'Atlas AI thinking...' : toast}
            </div>
          )}
        </div>

        {/* Collapsible Side Panels */}
        {showBacklinks && !presentationActive && (
          <BacklinksPanel
            links={nodeLinks}
            allBoards={allBoards}
            allNodes={allNodes}
            selectedNodeId={selectedNodeIds.size === 1 ? Array.from(selectedNodeIds)[0] : null}
            darkTheme={darkTheme}
            onNavigate={(bId, nId) => void openDocument(bId, { focusNodeId: nId })}
            onDeleteLink={async (id) => {
              setNodeLinks((p) => p.filter((l) => l.id !== id));
              await dbStore.deleteLink(id);
            }}
            onClose={() => setShowBacklinks(false)}
          />
        )}

        {showAiChat && aiActive && !presentationActive && (
          <AiChatPanel
            messages={aiChatMessages}
            streamingText={aiStreamingBuffer}
            selectedCount={selectedNodeIds.size}
            totalCount={boardNodes.length}
            busy={aiBusy}
            darkTheme={darkTheme}
            onSend={async (q) => {
              if (!activeBoard) return;
              const userMsg: AiChatMessage = { id: uid(), role: 'user', text: q, timestamp: Date.now() };
              setAiChatMessages((prev) => [...prev, userMsg]);
              setAiStreamingBuffer('');
              setAiBusy(true);
              const sel = boardNodes.filter((n) => selectedNodeIds.has(n.id));
              const ctx = buildNodesContext(activeBoard, sel.length ? sel : boardNodes);
              try {
                let acc = '';
                const reply = await streamAiCompletion(
                  aiSettings,
                  'You are Atlas AI inside AtlasBoard. Answer concisely grounded in the active diagram cards.',
                  `Context:\n${ctx}\n\nQuestion: ${q}`,
                  (d) => {
                    acc += d;
                    setAiStreamingBuffer(acc);
                  }
                );
                setAiChatMessages((prev) => [...prev, { id: uid(), role: 'assistant', text: reply || '(No response)', timestamp: Date.now() }]);
              } catch (err) {
                setAiChatMessages((prev) => [...prev, { id: uid(), role: 'assistant', text: `Error: ${(err as Error).message}`, timestamp: Date.now() }]);
              } finally {
                setAiStreamingBuffer('');
                setAiBusy(false);
              }
            }}
            onAddNote={(title, body) => void addNode({ type: 'NOTE', title, content: body, colorHex: '#635DFF' })}
            onClose={() => setShowAiChat(false)}
          />
        )}
      </div>

      {/* Bottom Lucidchart Page Tab Bar */}
      {!presentationActive && (
        <footer className={`relative z-30 h-9 border-t px-3 flex items-center justify-between text-xs shrink-0 ${darkTheme ? 'bg-[#18191D] border-[#3F424B]' : 'bg-white border-[#DFE3E8]'}`}>
          <div className="flex items-center gap-1">
            {documentPages.map((pg, idx) => {
              const active = pg.id === activeBoardId;
              return (
                <button
                  key={pg.id}
                  onClick={() => void openDocument(pg.id)}
                  className={`px-3 py-1 rounded-t border-t-2 font-medium shrink-0 ${
                    active ? 'border-[#FA7811] font-bold bg-[#FA7811]/10' : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  {idx === 0 ? 'Page 1' : pg.title}
                </button>
              );
            })}
            <button
              onClick={async () => {
                if (!rootDocument) return;
                const now = Date.now();
                const pageNum = documentPages.length + 1;
                const np: Board = {
                  id: uid(),
                  ownerId: currentUser.id,
                  title: `Page ${pageNum}`,
                  parentBoardId: rootDocument.id,
                  parentNodeId: null,
                  viewportX: 0,
                  viewportY: 0,
                  viewportZoom: 1,
                  createdAt: now,
                  updatedAt: now,
                };
                await dbStore.saveBoard(np);
                setAllBoards((p) => [...p, np]);
                await openDocument(np.id);
              }}
              className="p-1 rounded hover:bg-slate-500/15"
              title="Add Page"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>

            <div className="w-px h-4 bg-slate-400/30 mx-1" />

            {/* Lucidchart Bottom View Switcher (opens only when clicked) */}
            <div className="relative">
              <button
                onClick={() => setShowBottomViewMenu((v) => !v)}
                className="px-2 py-0.5 rounded hover:bg-slate-500/15 flex items-center gap-1 text-[11px] font-medium"
                title="Switch View (Canvas / Kanban / Table)"
              >
                <Columns3 className="w-3.5 h-3.5" />
                <span>{viewMode === 'CANVAS' ? 'Views' : viewMode[0] + viewMode.slice(1).toLowerCase()}</span>
              </button>
              {showBottomViewMenu && (
                <div className="absolute left-0 bottom-8 w-36 rounded-xl bg-white text-[#282C33] border border-[#DFE3E8] shadow-2xl py-1 z-50 text-xs">
                  {(['CANVAS', 'KANBAN', 'TABLE'] as BoardViewMode[]).map((vm) => (
                    <button
                      key={vm}
                      onClick={() => {
                        setViewMode(vm);
                        setShowBottomViewMenu(false);
                      }}
                      className={`w-full px-3 py-1.5 text-left flex items-center justify-between hover:bg-[#FAFBFC] ${
                        viewMode === vm ? 'font-bold text-[#AB4200]' : ''
                      }`}
                    >
                      <span>{vm[0] + vm.slice(1).toLowerCase()}</span>
                      {viewMode === vm && <Check className="w-3.5 h-3.5" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 text-[11px]">
            <button
              onClick={() => void handleUndo()}
              disabled={!canUndo}
              className="p-1 rounded hover:bg-slate-500/15 disabled:opacity-30"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => void handleRedo()}
              disabled={!canRedo}
              className="p-1 rounded hover:bg-slate-500/15 disabled:opacity-30"
              title="Redo (Ctrl+Y)"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <div className="w-px h-4 bg-slate-400/30 mx-0.5" />
            <span className="opacity-65 hidden sm:inline">
              Join ID: <code className="font-mono font-bold">{rootDocument?.joinCode ?? '-'}</code>
            </span>
            <button
              onClick={() => setShowHelpModal(true)}
              className="p-1 rounded-full hover:bg-slate-500/15 opacity-75 hover:opacity-100"
              title="Keyboard Shortcuts & Online Guide"
            >
              <HelpCircle className="w-3.5 h-3.5" />
            </button>
          </div>
        </footer>
      )}

      {/* Share / Online Link / Google Drive Modal */}
      {showShareDialog && rootDocument && (
        <ShareBoardModal
          board={rootDocument}
          peerCount={peerCount}
          cloudSynced={cloudSynced}
          driveConnected={driveConnected}
          onToggleShared={async (shared) => {
            const u = { ...rootDocument, shared, updatedAt: Date.now() };
            await dbStore.saveBoard(u);
            setAllBoards((p) => p.map((b) => (b.id === u.id ? u : b)));
            if (shared) {
              const ok = await publishBoardToCloud({
                board: u,
                nodes: boardNodes,
                connectors: boardConnectors,
                strokes: boardStrokes,
                comments: boardComments,
                updatedAt: Date.now(),
              });
              setCloudSynced(ok);
              showToast('Board Live sharing enabled');
            }
          }}
          onCopyLink={() => {
            const shareUrl = `${window.location.origin}/#/document/${rootDocument.id}?share=1`;
            void navigator.clipboard?.writeText(shareUrl);
            showToast('Shareable link copied');
          }}
          onCopyJoinCode={() => {
            void navigator.clipboard?.writeText(rootDocument.joinCode || '123-456');
            showToast('Join ID copied');
          }}
          onSaveToDrive={async () => {
            await syncSingleBoardToDrive(rootDocument);
          }}
          onClose={() => setShowShareDialog(false)}
        />
      )}

      {/* Board Notes Slide-Out Sheet (Miro Notes) */}
      {showBoardNotes && activeBoard && (
        <div className="fixed right-4 top-24 z-40 w-80 rounded-2xl bg-white text-[#282C33] border border-[#DFE3E8] shadow-2xl p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="font-bold text-sm flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#635DFF]" /> Board Notes
            </span>
            <button onClick={() => setShowBoardNotes(false)}>
              <X className="w-4 h-4 text-[#6B7280]" />
            </button>
          </div>
          <textarea
            rows={8}
            value={boardNotesDraft}
            onChange={(e) => setBoardNotesDraft(e.target.value)}
            placeholder="Write meeting agenda, facilitation notes, or action items..."
            className="w-full rounded-xl border border-[#CED4DB] p-2.5 text-xs outline-none focus:border-[#635DFF] resize-none"
          />
          <button
            onClick={async () => {
              const u = { ...activeBoard, boardNotes: boardNotesDraft, updatedAt: Date.now() };
              await dbStore.saveBoard(u);
              setAllBoards((p) => p.map((b) => (b.id === u.id ? u : b)));
              showToast('Board notes saved');
            }}
            className="py-1.5 rounded-lg bg-[#282C33] text-white text-xs font-semibold"
          >
            Save Notes
          </button>
        </div>
      )}

      {/* Cloud & Google Drive Settings Modal */}
      {showCloudSetup && (
        <CloudSetupModal
          driveConnected={driveConnected}
          onConnectDrive={handleConnectGoogleDrive}
          onSyncDrive={syncAllFromGoogleDrive}
          onClose={() => {
            setDriveConnected(Boolean(getValidDriveAccessToken()));
            setShowCloudSetup(false);
          }}
        />
      )}

      {/* Keyboard Shortcuts Help Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setShowHelpModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white text-[#282C33] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-3 text-xs">
            <div className="flex justify-between items-center">
              <h3 className="font-bold text-base">AtlasBoard Controls &amp; Shortcuts</h3>
              <button onClick={() => setShowHelpModal(false)}><X className="w-4 h-4" /></button>
            </div>
            <div className="grid grid-cols-2 gap-2 text-[#4B5563]">
              <div><kbd className="px-1.5 py-0.5 bg-[#FAFBFC] border rounded font-mono">Wheel / Pinch</kbd> Zoom 5%–500%</div>
              <div><kbd className="px-1.5 py-0.5 bg-[#FAFBFC] border rounded font-mono">Space + Drag</kbd> Pan Canvas</div>
              <div><kbd className="px-1.5 py-0.5 bg-[#FAFBFC] border rounded font-mono">Ctrl + Z / Y</kbd> Undo / Redo</div>
              <div><kbd className="px-1.5 py-0.5 bg-[#FAFBFC] border rounded font-mono">Ctrl + F</kbd> Global Search</div>
              <div><kbd className="px-1.5 py-0.5 bg-[#FAFBFC] border rounded font-mono">Ctrl + V</kbd> Paste Image</div>
              <div><kbd className="px-1.5 py-0.5 bg-[#FAFBFC] border rounded font-mono">Delete</kbd> Delete Selection</div>
              <div><kbd className="px-1.5 py-0.5 bg-[#FAFBFC] border rounded font-mono">Double Click</kbd> Edit Text / Sub-Board</div>
              <div><kbd className="px-1.5 py-0.5 bg-[#FAFBFC] border rounded font-mono">Edge Port</kbd> Drag to Connect Cards</div>
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {editingNodeId && allNodes.find((n) => n.id === editingNodeId) && (
        <NodeEditorModal
          node={allNodes.find((n) => n.id === editingNodeId)!}
          darkTheme={darkTheme}
          onSave={async (u) => {
            pushUndo();
            setAllNodes((prev) => prev.map((n) => (n.id === u.id ? u : n)));
            await dbStore.saveNode(u);
          }}
          onClose={() => setEditingNodeId(null)}
        />
      )}

      {selectedConnectorId && boardConnectors.find((c) => c.id === selectedConnectorId) && (
        <ConnectorEditorModal
          connector={boardConnectors.find((c) => c.id === selectedConnectorId)!}
          darkTheme={darkTheme}
          onSave={async (u) => {
            pushUndo();
            setAllConnectors((prev) => prev.map((c) => (c.id === u.id ? u : c)));
            await dbStore.saveConnector(u);
          }}
          onDelete={() => void handleDeleteSelected()}
          onClose={() => setSelectedConnectorId(null)}
        />
      )}

      {fullscreenPdfNodeId && allNodes.find((n) => n.id === fullscreenPdfNodeId) && (
        <FullscreenPdfModal
          node={allNodes.find((n) => n.id === fullscreenPdfNodeId)!}
          darkTheme={darkTheme}
          onUpdatePage={async (page) => {
            const cur = allNodes.find((n) => n.id === fullscreenPdfNodeId);
            if (!cur) return;
            const u = { ...cur, pdfPage: page, updatedAt: Date.now() };
            setAllNodes((prev) => prev.map((n) => (n.id === u.id ? u : n)));
            await dbStore.saveNode(u);
          }}
          onClose={() => setFullscreenPdfNodeId(null)}
        />
      )}

      {showSearch && (
        <GlobalSearchModal
          allBoards={allBoards}
          allNodes={allNodes}
          darkTheme={darkTheme}
          onSelectHit={(hit) => void openDocument(hit.board.id, { focusNodeId: hit.node.id })}
          onClose={() => setShowSearch(false)}
        />
      )}

      {linkPickerNodeId && allNodes.find((n) => n.id === linkPickerNodeId) && (
        <LinkPickerModal
          sourceNode={allNodes.find((n) => n.id === linkPickerNodeId)!}
          allBoards={allBoards}
          allNodes={allNodes}
          darkTheme={darkTheme}
          onPickTarget={async (target) => {
            const src = allNodes.find((n) => n.id === linkPickerNodeId)!;
            const link: NodeLink = {
              id: uid(),
              sourceNodeId: src.id,
              sourceBoardId: src.boardId,
              targetNodeId: target.id,
              targetBoardId: target.boardId,
              label: '',
              createdAt: Date.now(),
            };
            setNodeLinks((prev) => [link, ...prev]);
            await dbStore.saveLink(link);
            showToast(`Linked to ${target.title}`);
          }}
          onClose={() => setLinkPickerNodeId(null)}
        />
      )}

      {showSnapshots && (
        <SnapshotsModal
          snapshots={boardSnapshots}
          darkTheme={darkTheme}
          onCreateSnapshot={(label) => void createSnapshot(label)}
          onRestoreSnapshot={async (s) => {
            pushUndo();
            await applyBoardPayload(activeBoardId, s.payload);
            showToast(`Restored snapshot: ${s.label}`);
          }}
          onClose={() => setShowSnapshots(false)}
        />
      )}

      {showTemplates && (
        <TemplatesModal
          darkTheme={darkTheme}
          onApply={(spec) => void createFromTemplate(spec)}
          onClose={() => setShowTemplates(false)}
        />
      )}

      {showExport && activeBoard && (
        <ExportBackupModal
          darkTheme={darkTheme}
          onExportAtlas={async () => {
            const blob = await exportBoardAsAtlasZip(activeBoard);
            triggerDownload(blob, `${activeBoard.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.atlas`, 'application/zip');
            showToast('Exported .atlas backup');
          }}
          onImportAtlas={async (file) => {
            const imported = await importBoardFromAtlasZip(file);
            if (!imported) {
              showToast('Invalid .atlas archive');
              return;
            }
            const u = { ...imported, ownerId: currentUser.id };
            await dbStore.saveBoard(u);
            await reloadWorkspaceData();
            await openDocument(u.id);
          }}
          onExportPng={async () => {
            const blob = await exportBoardAsPng(activeBoard, boardNodes, boardConnectors, boardStrokes, darkTheme);
            triggerDownload(blob, `${activeBoard.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.png`, 'image/png');
            showToast('Exported PNG');
          }}
          onExportPdf={() => {
            const blob = exportBoardAsPdf(activeBoard, boardNodes);
            triggerDownload(blob, `${activeBoard.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`, 'application/pdf');
            showToast('Exported PDF');
          }}
          onExportMarkdown={() => {
            const md = exportBoardAsMarkdown(activeBoard, boardNodes, boardConnectors);
            triggerDownload(md, `${activeBoard.title.replace(/[^a-zA-Z0-9_-]/g, '_')}.md`, 'text/markdown');
            showToast('Exported Markdown');
          }}
          onClose={() => setShowExport(false)}
        />
      )}

      {showAiSettings && (
        <AiSettingsModal
          settings={aiSettings}
          darkTheme={darkTheme}
          onUpdateSettings={async (s) => {
            setAiSettings(s);
            await dbStore.setPref('aiSettings', s);
          }}
          onClose={() => setShowAiSettings(false)}
        />
      )}
    </div>
  );
}
