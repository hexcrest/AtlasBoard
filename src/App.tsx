import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cloud,
  ClipboardPaste,
  Code2,
  Eraser,
  Eye,
  FileText,
  Frame as FrameIcon,
  HelpCircle,
  Highlighter,
  History,
  ImagePlus,
  LayoutGrid,
  Link2,
  LogOut,
  Maximize,
  Menu,
  MessageSquare,
  Mic,
  Minus,
  MousePointer2,
  PanelLeft,
  PenTool,
  Plus,
  Presentation,
  Redo2,
  Search,
  Settings,
  Share2,
  StickyNote,
  Timer,
  Type,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import {
  Board,
  BoardConnector,
  BoardSnapshot,
  CARD_PALETTE,
  CanvasComment,
  CanvasNode,
  CanvasToolMode,
  CollabTimerState,
  ConnectorStyle,
  Folder,
  FreehandStroke,
  GridStyle,
  MIRO_STICKY_PALETTE,
  NodeLink,
  PendingPlacement,
  PortSide,
  RemoteCursor,
  ShapeKind,
  SharePermission,
  SnapshotPayload,
  StrokePoint,
  TransformKind,
  UserAccount,
  generateJoinCode,
  uid,
} from './types';
import {
  buildBoardShareUrl,
  copyTextReliable,
  decodeSharePayload,
  encodeSharePayload,
} from './utils/shareLink';
import {
  buildFallbackLinkPreview,
  extractPasteUrl,
  fetchLinkPreview,
} from './utils/linkPreview';
import {
  evictCachedMediaUrl,
  optimizeImageForCanvas,
  seedCachedMediaBlob,
} from './utils/mediaCache';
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
import { MiroStickyPopover, ShareBoardModal } from './components/CloudSyncModals';
import { BoardSettingsModal } from './components/BoardSettingsModal';
import { ConnectorLineShapeIcon } from './components/ConnectorLineShapeIcon';
import { ToolTooltip } from './components/ToolTooltip';
import { SHORTCUT_GROUPS, isEditableTarget } from './utils/shortcuts';
import {
  LUCID_CONTAINER_ITEMS,
  LucidFrameMenu,
  LucidImageToolsDrawer,
  LucidLineMenu,
  LucidPenDrawer,
  LucidSelectMenu,
  LucidShapesDrawer,
  LucidStickyDrawer,
} from './components/LucidToolDrawers';
import { DriveManagerModal } from './components/DriveManagerModal';
import { dbStore } from './storage/indexedDb';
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
import { LandingPage } from './components/LandingPage';
import { AuthScreen } from './components/AuthScreen';
import { DocumentsHome, HomeFolderView } from './components/DocumentsHome';
import { InfiniteCanvas } from './components/InfiniteCanvas';
import { AtlasIconMark } from './components/AtlasBrand';
import {
  BacklinksPanel,
  ExportBackupModal,
  FullscreenPdfModal,
  GlobalSearchModal,
  LinkPickerModal,
  NodeEditorModal,
  SnapshotsModal,
  TemplatesModal,
} from './components/BoardPanels';

type AppRoute =
  | { view: 'landing' }
  | { view: 'login' }
  | { view: 'home'; folderId: HomeFolderView }
  | { view: 'document'; documentId: string; isShare?: boolean; sharePerm?: SharePermission; shareData?: string };

function parseHashRoute(isLoggedIn: boolean): AppRoute {
  const hash = window.location.hash || '';
  if (hash.startsWith('#/document/')) {
    const afterPrefix = hash.slice('#/document/'.length);
    const qIdx = afterPrefix.indexOf('?');
    const id = (qIdx >= 0 ? afterPrefix.slice(0, qIdx) : afterPrefix).trim();
    const queryStr = qIdx >= 0 ? afterPrefix.slice(qIdx + 1) : '';
    const params = new URLSearchParams(queryStr);
    const isShare = params.get('share') === '1';
    const rawPerm = params.get('perm');
    const sharePerm: SharePermission | undefined =
      rawPerm === 'view' ? 'VIEW' : rawPerm === 'edit' ? 'EDIT' : undefined;
    const shareData = params.get('d') || undefined;
    if (id) {
      return isLoggedIn || isShare
        ? { view: 'document', documentId: id, isShare, sharePerm, shareData }
        : { view: 'login' };
    }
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

const SHAPE_LIBRARY: Array<{ kind: ShapeKind; label: string; glyph: string; shortcut?: string }> = [
  { kind: 'RECTANGLE', label: 'Process', glyph: '▭', shortcut: 'R' },
  { kind: 'ROUNDED_RECT', label: 'Rounded', glyph: '▢', shortcut: 'Shift+R' },
  { kind: 'DIAMOND', label: 'Decision', glyph: '◇', shortcut: 'D' },
  { kind: 'PILL', label: 'Terminator', glyph: '⬭' },
  { kind: 'CIRCLE', label: 'Circle', glyph: '○', shortcut: 'O' },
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
  const [gridStyle, setGridStyle] = useState<GridStyle>('SQUARE');
  const [snapToGrid, setSnapToGrid] = useState(true);
  const [defaultConnectorStyle, setDefaultConnectorStyle] = useState<ConnectorStyle>('ORTHOGONAL');
  const [penColor, setPenColor] = useState('#1F2937');
  const [penWidth, setPenWidth] = useState(4);
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(new Set());
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null);
  const [spotlightNodeId, setSpotlightNodeId] = useState<string | null>(null);
  const [isSpacePressed, setIsSpacePressed] = useState(false);
  const [showShapeDrawer, setShowShapeDrawer] = useState(false);
  const [showSelectMenu, setShowSelectMenu] = useState(false);
  const [openDocTabIds, setOpenDocTabIds] = useState<string[]>([]);
  const [showTabsOverflow, setShowTabsOverflow] = useState(false);

  // Per-tab isolated canvas buffers + LRU cache for zero-lag switching across 15+ tabs
  const [activeNodes, setActiveNodes] = useState<CanvasNode[]>([]);
  const [activeConnectors, setActiveConnectors] = useState<BoardConnector[]>([]);
  const [activeStrokes, setActiveStrokes] = useState<FreehandStroke[]>([]);
  const tabCacheRef = useRef<Map<string, SnapshotPayload>>(new Map());
  const hydratedBoardIdRef = useRef<string>('');
  const allBoardsRef = useRef<Board[]>(allBoards);
  allBoardsRef.current = allBoards;
  const activeContentRef = useRef<{ nodes: CanvasNode[]; connectors: BoardConnector[]; strokes: FreehandStroke[] }>({
    nodes: activeNodes,
    connectors: activeConnectors,
    strokes: activeStrokes,
  });
  activeContentRef.current = { nodes: activeNodes, connectors: activeConnectors, strokes: activeStrokes };
  const pendingPostLoginRouteRef = useRef<AppRoute | null>(null);
  const prePresentationViewRef = useRef<{ pan: { x: number; y: number }; zoom: number } | null>(null);
  const cancelDocTitleRef = useRef(false);
  const [editingPageId, setEditingPageId] = useState<string | null>(null);
  const [pageTitleDraft, setPageTitleDraft] = useState('');
  const cancelPageEditRef = useRef(false);
  const paintFormatStyleRef = useRef<Partial<CanvasNode> | null>(null);

  // Google Drive & Online Real-Time Collaboration state
  const [driveConnected, setDriveConnected] = useState(() => Boolean(getValidDriveAccessToken()));
  const [driveSyncing, setDriveSyncing] = useState(false);
  const [driveAutoSync, setDriveAutoSync] = useState(true);
  const [driveDirtyTick, setDriveDirtyTick] = useState(0);
  const [showDriveManager, setShowDriveManager] = useState(false);
  const [showBoardSettings, setShowBoardSettings] = useState(false);
  const [cloudSynced, setCloudSynced] = useState(false);
  const [boardComments, setBoardComments] = useState<CanvasComment[]>([]);
  const [remoteCursors, setRemoteCursors] = useState<RemoteCursor[]>([]);
  const [showRemoteCursors, setShowRemoteCursors] = useState(true);
  const [peerCount, setPeerCount] = useState(1);
  const [votingActive, setVotingActive] = useState(false);
  const [collabTimer, setCollabTimer] = useState<CollabTimerState>({
    running: false,
    remainingSec: 300,
    durationSec: 300,
    updatedAt: Date.now(),
  });
  const [showStickyPopover, setShowStickyPopover] = useState(false);
  const [showBurgerMenu, setShowBurgerMenu] = useState(false);
  const [showBoardNotes, setShowBoardNotes] = useState(false);
  const [boardNotesDraft, setBoardNotesDraft] = useState('');
  const [showHelpModal, setShowHelpModal] = useState(false);
  const collabSessionRef = useRef<CollabRoomSession | null>(null);
  const clientIdRef = useRef(uid());

  // Modals & selectors
  const [editingNodeId, setEditingNodeId] = useState<string | null>(null);
  const [fullscreenPdfNodeId, setFullscreenPdfNodeId] = useState<string | null>(null);
  const [showSearch, setShowSearch] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showSnapshots, setShowSnapshots] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showBacklinks, setShowBacklinks] = useState(false);
  const [linkPickerNodeId, setLinkPickerNodeId] = useState<string | null>(null);
  const [showShareDialog, setShowShareDialog] = useState(false);
  const [activeSharePerm, setActiveSharePerm] = useState<SharePermission | null>(null);
  const [autoEditNodeId, setAutoEditNodeId] = useState<string | null>(null);
  const [editingDocTitle, setEditingDocTitle] = useState(false);
  const [docTitleDraft, setDocTitleDraft] = useState('');
  const [showConnectorPopover, setShowConnectorPopover] = useState(false);
  const [showPenPopover, setShowPenPopover] = useState(false);
  const [showTextPopover, setShowTextPopover] = useState(false);
  const [showFramePopover, setShowFramePopover] = useState(false);
  const [showMediaPopover, setShowMediaPopover] = useState(false);
  const [pendingPlacement, setPendingPlacement] = useState<PendingPlacement | null>(null);

  const closeAllToolPopovers = useCallback(() => {
    setShowSelectMenu(false);
    setShowStickyPopover(false);
    setShowShapeDrawer(false);
    setShowTextPopover(false);
    setShowConnectorPopover(false);
    setShowFramePopover(false);
    setShowMediaPopover(false);
    setShowPenPopover(false);
    setShowBurgerMenu(false);
    setShowTabsOverflow(false);
  }, []);

  // Presentation mode
  const [presentationActive, setPresentationActive] = useState(false);
  const [presentationSlideIds, setPresentationSlideIds] = useState<string[]>([]);
  const [presentationIndex, setPresentationIndex] = useState(0);

  // Voice recording
  const [isRecordingVoice, setIsRecordingVoice] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const voiceChunksRef = useRef<Blob[]>([]);
  const voiceStartRef = useRef<number>(0);

  const [toast, setToast] = useState<string | null>(null);

  const undoMapRef = useRef<Map<string, SnapshotPayload[]>>(new Map());
  const redoMapRef = useRef<Map<string, SnapshotPayload[]>>(new Map());
  const copiedNodesRef = useRef<CanvasNode[]>([]);
  const [undoTick, setUndoTick] = useState(0);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const replaceImageInputRef = useRef<HTMLInputElement | null>(null);
  const replaceTargetNodeIdRef = useRef<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((cur) => (cur === msg ? null : cur));
    }, 3200);
  }, []);

  const navigate = useCallback((next: AppRoute) => {
    setRoute(next);
    if (next.view !== 'document' || !next.sharePerm) {
      setActiveSharePerm(null);
    } else {
      setActiveSharePerm(next.sharePerm);
    }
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
      const [user, savedTheme, savedGrid, savedSnap, savedAutoSync, cleanWorkspaceResetV1] = await Promise.all([
        getActiveSessionUser(),
        dbStore.getPref<boolean>('darkTheme'),
        dbStore.getPref<GridStyle>('gridStyle'),
        dbStore.getPref<boolean>('snapToGrid'),
        dbStore.getPref<boolean>('driveAutoSync'),
        dbStore.getPref<boolean>('cleanWorkspaceResetV1'),
      ]);
      if (savedTheme !== undefined) setDarkTheme(savedTheme);
      if (savedGrid !== undefined) setGridStyle(savedGrid);
      if (savedSnap !== undefined) setSnapToGrid(savedSnap);
      if (savedAutoSync !== undefined) setDriveAutoSync(savedAutoSync);

      if (!cleanWorkspaceResetV1) {
        await dbStore.clearUserWorkspaceData();
        await dbStore.setPref('cleanWorkspaceResetV1', true);
      }

      const { bList } = await reloadWorkspaceData();
      let resolvedUser = user;
      const rawDocMatch = window.location.hash.startsWith('#/document/')
        ? window.location.hash.slice('#/document/'.length).split('?')[0]
        : '';
      const initialRoute = parseHashRoute(Boolean(user));
      if (!user && rawDocMatch && initialRoute.view === 'login') {
        pendingPostLoginRouteRef.current = { view: 'document', documentId: rawDocMatch };
      }
      if (initialRoute.view === 'document') {
        setActiveSharePerm(initialRoute.sharePerm ?? null);
        if (!resolvedUser && initialRoute.isShare) {
          resolvedUser = await loginOrRegisterWithProvider({
            provider: 'google',
            email: initialRoute.sharePerm === 'VIEW' ? 'viewer@atlasboard.local' : 'editor@atlasboard.local',
            name: initialRoute.sharePerm === 'VIEW' ? 'Guest Viewer' : 'Guest Editor',
            rememberMe: false,
          });
        }
        let doc = bList.find((b) => b.id === initialRoute.documentId);
        if (!doc || (initialRoute.isShare && initialRoute.shareData && (!user || initialRoute.sharePerm === 'VIEW'))) {
          const remote =
            (await fetchSharedBoardFromCloud(initialRoute.documentId)) ||
            (initialRoute.shareData ? await decodeSharePayload(initialRoute.shareData) : null);
          if (remote && (!doc || remote.updatedAt >= doc.updatedAt)) {
            doc = {
              ...remote.board,
              ownerId: resolvedUser?.id ?? remote.board.ownerId,
              shared: true,
              sharePermission: initialRoute.sharePerm ?? remote.board.sharePermission ?? 'EDIT',
            };
            await dbStore.saveBoard(doc);
            await dbStore.replaceBoardContent(doc.id, remote.nodes, remote.connectors, remote.strokes);
            if (remote.comments?.length) {
              await dbStore.setPref(`comments_${doc.id}`, remote.comments);
            }
            await reloadWorkspaceData();
          }
        } else if (initialRoute.sharePerm) {
          setActiveSharePerm(initialRoute.sharePerm);
        }
        setCurrentUser(resolvedUser);
        setRoute(initialRoute);
        if (doc) {
          setActiveBoardId(doc.id);
          setPan({ x: doc.viewportX, y: doc.viewportY });
          setZoom(doc.viewportZoom || 1);
        } else if (resolvedUser) {
          navigate({ view: 'home', folderId: 'recent' });
        }
      } else {
        setCurrentUser(resolvedUser);
        setRoute(initialRoute);
      }
      setReady(true);
    })();
  }, [reloadWorkspaceData, navigate]);

  // Listen to Drive token updates/expirations (401 -> clearDriveToken)
  useEffect(() => {
    const syncDriveAuth = () => {
      setDriveConnected(Boolean(getValidDriveAccessToken()));
    };
    window.addEventListener('atlasboard-drive-auth', syncDriveAuth);
    return () => window.removeEventListener('atlasboard-drive-auth', syncDriveAuth);
  }, []);

  // Listen to browser hash back/forward
  useEffect(() => {
    const onHash = async () => {
      const next = parseHashRoute(Boolean(currentUser));
      if (!currentUser && window.location.hash.startsWith('#/document/') && next.view === 'login') {
        const id = window.location.hash.slice('#/document/'.length).split('?')[0];
        if (id) pendingPostLoginRouteRef.current = { view: 'document', documentId: id };
      }
      if (next.view === 'document') {
        setActiveSharePerm(next.sharePerm ?? null);
        let activeUser = currentUser;
        if (!activeUser && next.isShare) {
          activeUser = await loginOrRegisterWithProvider({
            provider: 'google',
            email: next.sharePerm === 'VIEW' ? 'viewer@atlasboard.local' : 'editor@atlasboard.local',
            name: next.sharePerm === 'VIEW' ? 'Guest Viewer' : 'Guest Editor',
            rememberMe: false,
          });
          setCurrentUser(activeUser);
        }
        let doc = allBoardsRef.current.find((b) => b.id === next.documentId);
        if (!doc || (next.isShare && next.shareData && (!currentUser || next.sharePerm === 'VIEW'))) {
          const remote =
            (await fetchSharedBoardFromCloud(next.documentId)) ||
            (next.shareData ? await decodeSharePayload(next.shareData) : null);
          if (remote && (!doc || remote.updatedAt >= doc.updatedAt)) {
            doc = {
              ...remote.board,
              ownerId: activeUser?.id ?? remote.board.ownerId,
              shared: true,
              sharePermission: next.sharePerm ?? remote.board.sharePermission ?? 'EDIT',
            };
            await dbStore.saveBoard(doc);
            await dbStore.replaceBoardContent(doc.id, remote.nodes, remote.connectors, remote.strokes);
            if (remote.comments?.length) {
              await dbStore.setPref(`comments_${doc.id}`, remote.comments);
            }
            await reloadWorkspaceData();
          }
        }
        setRoute(next);
        if (doc) {
          setActiveBoardId(doc.id);
          setPan({ x: doc.viewportX, y: doc.viewportY });
          setZoom(doc.viewportZoom || 1);
        }
      } else {
        setActiveSharePerm(null);
        setRoute(next);
      }
    };
    const handler = () => { void onHash(); };
    window.addEventListener('hashchange', handler);
    return () => window.removeEventListener('hashchange', handler);
  }, [currentUser, reloadWorkspaceData]);

  // Keep URL hash aligned when an authenticated user opens #/login or #/signup
  useEffect(() => {
    if (!currentUser || route.view !== 'home') return;
    const h = window.location.hash || '';
    if (h.startsWith('#/login') || h.startsWith('#/signup')) {
      window.location.hash = `#/home?folder_id=${route.folderId}`;
    }
  }, [currentUser, route]);

  const activeBoard = useMemo(() => allBoards.find((b) => b.id === activeBoardId) ?? null, [allBoards, activeBoardId]);
  const boardNodes = activeNodes;
  const boardConnectors = activeConnectors;
  const boardStrokes = activeStrokes;
  const boardSnapshots = useMemo(
    () => allSnapshots.filter((s) => s.boardId === activeBoardId).sort((a, b) => b.createdAt - a.createdAt),
    [allSnapshots, activeBoardId]
  );

  // Hydrate isolated active board slice + maintain 25-tab LRU cache for zero-lag switching across 15+ tabs
  useEffect(() => {
    if (!activeBoardId) {
      hydratedBoardIdRef.current = '';
      setActiveNodes([]);
      setActiveConnectors([]);
      setActiveStrokes([]);
      return;
    }
    setOpenDocTabIds((prev) => {
      if (prev.includes(activeBoardId)) return prev;
      return [...prev, activeBoardId].slice(-30);
    });
    const cached = tabCacheRef.current.get(activeBoardId);
    if (cached) {
      // Refresh LRU insertion order
      tabCacheRef.current.delete(activeBoardId);
      tabCacheRef.current.set(activeBoardId, cached);
      hydratedBoardIdRef.current = activeBoardId;
      setActiveNodes(cached.nodes);
      setActiveConnectors(cached.connectors);
      setActiveStrokes(cached.strokes);
      return;
    }
    hydratedBoardIdRef.current = '';
    let cancelled = false;
    void dbStore.getBoardContent(activeBoardId).then((res) => {
      if (cancelled) return;
      const sorted = [...res.nodes].sort((a, b) => a.zIndex - b.zIndex);
      const payload: SnapshotPayload = { nodes: sorted, connectors: res.connectors, strokes: res.strokes };
      tabCacheRef.current.set(activeBoardId, payload);
      if (tabCacheRef.current.size > 25) {
        const oldestKey = tabCacheRef.current.keys().next().value;
        if (oldestKey) tabCacheRef.current.delete(oldestKey);
      }
      hydratedBoardIdRef.current = activeBoardId;
      setActiveNodes(sorted);
      setActiveConnectors(res.connectors);
      setActiveStrokes(res.strokes);
    });
    return () => {
      cancelled = true;
    };
  }, [activeBoardId]);

  // Keep LRU tab cache in sync whenever active tab buffers change (after hydration completes)
  useEffect(() => {
    if (!activeBoardId || hydratedBoardIdRef.current !== activeBoardId) return;
    tabCacheRef.current.set(activeBoardId, {
      nodes: activeNodes,
      connectors: activeConnectors,
      strokes: activeStrokes,
    });
  }, [activeBoardId, activeNodes, activeConnectors, activeStrokes]);

  // Debounced Google Drive Auto-Sync whenever active board is mutated (without loop on setAllBoards)
  useEffect(() => {
    if (!driveConnected || !driveAutoSync || !activeBoardId || driveDirtyTick === 0) return;
    const timer = window.setTimeout(() => {
      setDriveDirtyTick(0);
      const b = allBoardsRef.current.find((x) => x.id === activeBoardId);
      if (!b) return;
      const tok = getValidDriveAccessToken();
      if (!tok) return;
      const snapshot = activeContentRef.current;
      setDriveSyncing(true);
      void dbStore
        .getPref<CanvasComment[]>(`comments_${b.id}`)
        .then((cmts) =>
          saveBoardToDrive(tok, {
            board: b,
            nodes: snapshot.nodes,
            connectors: snapshot.connectors,
            strokes: snapshot.strokes,
            comments: cmts || [],
          }),
        )
        .then(async ({ fileId, syncedAt }) => {
          const updated: Board = { ...b, driveFileId: fileId, updatedAt: syncedAt };
          await dbStore.saveBoard(updated);
          setAllBoards((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
        })
        .catch(() => {})
        .finally(() => setDriveSyncing(false));
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [driveDirtyTick, driveConnected, driveAutoSync, activeBoardId]);

  // Google Drive connect & sync helpers
  const syncSingleBoardToDrive = useCallback(
    async (targetBoard: Board, silent = false) => {
      const tok = getValidDriveAccessToken();
      if (!tok) {
        if (!silent) showToast('Sign in with Google to sync directly to Google Drive');
        return;
      }
      setDriveSyncing(true);
      try {
        const bNodes =
          targetBoard.id === activeBoardId ? activeNodes : allNodes.filter((n) => n.boardId === targetBoard.id);
        const bConns =
          targetBoard.id === activeBoardId ? activeConnectors : allConnectors.filter((c) => c.boardId === targetBoard.id);
        const bStrokes =
          targetBoard.id === activeBoardId ? activeStrokes : allStrokes.filter((s) => s.boardId === targetBoard.id);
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
    [activeBoardId, activeNodes, activeConnectors, activeStrokes, allNodes, allConnectors, allStrokes, showToast],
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
      showToast('Google Sign-In is already active in workspace mode');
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
      setBoardNotesDraft('');
      return;
    }
    void dbStore.getPref<CanvasComment[]>(`comments_${activeBoardId}`).then((saved) => {
      setBoardComments(saved || []);
    });
    const b = allBoardsRef.current.find((x) => x.id === activeBoardId);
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
        onTimerSync: (tm) => setCollabTimer(tm),
        onBoardPatch: (snap) => {
          tabCacheRef.current.set(activeBoardId, {
            nodes: snap.nodes,
            connectors: snap.connectors,
            strokes: snap.strokes,
          });
          setActiveNodes(snap.nodes);
          setActiveConnectors(snap.connectors);
          setActiveStrokes(snap.strokes);
          setAllNodes((prev) => [...prev.filter((n) => n.boardId !== activeBoardId), ...snap.nodes]);
          setAllConnectors((prev) => [...prev.filter((c) => c.boardId !== activeBoardId), ...snap.connectors]);
          setAllStrokes((prev) => [...prev.filter((s) => s.boardId !== activeBoardId), ...snap.strokes]);
          if (snap.comments) {
            setBoardComments(snap.comments);
            void dbStore.setPref(`comments_${activeBoardId}`, snap.comments);
          }
          void dbStore.replaceBoardContent(activeBoardId, snap.nodes, snap.connectors, snap.strokes);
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
    const childPages = allBoards.filter(
      (b) => b.parentBoardId === rootDocument.id && !b.parentNodeId && !b.trashed,
    );
    return [rootDocument, ...childPages];
  }, [allBoards, rootDocument]);

  const visibleTabBoards = useMemo(() => {
    const byId = new Map(allBoards.map((b) => [b.id, b]));
    return openDocTabIds
      .map((tid) => byId.get(tid))
      .filter((b): b is Board => Boolean(b && !b.trashed));
  }, [openDocTabIds, allBoards]);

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
    (): SnapshotPayload => ({
      nodes: boardNodes,
      connectors: boardConnectors,
      strokes: boardStrokes,
      links: nodeLinks.filter((l) => l.sourceBoardId === activeBoardId || l.targetBoardId === activeBoardId),
    }),
    [boardNodes, boardConnectors, boardStrokes, nodeLinks, activeBoardId]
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
    tabCacheRef.current.set(boardId, payload);
    if (boardId === activeBoardId) {
      hydratedBoardIdRef.current = boardId;
      setActiveNodes(payload.nodes);
      setActiveConnectors(payload.connectors);
      setActiveStrokes(payload.strokes);
      setDriveDirtyTick((t) => t + 1);
    }
    setAllNodes((prev) => [...prev.filter((n) => n.boardId !== boardId), ...payload.nodes]);
    setAllConnectors((prev) => [...prev.filter((c) => c.boardId !== boardId), ...payload.connectors]);
    setAllStrokes((prev) => [...prev.filter((s) => s.boardId !== boardId), ...payload.strokes]);
    if (payload.links) {
      const restored = payload.links;
      setNodeLinks((prev) => {
        const prevBoardLinks = prev.filter((l) => l.sourceBoardId === boardId || l.targetBoardId === boardId);
        const restoredIds = new Set(restored.map((l) => l.id));
        for (const old of prevBoardLinks) {
          if (!restoredIds.has(old.id)) void dbStore.deleteLink(old.id);
        }
        for (const lk of restored) void dbStore.saveLink(lk);
        return [
          ...prev.filter((l) => l.sourceBoardId !== boardId && l.targetBoardId !== boardId),
          ...restored,
        ];
      });
    }
    await dbStore.replaceBoardContent(boardId, payload.nodes, payload.connectors, payload.strokes);
    if (boardId === activeBoardId) {
      broadcastCurrentBoard(payload.nodes, payload.connectors, payload.strokes);
    }
  }, [activeBoardId, broadcastCurrentBoard]);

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
      const vw = window.innerWidth - (showShapeDrawer ? 224 : 0) - (showBacklinks ? 304 : 0);
      const vh = window.innerHeight - 130;
      const nz = Math.min(2, Math.max(0.25, targetZoom));
      const nx = vw / 2 - (node.x + node.width / 2) * nz;
      const ny = vh / 2 - (node.y + node.height / 2) * nz;
      setZoom(nz);
      setPan({ x: nx, y: ny });
      void commitViewport({ x: nx, y: ny }, nz);
    },
    [showShapeDrawer, showBacklinks, commitViewport]
  );

  const openDocument = useCallback(
    async (boardId: string, options?: { focusNodeId?: string; boardOverride?: Board }) => {
      if (activeBoardId) await commitViewport();
      const b = options?.boardOverride ?? allBoardsRef.current.find((x) => x.id === boardId);
      if (!b) return;
      const touched = { ...b, lastOpenedAt: Date.now() };
      setAllBoards((prev) =>
        prev.some((x) => x.id === touched.id) ? prev.map((x) => (x.id === touched.id ? touched : x)) : [...prev, touched],
      );
      await dbStore.saveBoard(touched);

      setActiveBoardId(b.id);
      setSelectedNodeIds(new Set());
      setSelectedConnectorId(null);
      setSpotlightNodeId(null);
      setEditingNodeId(null);
      setShowBoardNotes(false);
      setPresentationActive(false);
      closeAllToolPopovers();
      setPan({ x: b.viewportX, y: b.viewportY });
      setZoom(b.viewportZoom || 1);
      navigate({ view: 'document', documentId: b.id });

      if (options?.focusNodeId) {
        const res = tabCacheRef.current.get(b.id) ?? (await dbStore.getBoardContent(b.id));
        const target = res.nodes.find((n) => n.id === options.focusNodeId) ?? allNodes.find((n) => n.id === options.focusNodeId);
        if (target) {
          setSelectedNodeIds(new Set([target.id]));
          setTimeout(() => focusOnNode(target, 1.0), 40);
        }
      }
    },
    [activeBoardId, allNodes, commitViewport, focusOnNode, navigate, closeAllToolPopovers]
  );

  const createBlankBoard = useCallback(
    async (folderId?: string | null) => {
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
    },
    [currentUser, navigate]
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
      const { bList } = await reloadWorkspaceData();
      if (pendingTemplateId) {
        const tpl = STARTER_TEMPLATES.find((t) => t.id === pendingTemplateId);
        setPendingTemplateId(null);
        if (tpl) {
          await createFromTemplate(tpl, user.id);
          return;
        }
      }
      const pendingRoute = pendingPostLoginRouteRef.current;
      pendingPostLoginRouteRef.current = null;
      if (pendingRoute?.view === 'document') {
        let doc = bList.find((b) => b.id === pendingRoute.documentId);
        if (!doc) {
          const remote = await fetchSharedBoardFromCloud(pendingRoute.documentId);
          if (remote) {
            doc = { ...remote.board, ownerId: user.id, shared: true };
            await dbStore.saveBoard(doc);
            await dbStore.replaceBoardContent(doc.id, remote.nodes, remote.connectors, remote.strokes);
            if (remote.comments?.length) await dbStore.setPref(`comments_${doc.id}`, remote.comments);
            await reloadWorkspaceData();
          }
        }
        if (doc) {
          await openDocument(doc.id, { boardOverride: doc });
          return;
        }
      }
      navigate({ view: 'home', folderId: 'recent' });
    },
    [pendingTemplateId, reloadWorkspaceData, createFromTemplate, openDocument, navigate]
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
      const cleanPartial = Object.fromEntries(
        Object.entries(partial).filter(([, v]) => v !== undefined),
      ) as Partial<CanvasNode>;
      const node: CanvasNode = {
        id: uid(),
        boardId: activeBoardId,
        title: 'New Node',
        content: '',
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
        zIndex: partial.type === 'FRAME' ? 0 : boardNodes.reduce((m, n) => Math.max(m, n.zIndex), 0) + 1,
        createdAt: now,
        updatedAt: now,
        ...cleanPartial,
        type: partial.type,
        x: partial.x ?? targetX,
        y: partial.y ?? targetY,
      };
      setActiveNodes((prev) => [...prev, node].sort((a, b) => a.zIndex - b.zIndex));
      setAllNodes((prev) => [...prev, node]);
      setSelectedNodeIds(new Set([node.id]));
      setDriveDirtyTick((t) => t + 1);
      await dbStore.saveNode(node);
      return node;
    },
    [activeBoardId, boardNodes, pushUndo, viewportCenterWorld]
  );

  const handleFilesAdded = useCallback(
    async (files: FileList | File[], worldPos?: { x: number; y: number }) => {
      if (!activeBoardId) return;
      const list = Array.from(files).filter(
        (f) => f.type.startsWith('image/') || f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf'),
      );
      if (list.length === 0) return;

      const prepared = await Promise.all(
        list.map(async (file) => {
          const mediaId = uid();
          if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
            await dbStore.saveMedia({ id: mediaId, mimeType: file.type, name: file.name, blob: file, createdAt: Date.now() });
            const count = await getPdfPageCountFromBlob(file).catch(() => 1);
            return {
              kind: 'PDF' as const,
              file,
              mediaId,
              width: 270,
              height: 310,
              pdfCount: count,
            };
          }
          const opt = await optimizeImageForCanvas(file);
          seedCachedMediaBlob(mediaId, opt.blob);
          await dbStore.saveMedia({
            id: mediaId,
            mimeType: opt.mimeType,
            name: file.name || 'image.webp',
            blob: opt.blob,
            createdAt: Date.now(),
          });
          return {
            kind: 'IMAGE' as const,
            file,
            mediaId,
            width: opt.width,
            height: opt.height,
            pdfCount: 0,
          };
        }),
      );

      pushUndo();
      const now = Date.now();
      const c = viewportCenterWorld();
      const existing = [...boardNodes];
      let nextZ = existing.reduce((m, n) => Math.max(m, n.zIndex), 0) + 1;
      const createdNodes: CanvasNode[] = [];

      const overlaps = (tx: number, ty: number, tw: number, th: number) =>
        existing.some(
          (n) =>
            n.x < tx + tw + 20 &&
            n.x + n.width + 20 > tx &&
            n.y < ty + th + 20 &&
            n.y + n.height + 20 > ty,
        );

      for (let i = 0; i < prepared.length; i++) {
        const item = prepared[i];
        let targetX = worldPos
          ? worldPos.x + (i % 4) * (item.width + 24)
          : Math.round((c.x - item.width / 2) / 20) * 20;
        let targetY = worldPos
          ? worldPos.y + Math.floor(i / 4) * (item.height + 24)
          : Math.round((c.y - item.height / 2) / 20) * 20;

        if (!worldPos) {
          let step = 0;
          const baseStartX = targetX;
          const baseStartY = targetY;
          while (step < 48 && overlaps(targetX, targetY, item.width, item.height)) {
            step++;
            const col = step % 4;
            const row = Math.floor(step / 4);
            targetX = baseStartX + col * (Math.round((item.width + 32) / 20) * 20);
            targetY = baseStartY + row * (Math.round((item.height + 32) / 20) * 20);
          }
        }

        const node: CanvasNode =
          item.kind === 'PDF'
            ? {
                id: uid(),
                boardId: activeBoardId,
                type: 'PDF',
                title: item.file.name,
                content: `PDF (${item.pdfCount} pages)`,
                x: targetX,
                y: targetY,
                width: item.width,
                height: item.height,
                colorHex: '#FB7185',
                tags: [],
                checklist: [],
                mediaId: item.mediaId,
                codeLanguage: 'typescript',
                pdfPage: 0,
                pdfPageCount: item.pdfCount,
                audioDurationMs: 0,
                shapeKind: 'RECTANGLE',
                subBoardId: null,
                kanbanStatus: 'NONE',
                slideOrder: null,
                zIndex: nextZ++,
                createdAt: now,
                updatedAt: now,
              }
            : {
                id: uid(),
                boardId: activeBoardId,
                type: 'IMAGE',
                title: item.file.name || 'Image',
                content: '',
                imageFit: 'contain',
                x: targetX,
                y: targetY,
                width: item.width,
                height: item.height,
                colorHex: '#2888FA',
                tags: [],
                checklist: [],
                mediaId: item.mediaId,
                codeLanguage: 'typescript',
                pdfPage: 0,
                pdfPageCount: 0,
                audioDurationMs: 0,
                shapeKind: 'RECTANGLE',
                subBoardId: null,
                kanbanStatus: 'NONE',
                slideOrder: null,
                zIndex: nextZ++,
                createdAt: now,
                updatedAt: now,
              };
        existing.push(node);
        createdNodes.push(node);
      }

      if (createdNodes.length > 0) {
        setActiveNodes((prev) => [...prev, ...createdNodes].sort((a, b) => a.zIndex - b.zIndex));
        setAllNodes((prev) => [...prev, ...createdNodes]);
        setSelectedNodeIds(new Set(createdNodes.map((n) => n.id)));
        setDriveDirtyTick((t) => t + 1);
        await dbStore.saveNodesBatch(createdNodes);
      }
    },
    [activeBoardId, boardNodes, pushUndo, viewportCenterWorld],
  );

  const handlePasteUrlCard = useCallback(
    async (rawUrl: string) => {
      const fallback = buildFallbackLinkPreview(rawUrl);
      const created = await addNode({
        type: 'LINK',
        title: fallback.title,
        content: fallback.url,
        linkUrl: fallback.url,
        linkSiteName: fallback.siteName,
        linkDescription: fallback.description,
        linkFavicon: fallback.faviconUrl,
        linkImages: fallback.images,
        linkImageIndex: 0,
        width: 230,
        height: 270,
        colorHex: '#94A3B8',
      });
      const meta = await fetchLinkPreview(rawUrl);
      const updated: CanvasNode = {
        ...created,
        title: meta.title || created.title,
        content: meta.url,
        linkUrl: meta.url,
        linkSiteName: meta.siteName,
        linkDescription: meta.description,
        linkFavicon: meta.faviconUrl,
        linkImages: meta.images,
        linkImageIndex: 0,
        updatedAt: Date.now(),
      };
      setActiveNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      setAllNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      setDriveDirtyTick((t) => t + 1);
      await dbStore.saveNode(updated);
      broadcastCurrentBoard();
    },
    [addNode, broadcastCurrentBoard],
  );

  const handleRefreshLinkNode = useCallback(
    async (nodeId: string) => {
      const cur = activeNodes.find((n) => n.id === nodeId);
      if (!cur || cur.type !== 'LINK') return;
      const targetUrl = cur.linkUrl || cur.content;
      if (!targetUrl) return;
      const meta = await fetchLinkPreview(targetUrl);
      const updated: CanvasNode = {
        ...cur,
        title: meta.title || cur.title,
        linkUrl: meta.url,
        linkSiteName: meta.siteName,
        linkDescription: meta.description,
        linkFavicon: meta.faviconUrl,
        linkImages: meta.images.length > 0 ? meta.images : cur.linkImages,
        linkImageIndex: 0,
        updatedAt: Date.now(),
      };
      pushUndo();
      const next = activeNodes.map((n) => (n.id === updated.id ? updated : n));
      setActiveNodes(next);
      setAllNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      setDriveDirtyTick((t) => t + 1);
      await dbStore.saveNode(updated);
      broadcastCurrentBoard(next);
      showToast('Link preview refreshed');
    },
    [activeNodes, broadcastCurrentBoard, pushUndo, showToast],
  );

  const handleReplaceNodeImageFile = useCallback(
    async (nodeId: string, file: File) => {
      const cur = activeNodes.find((n) => n.id === nodeId);
      if (!cur) return;
      if (cur.type === 'LINK') {
        const dataUrl = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(file);
        });
        if (!dataUrl) return;
        const prevImages = (cur.linkImages || []).filter((u) => u !== dataUrl);
        const updated: CanvasNode = {
          ...cur,
          linkImages: [dataUrl, ...prevImages],
          linkImageIndex: 0,
          updatedAt: Date.now(),
        };
        pushUndo();
        const next = activeNodes.map((n) => (n.id === updated.id ? updated : n));
        setActiveNodes(next);
        setAllNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        setDriveDirtyTick((t) => t + 1);
        await dbStore.saveNode(updated);
        broadcastCurrentBoard(next);
        showToast('Thumbnail replaced');
        return;
      }
      if (cur.type === 'IMAGE') {
        if (cur.mediaId) evictCachedMediaUrl(cur.mediaId);
        const mediaId = uid();
        const opt = await optimizeImageForCanvas(file);
        seedCachedMediaBlob(mediaId, opt.blob);
        await dbStore.saveMedia({
          id: mediaId,
          mimeType: opt.mimeType,
          name: file.name || 'image.webp',
          blob: opt.blob,
          createdAt: Date.now(),
        });
        const updated: CanvasNode = {
          ...cur,
          title: file.name || cur.title,
          content: '',
          mediaId,
          updatedAt: Date.now(),
        };
        pushUndo();
        const next = activeNodes.map((n) => (n.id === updated.id ? updated : n));
        setActiveNodes(next);
        setAllNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
        setDriveDirtyTick((t) => t + 1);
        await dbStore.saveNode(updated);
        broadcastCurrentBoard(next);
        showToast('Image replaced');
      }
    },
    [activeNodes, broadcastCurrentBoard, pushUndo, showToast],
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

  useEffect(() => {
    if (route.view !== 'document' && mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
      mediaRecorderRef.current = null;
      setIsRecordingVoice(false);
    }
  }, [route.view]);

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
        mediaRecorderRef.current = null;
      }
    };
  }, []);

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
      setActiveConnectors((prev) => prev.filter((c) => c.id !== selectedConnectorId));
      setAllConnectors((prev) => prev.filter((c) => c.id !== selectedConnectorId));
      setDriveDirtyTick((t) => t + 1);
      await dbStore.deleteConnector(selectedConnectorId);
      setSelectedConnectorId(null);
      return;
    }
    const unlockedIds = activeNodes
      .filter((n) => selectedNodeIds.has(n.id) && !n.locked)
      .map((n) => n.id);
    if (unlockedIds.length === 0) {
      if (selectedNodeIds.size > 0) showToast('Selected item is locked — unlock to delete');
      return;
    }
    pushUndo();
    const ids = new Set(unlockedIds);
    setActiveNodes((prev) => prev.filter((n) => !ids.has(n.id)));
    setAllNodes((prev) => prev.filter((n) => !ids.has(n.id)));
    setActiveConnectors((prev) => prev.filter((c) => !ids.has(c.fromNodeId) && !ids.has(c.toNodeId)));
    setAllConnectors((prev) => prev.filter((c) => !ids.has(c.fromNodeId) && !ids.has(c.toNodeId)));
    setNodeLinks((prev) => prev.filter((l) => !ids.has(l.sourceNodeId) && !ids.has(l.targetNodeId)));
    setSelectedNodeIds(new Set());
    setDriveDirtyTick((t) => t + 1);
    for (const id of ids) await dbStore.deleteNode(id);
  }, [activeNodes, selectedConnectorId, selectedNodeIds, pushUndo, showToast]);

  const handleTransformSelected = useCallback(
    async (kind: TransformKind) => {
      const selected = boardNodes.filter((n) => selectedNodeIds.has(n.id) && !n.locked);
      if (selected.length < 2) {
        showToast('Select at least 2 unlocked shapes/cards to transform');
        return;
      }
      await createSnapshot(`Before ${kind.toLowerCase().replace('_', ' ')}`);
      pushUndo();

      const res = transformSelectionOffline(kind, activeBoardId, selected, boardConnectors);
      const updatedMap = new Map(res.updatedNodes.map((n) => [n.id, n]));
      const nextNodes = boardNodes.map((n) => updatedMap.get(n.id) ?? n);

      let nextConns = boardConnectors;
      if (res.newConnectors.length > 0) {
        const selIds = new Set(res.updatedNodes.map((n) => n.id));
        const kept = boardConnectors.filter((c) => !(selIds.has(c.fromNodeId) && selIds.has(c.toNodeId)));
        nextConns = [...kept, ...res.newConnectors];
      }

      if (kind === 'PRESENTATION' && res.orderedSlideNodeIds.length > 0) {
        prePresentationViewRef.current = { pan, zoom };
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
      activeBoardId,
      boardConnectors,
      boardStrokes,
      pan,
      zoom,
      createSnapshot,
      pushUndo,
      applyBoardPayload,
      focusOnNode,
      fitToScreen,
      showToast,
    ]
  );

  const handleZoomStep = useCallback(
    (factor: number) => {
      const vw = window.innerWidth / 2;
      const vh = window.innerHeight / 2;
      const nz = Math.min(5, Math.max(0.05, zoom * factor));
      const wx = (vw - pan.x) / zoom;
      const wy = (vh - pan.y) / zoom;
      const np = { x: vw - wx * nz, y: vh - wy * nz };
      setZoom(nz);
      setPan(np);
      void commitViewport(np, nz);
    },
    [pan, zoom, commitViewport],
  );

  const handleResetZoom = useCallback(() => {
    const vw = window.innerWidth / 2;
    const vh = window.innerHeight / 2;
    const wx = (vw - pan.x) / zoom;
    const wy = (vh - pan.y) / zoom;
    const np = { x: vw - wx, y: vh - wy };
    setZoom(1);
    setPan(np);
    void commitViewport(np, 1);
  }, [pan, zoom, commitViewport]);

  const handleDuplicateSelected = useCallback(async () => {
    const sel = activeNodes.filter((n) => selectedNodeIds.has(n.id));
    if (!sel.length) return;
    pushUndo();
    const now = Date.now();
    const copies = sel.map((n) => ({
      ...n,
      id: uid(),
      x: n.x + 32,
      y: n.y + 32,
      subBoardId: null,
      createdAt: now,
      updatedAt: now,
    }));
    setActiveNodes((prev) => [...prev, ...copies]);
    setAllNodes((prev) => [...prev, ...copies]);
    setSelectedNodeIds(new Set(copies.map((c) => c.id)));
    setDriveDirtyTick((t) => t + 1);
    await dbStore.saveNodesBatch(copies);
  }, [activeNodes, selectedNodeIds, pushUndo]);

  const handleAlignSelected = useCallback(async () => {
    const sel = activeNodes.filter((n) => selectedNodeIds.has(n.id) && !n.locked).sort((a, b) => a.x - b.x);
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
    setActiveNodes((prev) => prev.map((n) => map.get(n.id) ?? n));
    setAllNodes((prev) => prev.map((n) => map.get(n.id) ?? n));
    setDriveDirtyTick((t) => t + 1);
    await dbStore.saveNodesBatch(aligned);
  }, [activeNodes, selectedNodeIds, pushUndo]);

  const handleAdjustSelectedFontSize = useCallback(
    async (delta: number) => {
      const targets = activeNodes.filter((n) => selectedNodeIds.has(n.id) && !n.locked);
      if (targets.length === 0) return;
      pushUndo();
      const targetIds = new Set(targets.map((n) => n.id));
      const updated = activeNodes.map((n) =>
        targetIds.has(n.id)
          ? { ...n, fontSize: Math.min(48, Math.max(10, (n.fontSize ?? 14) + delta)), updatedAt: Date.now() }
          : n,
      );
      const changed = updated.filter((n) => targetIds.has(n.id));
      const changedMap = new Map(changed.map((n) => [n.id, n]));
      setActiveNodes(updated);
      setAllNodes((prev) => prev.map((n) => changedMap.get(n.id) ?? n));
      setDriveDirtyTick((t) => t + 1);
      await dbStore.saveNodesBatch(changed);
    },
    [activeNodes, selectedNodeIds, pushUndo],
  );

  const handleToggleSelectedBold = useCallback(async () => {
    const targets = activeNodes.filter((n) => selectedNodeIds.has(n.id) && !n.locked);
    if (targets.length === 0) return;
    pushUndo();
    const targetIds = new Set(targets.map((n) => n.id));
    const updated = activeNodes.map((n) =>
      targetIds.has(n.id)
        ? { ...n, fontWeight: (n.fontWeight === 'bold' ? 'normal' : 'bold') as 'normal' | 'bold', updatedAt: Date.now() }
        : n,
    );
    const changed = updated.filter((n) => targetIds.has(n.id));
    const changedMap = new Map(changed.map((n) => [n.id, n]));
    setActiveNodes(updated);
    setAllNodes((prev) => prev.map((n) => changedMap.get(n.id) ?? n));
    setDriveDirtyTick((t) => t + 1);
    await dbStore.saveNodesBatch(changed);
  }, [activeNodes, selectedNodeIds, pushUndo]);

  const handleNudgeSelected = useCallback(
    async (dx: number, dy: number) => {
      const targets = activeNodes.filter((n) => selectedNodeIds.has(n.id) && !n.locked);
      if (targets.length === 0) return;
      pushUndo();
      const targetIds = new Set(targets.map((n) => n.id));
      const updated = activeNodes.map((n) =>
        targetIds.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy, updatedAt: Date.now() } : n,
      );
      const changed = updated.filter((n) => targetIds.has(n.id));
      const changedMap = new Map(changed.map((n) => [n.id, n]));
      setActiveNodes(updated);
      setAllNodes((prev) => prev.map((n) => changedMap.get(n.id) ?? n));
      setDriveDirtyTick((t) => t + 1);
      await dbStore.saveNodesBatch(changed);
      broadcastCurrentBoard(updated);
    },
    [activeNodes, selectedNodeIds, pushUndo, broadcastCurrentBoard],
  );

  const handleGridLayoutFrame = useCallback(
    async (frameNode: CanvasNode) => {
      const inside = activeNodes.filter(
        (n) =>
          n.id !== frameNode.id &&
          !n.locked &&
          n.x + n.width / 2 >= frameNode.x &&
          n.x + n.width / 2 <= frameNode.x + frameNode.width &&
          n.y + n.height / 2 >= frameNode.y &&
          n.y + n.height / 2 <= frameNode.y + frameNode.height,
      );
      if (inside.length === 0) {
        showToast('Place cards inside frame to apply Grid layout');
        return;
      }
      pushUndo();
      const cols = Math.max(1, Math.min(4, Math.ceil(Math.sqrt(inside.length))));
      const pad = 20;
      const gap = 16;
      const cellW = Math.max(140, Math.floor((frameNode.width - pad * 2 - gap * (cols - 1)) / cols));
      let curY = frameNode.y + pad;
      let maxRowH = 0;
      const arranged: CanvasNode[] = [];
      inside.forEach((n, idx) => {
        const col = idx % cols;
        if (idx > 0 && col === 0) {
          curY += maxRowH + gap;
          maxRowH = 0;
        }
        const nx = frameNode.x + pad + col * (cellW + gap);
        maxRowH = Math.max(maxRowH, n.height);
        arranged.push({ ...n, x: nx, y: curY, updatedAt: Date.now() });
      });
      const map = new Map(arranged.map((n) => [n.id, n]));
      const next = activeNodes.map((n) => map.get(n.id) ?? n);
      setActiveNodes(next);
      setAllNodes((prev) => prev.map((n) => map.get(n.id) ?? n));
      setDriveDirtyTick((t) => t + 1);
      await dbStore.saveNodesBatch(arranged);
      showToast(`Arranged ${arranged.length} item(s) in grid`);
    },
    [activeNodes, pushUndo, showToast],
  );

  const handlePaintFormatTarget = useCallback(
    async (targetNodeId: string) => {
      const style = paintFormatStyleRef.current;
      if (!style) return;
      const target = activeNodes.find((n) => n.id === targetNodeId);
      if (!target || target.locked) return;
      pushUndo();
      const updated = {
        ...target,
        ...style,
        updatedAt: Date.now(),
      };
      const next = activeNodes.map((n) => (n.id === targetNodeId ? updated : n));
      setActiveNodes(next);
      setAllNodes((prev) => prev.map((n) => (n.id === updated.id ? updated : n)));
      setSelectedNodeIds(new Set([targetNodeId]));
      setToolMode('SELECT');
      setDriveDirtyTick((t) => t + 1);
      await dbStore.saveNode(updated);
      showToast('Applied copied formatting');
    },
    [activeNodes, pushUndo, showToast],
  );

  const handleOpenSubBoard = useCallback(
    async (frameNode: CanvasNode) => {
      if (!currentUser) return;
      if (frameNode.subBoardId && allBoardsRef.current.some((b) => b.id === frameNode.subBoardId && !b.trashed)) {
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
      setActiveNodes((prev) => prev.map((n) => (n.id === updatedFrame.id ? updatedFrame : n)));
      setAllNodes((prev) => prev.map((n) => (n.id === updatedFrame.id ? updatedFrame : n)));
      await openDocument(sub.id, { boardOverride: sub });
    },
    [currentUser, activeBoardId, openDocument],
  );

  const handleStartPresentation = useCallback(() => {
    const ordered = [...boardNodes].sort(
      (a, b) => (a.slideOrder ?? 9999) - (b.slideOrder ?? 9999) || a.y - b.y || a.x - b.x,
    );
    if (!ordered.length) {
      showToast('Add at least one item to present');
      return;
    }
    prePresentationViewRef.current = { pan, zoom };
    setPresentationSlideIds(ordered.map((n) => n.id));
    setPresentationIndex(0);
    setPresentationActive(true);
    focusOnNode(ordered[0], 1.15);
  }, [boardNodes, pan, zoom, focusOnNode, showToast]);

  const handleExitPresentation = useCallback(() => {
    setPresentationActive(false);
    if (prePresentationViewRef.current) {
      const { pan: p, zoom: z } = prePresentationViewRef.current;
      prePresentationViewRef.current = null;
      setPan(p);
      setZoom(z);
      void commitViewport(p, z);
    }
  }, [commitViewport]);

  const handleCreateNewPage = useCallback(async () => {
    if (!rootDocument || !currentUser) return;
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
    await openDocument(np.id, { boardOverride: np });
  }, [rootDocument, currentUser, documentPages.length, openDocument]);

  const handleSwitchPage = useCallback(
    async (delta: number) => {
      if (documentPages.length <= 1) return;
      const curIdx = documentPages.findIndex((p) => p.id === activeBoardId);
      if (curIdx === -1) return;
      const nextIdx = (curIdx + delta + documentPages.length) % documentPages.length;
      await openDocument(documentPages[nextIdx].id);
    },
    [documentPages, activeBoardId, openDocument],
  );

  const handleToggleDraftLive = useCallback(async () => {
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
  }, [activeBoard, boardNodes, boardConnectors, boardStrokes, boardComments, showToast]);

  const isReadOnly = route.view === 'document' && activeSharePerm === 'VIEW';

  const buildShareUrlForBoard = useCallback(
    async (targetBoard: Board, perm: SharePermission): Promise<string> => {
      const u: Board = { ...targetBoard, shared: true, sharePermission: perm, updatedAt: Date.now() };
      if (!targetBoard.shared || targetBoard.sharePermission !== perm) {
        await dbStore.saveBoard(u);
        setAllBoards((prev) => prev.map((b) => (b.id === u.id ? u : b)));
      }
      const snapshot = {
        board: u,
        nodes: targetBoard.id === activeBoardId ? activeNodes : allNodes.filter((n) => n.boardId === targetBoard.id),
        connectors: targetBoard.id === activeBoardId ? activeConnectors : allConnectors.filter((c) => c.boardId === targetBoard.id),
        strokes: targetBoard.id === activeBoardId ? activeStrokes : allStrokes.filter((s) => s.boardId === targetBoard.id),
        comments: targetBoard.id === activeBoardId ? boardComments : [],
        updatedAt: Date.now(),
      };
      const cloudOk = await publishBoardToCloud(snapshot);
      if (cloudOk) setCloudSynced(true);
      const encoded = cloudOk ? undefined : await encodeSharePayload(snapshot);
      return buildBoardShareUrl(u.id, perm, encoded);
    },
    [activeBoardId, activeNodes, activeConnectors, activeStrokes, allNodes, allConnectors, allStrokes, boardComments],
  );

  const handleCopyShareLink = useCallback(
    async (permOverride?: SharePermission) => {
      const target = rootDocument ?? activeBoard;
      if (!target) return;
      const perm = permOverride ?? target.sharePermission ?? 'EDIT';
      const fallbackUrl = buildBoardShareUrl(target.id, perm);
      void copyTextReliable(fallbackUrl);
      const url = await buildShareUrlForBoard(target, perm);
      await copyTextReliable(url);
      showToast(`Link copied (${perm === 'VIEW' ? 'View only' : 'Can view & edit'})`);
    },
    [rootDocument, activeBoard, buildShareUrlForBoard, showToast],
  );

  const handleToggleTimer = useCallback(() => {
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
  }, [collabTimer]);

  // Prevent browser page zoom (Ctrl+Wheel / trackpad pinch / Safari gestures) inside the Editor so ONLY the board zooms
  useEffect(() => {
    if (route.view !== 'document') return;
    const preventBrowserWheelZoom = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
      }
    };
    const preventGesture = (e: Event) => {
      e.preventDefault();
    };
    window.addEventListener('wheel', preventBrowserWheelZoom, { passive: false, capture: true });
    window.addEventListener('gesturestart', preventGesture, { passive: false });
    window.addEventListener('gesturechange', preventGesture, { passive: false });
    window.addEventListener('gestureend', preventGesture, { passive: false });
    return () => {
      window.removeEventListener('wheel', preventBrowserWheelZoom, true);
      window.removeEventListener('gesturestart', preventGesture);
      window.removeEventListener('gesturechange', preventGesture);
      window.removeEventListener('gestureend', preventGesture);
    };
  }, [route.view]);

  // Global keyboard shortcuts (only active in Document Editor)
  useEffect(() => {
    if (route.view !== 'document') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !isEditableTarget(e.target)) {
        e.preventDefault();
        setIsSpacePressed(true);
      }
      const inInput = isEditableTarget(e.target);
      const modalOpen = Boolean(
        editingNodeId ||
          showSearch ||
          showTemplates ||
          showSnapshots ||
          showExport ||
          showBoardSettings ||
          showDriveManager ||
          fullscreenPdfNodeId ||
          showShareDialog ||
          showHelpModal ||
          linkPickerNodeId,
      );
      const key = e.key.toLowerCase();
      const mod = e.ctrlKey || e.metaKey;

      // Always allow Escape
      if (e.key === 'Escape') {
        if (pendingPlacement) setPendingPlacement(null);
        else if (presentationActive) handleExitPresentation();
        else if (showHelpModal) setShowHelpModal(false);
        else if (showDriveManager) setShowDriveManager(false);
        else if (showSearch) setShowSearch(false);
        else if (showTemplates) setShowTemplates(false);
        else if (showSnapshots) setShowSnapshots(false);
        else if (showExport) setShowExport(false);
        else if (showBoardSettings) setShowBoardSettings(false);
        else if (fullscreenPdfNodeId) setFullscreenPdfNodeId(null);
        else if (showShareDialog) setShowShareDialog(false);
        else if (linkPickerNodeId) setLinkPickerNodeId(null);
        else if (editingNodeId) setEditingNodeId(null);
        else if (showBoardNotes) setShowBoardNotes(false);
        else if (
          showSelectMenu ||
          showStickyPopover ||
          showShapeDrawer ||
          showTextPopover ||
          showConnectorPopover ||
          showFramePopover ||
          showMediaPopover ||
          showPenPopover ||
          showBurgerMenu ||
          showTabsOverflow
        ) {
          closeAllToolPopovers();
        } else if (toolMode !== 'SELECT') {
          setToolMode('SELECT');
        } else {
          setSelectedNodeIds(new Set());
          setSelectedConnectorId(null);
        }
        return;
      }

      // Presentation slide stepping
      if (presentationActive) {
        if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
          e.preventDefault();
          const next = Math.min(presentationSlideIds.length - 1, presentationIndex + 1);
          setPresentationIndex(next);
          const node = boardNodes.find((n) => n.id === presentationSlideIds[next]);
          if (node) focusOnNode(node, 1.15);
        } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
          e.preventDefault();
          const prev = Math.max(0, presentationIndex - 1);
          setPresentationIndex(prev);
          const node = boardNodes.find((n) => n.id === presentationSlideIds[prev]);
          if (node) focusOnNode(node, 1.15);
        }
        return;
      }

      // Allow Ctrl/Cmd +/-/0 board zoom & Ctrl+F anywhere in Editor without browser page zoom
      if (mod && (e.key === '=' || e.key === '+' || e.code === 'Equal' || e.code === 'NumpadAdd')) {
        e.preventDefault();
        handleZoomStep(1.18);
        return;
      }
      if (mod && (e.key === '-' || e.code === 'Minus' || e.code === 'NumpadSubtract')) {
        e.preventDefault();
        handleZoomStep(0.85);
        return;
      }
      if (mod && (e.key === '0' || e.code === 'Digit0' || e.code === 'Numpad0')) {
        e.preventDefault();
        handleResetZoom();
        return;
      }

      // Allow Ctrl+F even from anywhere inside editor
      if (mod && key === 'f') {
        e.preventDefault();
        closeAllToolPopovers();
        setShowSearch(true);
        return;
      }

      // Skip all other shortcuts when typing inside inputs/editors, when a modal is open, or in View-Only mode
      if (inInput || modalOpen || isReadOnly) return;

      // '?' opens Keyboard Shortcuts Reference
      if (e.key === '?') {
        e.preventDefault();
        closeAllToolPopovers();
        setShowHelpModal(true);
        return;
      }

      // Ctrl/Cmd combinations
      if (mod) {
        if (key === 'z') {
          e.preventDefault();
          if (e.shiftKey) void handleRedo();
          else void handleUndo();
        } else if (key === 'y') {
          e.preventDefault();
          void handleRedo();
        } else if (key === 'a') {
          e.preventDefault();
          setSelectedNodeIds(new Set(boardNodes.map((n) => n.id)));
        } else if (key === 'd') {
          e.preventDefault();
          void handleDuplicateSelected();
        } else if (key === 'c' && e.shiftKey) {
          e.preventDefault();
          handleCopyShareLink();
        } else if (key === 'c') {
          const sel = boardNodes.filter((n) => selectedNodeIds.has(n.id));
          if (sel.length > 0 && !window.getSelection()?.toString()) {
            e.preventDefault();
            copiedNodesRef.current = sel;
            if (sel.length === 1 && sel[0].type === 'CODE') {
              void navigator.clipboard?.writeText(sel[0].content);
              showToast('Code copied to clipboard');
            } else {
              showToast(`Copied ${sel.length} item${sel.length > 1 ? 's' : ''}`);
            }
          }
        } else if (key === 'v') {
          if (copiedNodesRef.current.length > 0) {
            e.preventDefault();
            pushUndo();
            const now = Date.now();
            const pasted = copiedNodesRef.current.map((n) => ({
              ...n,
              id: uid(),
              boardId: activeBoardId,
              x: n.x + 36,
              y: n.y + 36,
              subBoardId: null,
              createdAt: now,
              updatedAt: now,
            }));
            copiedNodesRef.current = pasted;
            setActiveNodes((prev) => [...prev, ...pasted]);
            setAllNodes((prev) => [...prev, ...pasted]);
            setSelectedNodeIds(new Set(pasted.map((p) => p.id)));
            setDriveDirtyTick((t) => t + 1);
            void dbStore.saveNodesBatch(pasted);
          }
        } else if (e.altKey && key === 's') {
          e.preventDefault();
          closeAllToolPopovers();
          setPendingPlacement(null);
          setToolMode('FREEHAND_SELECT');
        } else if (key === 'b') {
          if (selectedNodeIds.size > 0) {
            e.preventDefault();
            void handleToggleSelectedBold();
          }
        } else if (key === 'k') {
          if (selectedNodeIds.size === 1) {
            e.preventDefault();
            setLinkPickerNodeId(Array.from(selectedNodeIds)[0]);
          }
        } else if (key === 's') {
          e.preventDefault();
          if (activeBoard && driveConnected) {
            void syncSingleBoardToDrive(activeBoard);
          } else {
            void createSnapshot('Quick Save (Ctrl+S)');
            showToast('Saved board snapshot locally');
          }
        } else if (e.key === ',') {
          e.preventDefault();
          closeAllToolPopovers();
          setShowBoardSettings(true);
        } else if (e.key === '=' || e.key === '+') {
          e.preventDefault();
          handleZoomStep(1.18);
        } else if (e.key === '-') {
          e.preventDefault();
          handleZoomStep(0.85);
        } else if (e.key === '0') {
          e.preventDefault();
          handleResetZoom();
        }
        return;
      }

      // Alt combinations
      if (e.altKey) {
        if (key === '1') {
          e.preventDefault();
          void handleTransformSelected('MIND_MAP');
        } else if (key === '2') {
          e.preventDefault();
          void handleTransformSelected('FLOWCHART');
        } else if (key === '3') {
          e.preventDefault();
          void handleTransformSelected('PRESENTATION');
        } else if (key === 'n') {
          e.preventDefault();
          closeAllToolPopovers();
          setPendingPlacement({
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
        } else if (key === 'c') {
          e.preventDefault();
          closeAllToolPopovers();
          setPendingPlacement({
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
        } else if (key === 'i') {
          e.preventDefault();
          closeAllToolPopovers();
          imageInputRef.current?.click();
        } else if (key === 'r') {
          e.preventDefault();
          closeAllToolPopovers();
          void toggleVoiceRecording();
        } else if (key === 'h') {
          e.preventDefault();
          closeAllToolPopovers();
          void commitViewport();
          void reloadWorkspaceData();
          navigate({ view: 'home', folderId: 'recent' });
        } else if (key === 'm') {
          e.preventDefault();
          setShowBurgerMenu((v) => !v);
        } else if (key === 'b') {
          e.preventDefault();
          closeAllToolPopovers();
          setShowBacklinks((v) => !v);
        } else if (key === 't') {
          e.preventDefault();
          closeAllToolPopovers();
          setShowTemplates(true);
        } else if (key === 'v') {
          e.preventDefault();
          closeAllToolPopovers();
          setShowSnapshots(true);
        } else if (key === 'e') {
          e.preventDefault();
          closeAllToolPopovers();
          setShowExport(true);
        } else if (key === 's') {
          e.preventDefault();
          setShowShareDialog(true);
        } else if (key === 'l') {
          e.preventDefault();
          void handleToggleDraftLive();
        } else if (key === 'd') {
          e.preventDefault();
          setDarkTheme((v) => {
            void dbStore.setPref('darkTheme', !v);
            showToast(!v ? 'Dark Canvas enabled' : 'Light Paper Grid enabled');
            return !v;
          });
        } else if (key === 'p') {
          e.preventDefault();
          void handleCreateNewPage();
        } else if (e.key === '[') {
          e.preventDefault();
          void handleSwitchPage(-1);
        } else if (e.key === ']') {
          e.preventDefault();
          void handleSwitchPage(1);
        } else if (key === '5') {
          e.preventDefault();
          handleToggleTimer();
        } else if (key === 'w' || e.code === 'KeyW') {
          e.preventDefault();
          setShowBoardNotes((v) => !v);
        } else if (key === 'k') {
          if (selectedNodeIds.size > 0) {
            e.preventDefault();
            const unlocked = boardNodes.filter((n) => selectedNodeIds.has(n.id) && !n.locked);
            if (unlocked.length === 0) return;
            const first = unlocked[0];
            const isSticky = first.type === 'NOTE' && !!first.stickyFillHex;
            const palette: string[] = isSticky ? [...MIRO_STICKY_PALETTE] : CARD_PALETTE.map((c) => c.hex);
            const curHex = first.stickyFillHex || first.fillHex || first.borderColorHex || first.colorHex;
            const nextHex = palette[(Math.max(0, palette.indexOf(curHex)) + 1) % palette.length];
            pushUndo();
            const targetIds = new Set(unlocked.map((n) => n.id));
            const updated = boardNodes.map((n) => {
              if (!targetIds.has(n.id)) return n;
              const sticky = n.type === 'NOTE' && !!n.stickyFillHex;
              return {
                ...n,
                colorHex: nextHex,
                ...(sticky
                  ? { stickyFillHex: nextHex }
                  : n.type === 'DIVIDER'
                    ? { borderColorHex: nextHex }
                    : n.type === 'TEXT'
                      ? { textColorHex: nextHex }
                      : { fillHex: nextHex }),
                updatedAt: Date.now(),
              };
            });
            const changed = updated.filter((n) => targetIds.has(n.id));
            const changedMap = new Map(changed.map((n) => [n.id, n]));
            setActiveNodes(updated);
            setAllNodes((prev) => prev.map((n) => changedMap.get(n.id) ?? n));
            setDriveDirtyTick((t) => t + 1);
            void dbStore.saveNodesBatch(changed);
            broadcastCurrentBoard(updated);
          }
        } else if (key === 'q') {
          e.preventDefault();
          clearSession();
          setCurrentUser(null);
          navigate({ view: 'login' });
        }
        return;
      }

      // Function keys, Delete, Enter, Arrows
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        void handleDeleteSelected();
        return;
      }
      if (e.key === 'F2') {
        e.preventDefault();
        if (selectedNodeIds.size === 1) {
          setEditingNodeId(Array.from(selectedNodeIds)[0]);
        } else if (activeBoard) {
          setDocTitleDraft(activeBoard.title);
          setEditingDocTitle(true);
        }
        return;
      }
      if (e.key === 'F5' || (e.key === 'Enter' && e.shiftKey)) {
        e.preventDefault();
        handleStartPresentation();
        return;
      }
      if (e.key === 'Enter') {
        if (selectedConnectorId) {
          e.preventDefault();
          const conn = boardConnectors.find((c) => c.id === selectedConnectorId);
          if (conn) {
            pushUndo();
            const next = { ...conn, hasArrowHead: !conn.hasArrowHead };
            const nextConns = boardConnectors.map((c) => (c.id === conn.id ? next : c));
            setActiveConnectors(nextConns);
            setAllConnectors((prev) => prev.map((c) => (c.id === conn.id ? next : c)));
            setDriveDirtyTick((t) => t + 1);
            void dbStore.saveConnector(next);
            broadcastCurrentBoard(undefined, nextConns);
          }
        } else if (selectedNodeIds.size === 1) {
          e.preventDefault();
          const single = boardNodes.find((n) => n.id === Array.from(selectedNodeIds)[0]);
          if (single) {
            if (single.type === 'PDF') setFullscreenPdfNodeId(single.id);
            else if (single.type === 'FRAME') void handleOpenSubBoard(single);
            else if (!single.locked) setEditingNodeId(single.id);
          }
        }
        return;
      }
      if (e.key === 'ArrowUp' || e.key === 'ArrowDown' || e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        if (selectedNodeIds.size > 0) {
          e.preventDefault();
          const step = e.shiftKey ? 40 : snapToGrid ? 20 : 10;
          const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
          const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;
          void handleNudgeSelected(dx, dy);
        }
        return;
      }

      // Shift + Key shortcuts
      if (e.shiftKey) {
        if (key === 'n') {
          e.preventDefault();
          closeAllToolPopovers();
          setShowStickyPopover(true);
        } else if (key === 't') {
          e.preventDefault();
          closeAllToolPopovers();
          setShowTextPopover(true);
        } else if (key === 'f') {
          e.preventDefault();
          closeAllToolPopovers();
          setShowFramePopover(true);
        } else if (key === 'p') {
          e.preventDefault();
          closeAllToolPopovers();
          setShowPenPopover(true);
        } else if (key === 'r') {
          e.preventDefault();
          closeAllToolPopovers();
          setPendingPlacement({
            label: 'Rounded',
            partial: {
              type: 'SHAPE',
              title: '',
              shapeKind: 'ROUNDED_RECT',
              fillHex: '#FFFFFF',
              borderColorHex: '#334155',
              colorHex: '#2888FA',
              width: 175,
              height: 85,
            },
          });
        } else if (key === 's') {
          if (selectedNodeIds.size === 1) {
            e.preventDefault();
            const id = Array.from(selectedNodeIds)[0];
            setSpotlightNodeId((cur) => (cur === id ? null : id));
          }
        } else if (key === 'a') {
          e.preventDefault();
          void handleAlignSelected();
        } else if (key === 'd') {
          e.preventDefault();
          closeAllToolPopovers();
          pdfInputRef.current?.click();
        } else if (key === 'g') {
          e.preventDefault();
          setSnapToGrid((v) => {
            void dbStore.setPref('snapToGrid', !v);
            showToast(!v ? 'Snap to Grid ON' : 'Snap to Grid OFF');
            return !v;
          });
        } else if (key === 'u') {
          e.preventDefault();
          setShowRemoteCursors((v) => !v);
        } else if (key === 'v') {
          e.preventDefault();
          setVotingActive((v) => !v);
        } else if (key === 'w') {
          if (selectedConnectorId) {
            e.preventDefault();
            const conn = boardConnectors.find((c) => c.id === selectedConnectorId);
            if (conn) {
              pushUndo();
              const next = { ...conn, hasArrowHead: !conn.hasArrowHead };
              const nextConns = boardConnectors.map((c) => (c.id === conn.id ? next : c));
              setActiveConnectors(nextConns);
              setAllConnectors((prev) => prev.map((c) => (c.id === conn.id ? next : c)));
              setDriveDirtyTick((t) => t + 1);
              void dbStore.saveConnector(next);
              broadcastCurrentBoard(undefined, nextConns);
            }
          }
        } else if (e.key === '+' || e.key === '=' || e.code === 'Equal') {
          e.preventDefault();
          handleZoomStep(1.18);
        } else if (e.key === '!' || e.code === 'Digit1') {
          e.preventDefault();
          fitToScreen();
        }
        return;
      }

      // Single-key tool, navigation & formatting shortcuts
      if (key === 'v') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement(null);
        setToolMode('SELECT');
      } else if (key === 'n') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement({
          label: 'Sticky Note',
          partial: {
            type: 'NOTE',
            title: 'Sticky Note',
            content: 'Double-click to edit sticky note',
            colorHex: MIRO_STICKY_PALETTE[0],
            stickyFillHex: MIRO_STICKY_PALETTE[0],
            width: 210,
            height: 210,
          },
        });
      } else if (key === 's') {
        e.preventDefault();
        const next = !showShapeDrawer;
        closeAllToolPopovers();
        setShowShapeDrawer(next);
      } else if (key === 'r') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement({
          label: 'Process',
          partial: {
            type: 'SHAPE',
            title: '',
            shapeKind: 'RECTANGLE',
            fillHex: '#FFFFFF',
            borderColorHex: '#334155',
            colorHex: '#2888FA',
            width: 175,
            height: 88,
          },
        });
      } else if (key === 'd') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement({
          label: 'Decision',
          partial: {
            type: 'SHAPE',
            title: '',
            shapeKind: 'DIAMOND',
            fillHex: '#FFFFFF',
            borderColorHex: '#334155',
            colorHex: '#2888FA',
            width: 140,
            height: 140,
          },
        });
      } else if (key === 'o') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement({
          label: 'Circle',
          partial: {
            type: 'SHAPE',
            title: '',
            shapeKind: 'CIRCLE',
            fillHex: '#FFFFFF',
            borderColorHex: '#334155',
            colorHex: '#2888FA',
            width: 120,
            height: 120,
          },
        });
      } else if (key === 't') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement({
          label: 'Text Box',
          partial: {
            type: 'TEXT',
            title: 'Type something',
            colorHex: '#282C33',
            fontSize: 14,
            fontWeight: 'normal',
            fontFamily: 'Inter, sans-serif',
            width: 220,
            height: 46,
          },
        });
      } else if (key === 'h') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement(null);
        setToolMode('PAN');
      } else if (key === 'x') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement(null);
        setToolMode('EXPAND');
      } else if (key === 'z') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement(null);
        setToolMode((cur) => (cur === 'LASER' ? 'SELECT' : 'LASER'));
      } else if (e.key === '.') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement(null);
        setToolMode((cur) => (cur === 'CURSOR_CHAT' ? 'SELECT' : 'CURSOR_CHAT'));
      } else if (key === 'a') {
        e.preventDefault();
        const next = !showConnectorPopover;
        closeAllToolPopovers();
        setShowConnectorPopover(next);
      } else if (key === 'f') {
        e.preventDefault();
        closeAllToolPopovers();
        const nextIdx = boardNodes.filter((n) => n.type === 'FRAME').length + 1;
        setPendingPlacement({
          label: `Frame ${nextIdx}`,
          partial: {
            type: 'FRAME',
            title: `Frame ${nextIdx}`,
            containerKind: 'FRAME',
            content: '',
            shapeKind: 'FRAME',
            fillHex: 'rgba(255,255,255,0.55)',
            borderColorHex: '#94A3B8',
            colorHex: '#64748B',
            width: 640,
            height: 420,
          },
        });
      } else if (key === 'i') {
        e.preventDefault();
        const next = !showMediaPopover;
        closeAllToolPopovers();
        setShowMediaPopover(next);
      } else if (key === 'p') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement(null);
        setToolMode('PEN');
      } else if (key === 'm') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement(null);
        setToolMode('HIGHLIGHTER');
      } else if (key === 'e') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement(null);
        setToolMode('ERASER');
      } else if (key === 'c') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement(null);
        setToolMode((cur) => (cur === 'COMMENT' ? 'SELECT' : 'COMMENT'));
      } else if (key === 'l') {
        e.preventDefault();
        closeAllToolPopovers();
        setPendingPlacement(null);
        setToolMode((cur) => (cur === 'LASER' ? 'SELECT' : 'LASER'));
      } else if (key === 'g') {
        e.preventDefault();
        const order: GridStyle[] = ['SQUARE', 'DOT', 'NONE'];
        const nextGrid = order[(order.indexOf(gridStyle) + 1) % order.length];
        setGridStyle(nextGrid);
        void dbStore.setPref('gridStyle', nextGrid);
        showToast(`Grid: ${nextGrid}`);
      } else if (e.key === '/') {
        e.preventDefault();
        closeAllToolPopovers();
        setShowSearch(true);
      } else if (e.key === '=' || e.key === '+') {
        e.preventDefault();
        handleZoomStep(1.18);
      } else if (e.key === '-') {
        e.preventDefault();
        handleZoomStep(0.85);
      } else if (e.key === '0') {
        e.preventDefault();
        handleResetZoom();
      } else if (e.key === '1') {
        e.preventDefault();
        fitToScreen();
      } else if (e.key === '[' || e.key === ']') {
        const single = selectedNodeIds.size === 1 ? boardNodes.find((n) => n.id === Array.from(selectedNodeIds)[0]) : null;
        if (single?.type === 'PDF') {
          e.preventDefault();
          const nextPage =
            e.key === '['
              ? Math.max(0, single.pdfPage - 1)
              : Math.min(Math.max(0, single.pdfPageCount - 1), single.pdfPage + 1);
          if (nextPage !== single.pdfPage) {
            const u = { ...single, pdfPage: nextPage, updatedAt: Date.now() };
            setActiveNodes((prev) => prev.map((n) => (n.id === u.id ? u : n)));
            setAllNodes((prev) => prev.map((n) => (n.id === u.id ? u : n)));
            void dbStore.saveNode(u);
          }
        } else if (selectedNodeIds.size > 0) {
          e.preventDefault();
          void handleAdjustSelectedFontSize(e.key === '[' ? -2 : 2);
        }
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') setIsSpacePressed(false);
    };
    const onWindowBlur = () => {
      setIsSpacePressed(false);
    };
    const onPaste = (e: ClipboardEvent) => {
      if (isEditableTarget(e.target) || isReadOnly) return;
      const files = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
      if (files.length > 0) {
        e.preventDefault();
        void handleFilesAdded(files);
        return;
      }
      const items = e.clipboardData?.items;
      if (items) {
        const imgFiles: File[] = [];
        for (const item of Array.from(items)) {
          if (item.type.startsWith('image/')) {
            const f = item.getAsFile();
            if (f) imgFiles.push(f);
          }
        }
        if (imgFiles.length > 0) {
          e.preventDefault();
          void handleFilesAdded(imgFiles);
          return;
        }
      }
      const pastedText = e.clipboardData?.getData('text/plain') || '';
      const detectedUrl = extractPasteUrl(pastedText);
      if (detectedUrl) {
        e.preventDefault();
        void handlePasteUrlCard(detectedUrl);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('paste', onPaste);
    };
  }, [
    route.view,
    activeBoard,
    activeBoardId,
    editingNodeId,
    showSearch,
    showTemplates,
    showSnapshots,
    showExport,
    showBoardSettings,
    showDriveManager,
    fullscreenPdfNodeId,
    showShareDialog,
    showHelpModal,
    linkPickerNodeId,
    showBoardNotes,
    showSelectMenu,
    showStickyPopover,
    showShapeDrawer,
    showTextPopover,
    showConnectorPopover,
    showFramePopover,
    showMediaPopover,
    showPenPopover,
    showBurgerMenu,
    showTabsOverflow,
    toolMode,
    presentationActive,
    pendingPlacement,
    presentationIndex,
    presentationSlideIds,
    isReadOnly,
    boardNodes,
    boardConnectors,
    selectedNodeIds,
    selectedConnectorId,
    snapToGrid,
    gridStyle,
    driveConnected,
    closeAllToolPopovers,
    handleUndo,
    handleRedo,
    pushUndo,
    handleDeleteSelected,
    handleDuplicateSelected,
    handleAlignSelected,
    handleAdjustSelectedFontSize,
    handleToggleSelectedBold,
    handleNudgeSelected,
    handleTransformSelected,
    handleZoomStep,
    handleResetZoom,
    handleCreateNewPage,
    handleSwitchPage,
    handleToggleDraftLive,
    handleCopyShareLink,
    handleToggleTimer,
    handleStartPresentation,
    handleOpenSubBoard,
    handleFilesAdded,
    handlePasteUrlCard,
    toggleVoiceRecording,
    syncSingleBoardToDrive,
    createSnapshot,
    commitViewport,
    navigate,
    handleFilesAdded,
    focusOnNode,
    fitToScreen,
    showToast,
  ]);

  const driveManagerModalElement = showDriveManager ? (
    <DriveManagerModal
      driveConnected={driveConnected}
      autoSyncEnabled={driveAutoSync}
      activeBoard={activeBoard}
      onToggleAutoSync={() => {
        setDriveAutoSync((v) => {
          const next = !v;
          void dbStore.setPref('driveAutoSync', next);
          showToast(next ? 'Google Drive Auto-Sync enabled' : 'Google Drive Auto-Sync paused');
          return next;
        });
      }}
      onConnectDrive={handleConnectGoogleDrive}
      onSyncAllToDrive={async () => {
        const tok = getValidDriveAccessToken();
        if (!tok) return;
        setDriveSyncing(true);
        try {
          if (activeBoard) await syncSingleBoardToDrive(activeBoard, true);
          await syncAllFromGoogleDrive();
        } finally {
          setDriveSyncing(false);
        }
      }}
      onImportDriveFile={async (fileId) => {
        const tok = getValidDriveAccessToken();
        if (!tok || !currentUser) return;
        try {
          const payload = await loadBoardFromDrive(tok, fileId);
          const imported: Board = {
            ...payload.board,
            ownerId: currentUser.id,
            driveFileId: fileId,
          };
          await dbStore.saveBoard(imported);
          await dbStore.replaceBoardContent(imported.id, payload.nodes || [], payload.connectors || [], payload.strokes || []);
          await reloadWorkspaceData();
          setShowDriveManager(false);
          await openDocument(imported.id, { boardOverride: imported });
          showToast(`Opened "${imported.title}" from Drive`);
        } catch (err) {
          showToast((err as Error).message);
        }
      }}
      onSelectBoardFolderForSync={async (driveFolderId) => {
        if (!activeBoard) return;
        const updated = { ...activeBoard, driveFolderId, updatedAt: Date.now() };
        await dbStore.saveBoard(updated);
        setAllBoards((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
        await syncSingleBoardToDrive(updated, false);
      }}
      onClose={() => setShowDriveManager(false)}
    />
  ) : null;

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
          await openDocument(target.id, { boardOverride: target });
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
          onOpenDriveManager={() => setShowDriveManager(true)}
          onOpenCloudSettings={() => setShowBoardSettings(true)}
          onOpenBoardSettings={() => setShowBoardSettings(true)}
          onSelectFolder={(folderId) => navigate({ view: 'home', folderId })}
          onOpenBoard={(id) => void openDocument(id)}
          onCreateBlankBoard={(folderId) => void createBlankBoard(folderId)}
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
          if (trashed) {
            setOpenDocTabIds((prev) => prev.filter((id) => id !== boardId));
            tabCacheRef.current.delete(boardId);
          }
        }}
        onDeleteBoardForever={async (boardId) => {
          await dbStore.deleteBoard(boardId);
          setOpenDocTabIds((prev) => prev.filter((id) => id !== boardId));
          tabCacheRef.current.delete(boardId);
          if (activeBoardId === boardId) setActiveBoardId('');
          await reloadWorkspaceData();
        }}
        onImportAtlas={async (file) => {
          const imported = await importBoardFromAtlasZip(file);
          if (imported) {
            const u = { ...imported, ownerId: currentUser.id };
            await dbStore.saveBoard(u);
            await reloadWorkspaceData();
            await openDocument(u.id, { boardOverride: u });
          }
        }}
        onClearAllWorkspace={async () => {
          await dbStore.clearUserWorkspaceData();
          tabCacheRef.current.clear();
          setOpenDocTabIds([]);
          setActiveBoardId('');
          setActiveNodes([]);
          setActiveConnectors([]);
          setActiveStrokes([]);
          await reloadWorkspaceData();
          navigate({ view: 'home', folderId: 'recent' });
          showToast('Workspace cleared — clean slate ready');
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
        {showBoardSettings && (
          <BoardSettingsModal
            gridStyle={gridStyle}
            snapToGrid={snapToGrid}
            darkTheme={darkTheme}
            showRemoteCursors={showRemoteCursors}
            defaultConnectorStyle={defaultConnectorStyle}
            onChangeGridStyle={(g) => {
              setGridStyle(g);
              void dbStore.setPref('gridStyle', g);
            }}
            onToggleSnapToGrid={() => {
              setSnapToGrid((v) => {
                void dbStore.setPref('snapToGrid', !v);
                return !v;
              });
            }}
            onToggleDarkTheme={() => {
              setDarkTheme((v) => {
                void dbStore.setPref('darkTheme', !v);
                return !v;
              });
            }}
            onToggleShowRemoteCursors={() => setShowRemoteCursors((v) => !v)}
            onChangeDefaultConnectorStyle={setDefaultConnectorStyle}
            onClose={() => setShowBoardSettings(false)}
          />
        )}
        {driveManagerModalElement}
      </>
    );
  }

  // Route 4: Diagramming Editor (#/document/:id)
  const canUndo = (undoMapRef.current.get(activeBoardId)?.length ?? 0) > 0 && undoTick >= 0;
  const canRedo = (redoMapRef.current.get(activeBoardId)?.length ?? 0) > 0 && undoTick >= 0;
  const userInitials = currentUser.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className={`w-full h-dvh flex flex-col overflow-hidden touch-none ${darkTheme ? 'bg-[#1E1F22] text-slate-100' : 'bg-[#FAFBFC] text-[#282C33]'}`}>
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
      <input
        ref={replaceImageInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const targetId = replaceTargetNodeIdRef.current;
          const file = e.target.files?.[0];
          if (targetId && file) void handleReplaceNodeImageFile(targetId, file);
          replaceTargetNodeIdRef.current = null;
          e.target.value = '';
        }}
      />

      {/* Top Lucidchart + Miro Collaboration Editor Header + Formatting Bar */}
      {!presentationActive && (
        <header className={`relative z-[60] border-b shrink-0 ${darkTheme ? 'bg-[#18191D] border-[#3F424B]' : 'bg-white border-[#DFE3E8]'}`}>
          {/* Top Document Bar */}
          <div className="h-12 px-3 flex items-center justify-between gap-2 border-b border-slate-500/15">
            <div className="flex items-center gap-2 min-w-0">
              <ToolTooltip label="Back to Documents Home" shortcut="Alt+H" position="bottom" align="start">
                <button
                  onClick={() => {
                    void commitViewport();
                    void reloadWorkspaceData();
                    navigate({ view: 'home', folderId: 'recent' });
                  }}
                  className="p-1.5 rounded-lg hover:bg-slate-500/15 flex items-center gap-1.5 text-xs font-semibold"
                  aria-label="Back to Documents Home"
                >
                  <AtlasIconMark size={22} />
                </button>
              </ToolTooltip>

              {!isReadOnly && (
                <ToolTooltip label="Toggle Shapes Selector" shortcut="S" position="bottom" align="start">
                  <button
                    onClick={() => setShowShapeDrawer((v) => !v)}
                    className={`p-1.5 rounded-lg ${showShapeDrawer ? 'bg-[#FFF7ED] text-[#CC4E00]' : 'hover:bg-slate-500/15'}`}
                    aria-label="Toggle Shapes & Media Panel"
                  >
                    <PanelLeft className="w-4 h-4" />
                  </button>
                </ToolTooltip>
              )}

              {editingDocTitle && activeBoard && !isReadOnly ? (
                <input
                  autoFocus
                  value={docTitleDraft}
                  onChange={(e) => setDocTitleDraft(e.target.value)}
                  onBlur={async () => {
                    if (cancelDocTitleRef.current) {
                      cancelDocTitleRef.current = false;
                      return;
                    }
                    const nextTitle = docTitleDraft.trim();
                    if (nextTitle && nextTitle !== activeBoard.title) {
                      const u = { ...activeBoard, title: nextTitle, updatedAt: Date.now() };
                      await dbStore.saveBoard(u);
                      setAllBoards((p) => p.map((b) => (b.id === u.id ? u : b)));
                    }
                    setEditingDocTitle(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      cancelDocTitleRef.current = true;
                      setEditingDocTitle(false);
                    }
                  }}
                  className="px-2 py-0.5 rounded border border-sky-400 bg-transparent text-sm font-bold outline-none"
                />
              ) : (
                <ToolTooltip label={isReadOnly ? 'Shared Board (View Only)' : 'Rename Document'} shortcut={isReadOnly ? undefined : 'F2'} position="bottom">
                  <button
                    onClick={() => {
                      if (!activeBoard || isReadOnly) return;
                      cancelDocTitleRef.current = false;
                      setDocTitleDraft(activeBoard.title);
                      setEditingDocTitle(true);
                    }}
                    className={`font-bold text-sm truncate max-w-[180px] ${isReadOnly ? 'cursor-default' : 'hover:underline'}`}
                  >
                    {activeBoard?.title ?? 'Untitled'}
                  </button>
                </ToolTooltip>
              )}

              {/* View-Only or Draft/Live Status Pill */}
              {isReadOnly ? (
                <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border bg-amber-50 border-amber-200 text-amber-800">
                  <Eye className="w-3 h-3" />
                  View only
                </span>
              ) : (
                <ToolTooltip label="Toggle Draft / Live Status" shortcut="Alt+L" position="bottom">
                  <button
                    onClick={() => void handleToggleDraftLive()}
                    className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold border transition-colors ${
                      activeBoard?.shared
                        ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                        : darkTheme
                          ? 'bg-[#2B2D31] border-[#3F424B] text-slate-300'
                          : 'bg-[#F2F3F5] border-[#DFE3E8] text-[#4B5563]'
                    }`}
                  >
                    <span className={`w-2 h-2 rounded-full ${activeBoard?.shared ? 'bg-emerald-500' : 'bg-[#635DFF]'}`} />
                    {activeBoard?.shared ? 'Live' : 'Draft'}
                  </button>
                </ToolTooltip>
              )}

              {/* Hamburger Menu */}
              <div className="relative">
                <ToolTooltip label="Board Menu" shortcut="Alt+M" position="bottom" disabled={showBurgerMenu}>
                  <button
                    onClick={() => setShowBurgerMenu((v) => !v)}
                    className="p-1.5 rounded-lg hover:bg-slate-500/15"
                    aria-label="Board Menu"
                  >
                    <Menu className="w-4 h-4" />
                  </button>
                </ToolTooltip>
                {showBurgerMenu && (
                  <div className="absolute left-0 mt-1.5 w-64 rounded-xl border border-[#DFE3E8] bg-white text-[#282C33] shadow-2xl py-1.5 z-50 text-xs">
                    <button
                      onClick={() => { closeAllToolPopovers(); setShowSearch(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2"><Search className="w-3.5 h-3.5 text-[#282C33]" /> Find on Canvas</span>
                      <kbd className="text-[10px] font-mono text-[#6B7280] bg-[#F2F3F5] px-1.5 py-0.5 rounded">Ctrl+F</kbd>
                    </button>
                    <button
                      onClick={() => { closeAllToolPopovers(); setShowBacklinks((v) => !v); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2"><Link2 className="w-3.5 h-3.5 text-[#AB4200]" /> {showBacklinks ? 'Hide Backlinks Panel' : 'Backlinks Panel'}</span>
                      <kbd className="text-[10px] font-mono text-[#6B7280] bg-[#F2F3F5] px-1.5 py-0.5 rounded">Alt+B</kbd>
                    </button>
                    <button
                      onClick={() => { closeAllToolPopovers(); setShowTemplates(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2"><LayoutGrid className="w-3.5 h-3.5 text-[#FA7811]" /> Templates Library</span>
                      <kbd className="text-[10px] font-mono text-[#6B7280] bg-[#F2F3F5] px-1.5 py-0.5 rounded">Alt+T</kbd>
                    </button>
                    <button
                      onClick={() => { closeAllToolPopovers(); setShowSnapshots(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2"><History className="w-3.5 h-3.5 text-[#635DFF]" /> Version History</span>
                      <kbd className="text-[10px] font-mono text-[#6B7280] bg-[#F2F3F5] px-1.5 py-0.5 rounded">Alt+V</kbd>
                    </button>
                    <button
                      onClick={() => { closeAllToolPopovers(); setShowExport(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2"><FileText className="w-3.5 h-3.5 text-emerald-600" /> Export (.atlas, PNG, PDF)</span>
                      <kbd className="text-[10px] font-mono text-[#6B7280] bg-[#F2F3F5] px-1.5 py-0.5 rounded">Alt+E</kbd>
                    </button>
                    <button
                      onClick={() => { closeAllToolPopovers(); setShowBoardSettings(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2"><Settings className="w-3.5 h-3.5 text-[#282C33]" /> Board Settings</span>
                      <kbd className="text-[10px] font-mono text-[#6B7280] bg-[#F2F3F5] px-1.5 py-0.5 rounded">Ctrl+,</kbd>
                    </button>
                    <button
                      onClick={() => { closeAllToolPopovers(); setShowHelpModal(true); }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2"><HelpCircle className="w-3.5 h-3.5 text-[#2888FA]" /> Keyboard Shortcuts</span>
                      <kbd className="text-[10px] font-mono text-[#6B7280] bg-[#F2F3F5] px-1.5 py-0.5 rounded">?</kbd>
                    </button>
                    <hr className="my-1 border-[#F2F3F5]" />
                    <button
                      onClick={() => {
                        closeAllToolPopovers();
                        void reloadWorkspaceData();
                        navigate({ view: 'home', folderId: 'recent' });
                      }}
                      className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] text-left flex items-center justify-between gap-2"
                    >
                      <span className="flex items-center gap-2"><ArrowLeft className="w-3.5 h-3.5" /> Back to Documents Home</span>
                      <kbd className="text-[10px] font-mono text-[#6B7280] bg-[#F2F3F5] px-1.5 py-0.5 rounded">Alt+H</kbd>
                    </button>
                  </div>
                )}
              </div>

              {/* Google Drive Auto-Sync & Folder Manager Pill */}
              <ToolTooltip
                label={driveConnected ? 'Manage Google Drive Folders & Auto-Sync' : 'Connect Google Drive Sync'}
                shortcut="Ctrl+S"
                position="bottom"
              >
                <button
                  onClick={() => setShowDriveManager(true)}
                  className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition-colors ${
                    driveConnected
                      ? 'border-emerald-200 bg-emerald-50/70 text-emerald-700 hover:bg-emerald-100/70'
                      : 'border-[#DFE3E8] hover:bg-slate-500/10'
                  }`}
                >
                  <Cloud className={`w-3.5 h-3.5 text-[#2888FA] ${driveSyncing ? 'animate-pulse' : ''}`} />
                  <span className="hidden lg:inline">
                    {!driveConnected
                      ? 'Drive'
                      : driveSyncing
                        ? 'Syncing...'
                        : driveAutoSync
                          ? 'Auto-Synced'
                          : 'Drive Manager'}
                  </span>
                </button>
              </ToolTooltip>

              {/* Multi-Tab Switcher (handles 15+ open tabs smoothly without lag) */}
              {visibleTabBoards.length > 1 && (
                <div className="relative">
                  <ToolTooltip label="Switch Open Tabs (15+ supported)" position="bottom" disabled={showTabsOverflow}>
                    <button
                      onClick={() => {
                        const next = !showTabsOverflow;
                        closeAllToolPopovers();
                        setShowTabsOverflow(next);
                      }}
                      className="px-2 py-1 rounded-lg border border-[#DFE3E8] hover:bg-[#FAFBFC] text-[11px] font-semibold flex items-center gap-1"
                    >
                      <span>{visibleTabBoards.length} Tabs</span>
                    </button>
                  </ToolTooltip>
                  {showTabsOverflow && (
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className="absolute left-0 mt-1.5 w-64 max-h-80 overflow-y-auto rounded-xl border border-[#DFE3E8] bg-white text-[#282C33] shadow-2xl p-1.5 z-50 text-xs space-y-0.5"
                    >
                      <div className="px-2 py-1 text-[10px] font-bold uppercase tracking-wider text-[#6B7280]">
                        Open Tabs ({visibleTabBoards.length})
                      </div>
                      {visibleTabBoards.map((tb) => {
                        const active = tb.id === activeBoardId;
                        return (
                          <div
                            key={tb.id}
                            className={`flex items-center justify-between gap-1 rounded-lg px-2 py-1.5 ${
                              active ? 'bg-[#FFF7ED] text-[#AB4200] font-bold' : 'hover:bg-[#FAFBFC]'
                            }`}
                          >
                            <button
                              onClick={() => {
                                setShowTabsOverflow(false);
                                void openDocument(tb.id);
                              }}
                              className="flex-1 text-left truncate"
                            >
                              {tb.title}
                            </button>
                            {visibleTabBoards.length > 1 && (
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  const nextTabs = openDocTabIds.filter((x) => x !== tb.id);
                                  setOpenDocTabIds(nextTabs);
                                  tabCacheRef.current.delete(tb.id);
                                  const remaining = visibleTabBoards.filter((x) => x.id !== tb.id);
                                  if (active && remaining.length > 0) {
                                    void openDocument(remaining[remaining.length - 1].id);
                                  }
                                }}
                                className="p-0.5 rounded hover:bg-black/10 text-[#6B7280]"
                                title="Close tab"
                                aria-label={`Close ${tb.title} tab`}
                              >
                                <X className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Right Cluster: Timer (when running) + Cursors + Avatar + Present + Share + Copy Link */}
            <div className="flex items-center gap-1.5 text-xs">
              {collabTimer.running && (
                <button
                  onClick={handleToggleTimer}
                  className="px-2.5 py-1 rounded-lg border border-[#FA7811] bg-[#FFF7ED] text-[#AB4200] flex items-center gap-1.5 font-mono font-bold text-[11px]"
                  title="Pause countdown timer (Alt+5)"
                >
                  <Timer className="w-3.5 h-3.5 text-[#FA7811]" />
                  <span>
                    {Math.floor(collabTimer.remainingSec / 60)}:{String(collabTimer.remainingSec % 60).padStart(2, '0')}
                  </span>
                </button>
              )}

              {/* Active Peers & Cursor Toggle */}
              <ToolTooltip label="Toggle Collaborator Cursors" shortcut="Shift+U" position="bottom">
                <button
                  onClick={() => setShowRemoteCursors((v) => !v)}
                  className={`hidden md:inline-flex items-center gap-1.5 px-2 py-1 rounded-lg border text-[11px] font-semibold ${
                    showRemoteCursors ? 'border-emerald-200 bg-emerald-50 text-emerald-700' : 'border-slate-300 opacity-70'
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>{peerCount}</span>
                  <Eye className="w-3 h-3" />
                </button>
              </ToolTooltip>

              {/* Google Avatar */}
              <ToolTooltip label={`${currentUser.name} (${currentUser.email})`} position="bottom">
                {currentUser.picture ? (
                  <img
                    src={currentUser.picture}
                    alt={currentUser.name}
                    className="w-7 h-7 rounded-full object-cover border border-[#DFE3E8] ml-0.5"
                  />
                ) : (
                  <span
                    style={{ backgroundColor: currentUser.avatarColor }}
                    className="w-7 h-7 rounded-full text-white text-[11px] font-bold flex items-center justify-center ml-0.5"
                  >
                    {userInitials}
                  </span>
                )}
              </ToolTooltip>

              <ToolTooltip label="Present Slides" shortcut="F5" position="bottom">
                <button
                  onClick={handleStartPresentation}
                  className="p-1.5 rounded-lg hover:bg-slate-500/15"
                  aria-label="Present"
                >
                  <Presentation className="w-4 h-4" />
                </button>
              </ToolTooltip>

              <ToolTooltip label="Share & Collaborators" shortcut="Alt+S" position="bottom">
                <button
                  onClick={() => setShowShareDialog(true)}
                  className="px-3 py-1.5 rounded-lg bg-[#282C33] text-white font-semibold hover:bg-[#1a1d22] flex items-center gap-1.5"
                >
                  <span>Share</span>
                </button>
              </ToolTooltip>

              <ToolTooltip label="Copy Share Link" shortcut="Ctrl+Shift+C" position="bottom" align="end">
                <button
                  onClick={() => void handleCopyShareLink()}
                  className="p-1.5 rounded-lg border border-[#CED4DB] hover:bg-slate-500/15"
                  aria-label="Copy Share Link"
                >
                  <Link2 className="w-4 h-4" />
                </button>
              </ToolTooltip>

              <ToolTooltip label="Log out" shortcut="Alt+Q" position="bottom" align="end">
                <button
                  onClick={() => {
                    clearSession();
                    setCurrentUser(null);
                    navigate({ view: 'login' });
                  }}
                  className="p-1.5 rounded-lg hover:bg-rose-500/15 text-rose-500"
                  aria-label="Log out"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </ToolTooltip>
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
      <div className="flex-1 min-h-0 flex items-stretch relative">
        {/* Left Vertical Tool Rail + Selector Popovers (Auto-Hide on Selection or View Only) */}
        {!presentationActive && !isReadOnly && (
          <div className="flex h-full shrink-0 z-50">
            <div className={`w-12 border-r py-2 flex flex-col items-center gap-1 relative ${darkTheme ? 'bg-[#18191D] border-[#3F424B]' : 'bg-white border-[#DFE3E8]'}`}>
              <ToolTooltip label="Search Board" shortcut="Ctrl+F /" position="right">
                <button
                  onClick={() => {
                    closeAllToolPopovers();
                    setShowSearch(true);
                  }}
                  className="w-9 h-9 rounded-lg bg-[#282C33] text-white flex items-center justify-center shadow-xs"
                  aria-label="Search Board (Ctrl+F)"
                >
                  <Search className="w-4 h-4" />
                </button>
              </ToolTooltip>

              <hr className="w-7 border-slate-500/20 my-0.5" />

              {/* Select Tool + Lucidchart Flyout Menu (image5.png) */}
              <div className="relative">
                <ToolTooltip label="Select / Pan / Expand / Laser" shortcut="V / H / X" position="right" disabled={showSelectMenu}>
                  <button
                    onClick={() => {
                      const next = !showSelectMenu;
                      closeAllToolPopovers();
                      setShowSelectMenu(next);
                    }}
                    aria-label="Select Tool Menu (V)"
                    className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      showSelectMenu ||
                      (!pendingPlacement &&
                        ['SELECT', 'PAN', 'EXPAND', 'LASER', 'CURSOR_CHAT', 'FREEHAND_SELECT', 'PAINT_FORMAT'].includes(toolMode))
                        ? 'bg-[#FFF7ED] text-[#CC4E00]'
                        : 'hover:bg-slate-500/15'
                    }`}
                  >
                    <MousePointer2 className="w-4 h-4" />
                  </button>
                </ToolTooltip>
                {showSelectMenu && (
                  <LucidSelectMenu
                    toolMode={toolMode}
                    canPaintFormat={selectedNodeIds.size === 1}
                    onSelectMode={(mode) => {
                      setPendingPlacement(null);
                      setToolMode(mode);
                    }}
                    onStartPaintFormat={() => {
                      const src = activeNodes.find((n) => selectedNodeIds.has(n.id));
                      if (!src) return;
                      paintFormatStyleRef.current = {
                        colorHex: src.colorHex,
                        fillHex: src.fillHex,
                        stickyFillHex: src.stickyFillHex,
                        borderColorHex: src.borderColorHex,
                        borderStyle: src.borderStyle,
                        fontSize: src.fontSize,
                        fontWeight: src.fontWeight,
                        fontFamily: src.fontFamily,
                      };
                      setToolMode('PAINT_FORMAT');
                      showToast('Click any shape or card to apply copied style');
                    }}
                    onClose={() => setShowSelectMenu(false)}
                  />
                )}
              </div>

              {/* Sticky Notes Curved Fan Drawer (image2.png) */}
              <div className="relative">
                <ToolTooltip label="Sticky Notes Selector" shortcut="N / Shift+N" position="right" disabled={showStickyPopover}>
                  <button
                    onClick={() => {
                      const next = !showStickyPopover;
                      closeAllToolPopovers();
                      setShowStickyPopover(next);
                    }}
                    aria-label="Sticky Notes Selector"
                    className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      showStickyPopover || pendingPlacement?.partial.type === 'NOTE'
                        ? 'bg-[#FEF3C7] text-[#B45309]'
                        : 'hover:bg-slate-500/15'
                    }`}
                  >
                    <StickyNote className="w-4 h-4" />
                  </button>
                </ToolTooltip>
                {showStickyPopover && (
                  <LucidStickyDrawer
                    onArmSticky={(hex, text) => {
                      closeAllToolPopovers();
                      setPendingPlacement({
                        label: 'Sticky Note',
                        partial: {
                          type: 'NOTE',
                          title: text || 'Sticky Note',
                          content: text || 'Double-click to edit sticky note',
                          colorHex: hex,
                          stickyFillHex: hex,
                          width: 210,
                          height: 210,
                        },
                      });
                    }}
                    onArmBulkStickies={(lines, hex) => {
                      closeAllToolPopovers();
                      setPendingPlacement({
                        label: `${lines.length} Sticky Notes`,
                        bulkLines: lines,
                        partial: {
                          type: 'NOTE',
                          title: lines[0] || 'Sticky Note',
                          content: lines[0] || '',
                          colorHex: hex,
                          stickyFillHex: hex,
                          width: 210,
                          height: 210,
                        },
                      });
                    }}
                    onClose={() => setShowStickyPopover(false)}
                  />
                )}
              </div>

              {/* Shapes 4x4 Lucidchart Drawer (image4.png) */}
              <div className="relative">
                <ToolTooltip label="Shapes Selector" shortcut="S" position="right" disabled={showShapeDrawer}>
                  <button
                    onClick={() => {
                      const next = !showShapeDrawer;
                      closeAllToolPopovers();
                      setShowShapeDrawer(next);
                    }}
                    aria-label="Shapes Selector"
                    className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      showShapeDrawer || pendingPlacement?.partial.type === 'SHAPE'
                        ? 'bg-[#FFF7ED] text-[#CC4E00]'
                        : 'hover:bg-slate-500/15'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                </ToolTooltip>
                {showShapeDrawer && (
                  <LucidShapesDrawer
                    onArmShape={(kind, label) => {
                      closeAllToolPopovers();
                      setPendingPlacement({
                        label,
                        partial: {
                          type: 'SHAPE',
                          title: '',
                          shapeKind: kind,
                          fillHex: '#FFFFFF',
                          borderColorHex: '#334155',
                          colorHex: '#2888FA',
                          width: kind === 'DIAMOND' ? 140 : kind === 'CIRCLE' ? 120 : 175,
                          height: kind === 'DIAMOND' ? 140 : kind === 'CIRCLE' ? 120 : 88,
                        },
                      });
                    }}
                    onClose={() => setShowShapeDrawer(false)}
                  />
                )}
              </div>

              {/* Text Tool (Lucidchart "Type something" click-to-place + Shift+T Presets) */}
              <div className="relative">
                <ToolTooltip label="Text Box (Type something)" shortcut="T / Shift+T" position="right" disabled={showTextPopover}>
                  <button
                    onClick={() => {
                      closeAllToolPopovers();
                      setPendingPlacement({
                        label: 'Text Box',
                        partial: {
                          type: 'TEXT',
                          title: 'Type something',
                          colorHex: '#282C33',
                          fontSize: 14,
                          fontWeight: 'normal',
                          fontFamily: 'Inter, sans-serif',
                          width: 220,
                          height: 46,
                        },
                      });
                    }}
                    aria-label="Text Style Selector (T)"
                    className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      showTextPopover || pendingPlacement?.partial.type === 'TEXT'
                        ? 'bg-[#FFF7ED] text-[#CC4E00]'
                        : 'hover:bg-slate-500/15'
                    }`}
                  >
                    <Type className="w-4 h-4" />
                  </button>
                </ToolTooltip>
                {showTextPopover && (
                  <div
                    onPointerDown={(e) => e.stopPropagation()}
                    className="absolute left-12 top-0 z-50 w-56 rounded-xl bg-white text-[#282C33] border border-[#DFE3E8] shadow-2xl p-2 text-xs space-y-1"
                  >
                    <div className="px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#6B7280] flex items-center justify-between">
                      <span>Text Presets</span>
                      <kbd className="text-[9.5px] font-mono bg-[#F2F3F5] px-1 rounded">Shift+T</kbd>
                    </div>
                    {[
                      { label: 'Heading', fontSize: 28, weight: 'bold' as const, w: 300, h: 68, sample: 'Heading' },
                      { label: 'Subheading', fontSize: 20, weight: 'bold' as const, w: 260, h: 58, sample: 'Subheading' },
                      { label: 'Body Text', fontSize: 14, weight: 'normal' as const, w: 220, h: 46, sample: 'Type something', shortcut: 'T' },
                      { label: 'Caption Note', fontSize: 12, weight: 'normal' as const, w: 200, h: 44, sample: 'Caption note' },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        onClick={() => {
                          closeAllToolPopovers();
                          setPendingPlacement({
                            label: preset.label,
                            partial: {
                              type: 'TEXT',
                              title: preset.sample,
                              colorHex: '#282C33',
                              fontSize: preset.fontSize,
                              fontWeight: preset.weight,
                              fontFamily: 'Inter, sans-serif',
                              width: preset.w,
                              height: preset.h,
                            },
                          });
                        }}
                        className="w-full px-2.5 py-1.5 rounded-lg text-left hover:bg-[#FFF7ED] flex items-center justify-between gap-2"
                      >
                        <span style={{ fontSize: Math.min(16, preset.fontSize * 0.65), fontWeight: preset.weight }}>
                          {preset.label}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="text-[10px] text-[#6B7280]">{preset.fontSize}pt</span>
                          {preset.shortcut && (
                            <kbd className="text-[10px] font-mono bg-[#F2F3F5] px-1.5 py-0.5 rounded">{preset.shortcut}</kbd>
                          )}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Line & Divider Tool Menu (image6.png) */}
              <div className="relative">
                <ToolTooltip label="Line & Divider Selector" shortcut="A" position="right" disabled={showConnectorPopover}>
                  <button
                    onClick={() => {
                      const next = !showConnectorPopover;
                      closeAllToolPopovers();
                      setShowConnectorPopover(next);
                    }}
                    aria-label="Connector Line Shape"
                    className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      showConnectorPopover || toolMode === 'CONNECT' || pendingPlacement?.partial.type === 'DIVIDER'
                        ? 'bg-[#FFF7ED] text-[#CC4E00]'
                        : 'hover:bg-slate-500/15'
                    }`}
                  >
                    <ConnectorLineShapeIcon style={defaultConnectorStyle} className="w-5 h-4" />
                  </button>
                </ToolTooltip>
                {showConnectorPopover && (
                  <LucidLineMenu
                    currentStyle={defaultConnectorStyle}
                    onSelectStyle={(st) => {
                      setDefaultConnectorStyle(st);
                      setPendingPlacement(null);
                      setToolMode('CONNECT');
                    }}
                    onArmDivider={(orientation) => {
                      setPendingPlacement({
                        label: orientation === 'HORIZONTAL' ? 'Horizontal divider' : 'Vertical divider',
                        partial: {
                          type: 'DIVIDER',
                          title: orientation === 'HORIZONTAL' ? 'Horizontal divider' : 'Vertical divider',
                          dividerOrientation: orientation,
                          borderColorHex: '#334155',
                          colorHex: '#334155',
                          width: orientation === 'HORIZONTAL' ? 420 : 28,
                          height: orientation === 'HORIZONTAL' ? 28 : 320,
                        },
                      });
                    }}
                    onClose={() => setShowConnectorPopover(false)}
                  />
                )}
              </div>

              {/* Frames & Structured Containers Menu (Lucidchart-style) */}
              <div className="relative">
                <ToolTooltip label="Frames & Containers" shortcut="F / Shift+F" position="right" disabled={showFramePopover}>
                  <button
                    onClick={() => {
                      const next = !showFramePopover;
                      closeAllToolPopovers();
                      setShowFramePopover(next);
                    }}
                    aria-label="Frame Selector"
                    className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      showFramePopover || pendingPlacement?.partial.type === 'FRAME'
                        ? 'bg-[#FFF7ED] text-[#CC4E00]'
                        : 'hover:bg-slate-500/15'
                    }`}
                  >
                    <FrameIcon className="w-4 h-4" />
                  </button>
                </ToolTooltip>
                {showFramePopover && (
                  <LucidFrameMenu
                    onArmContainer={(item) => {
                      const frameCount = boardNodes.filter((n) => n.type === 'FRAME').length + 1;
                      const defaultTitle =
                        item.kind === 'FRAME'
                          ? item.defaultTitle && item.defaultTitle !== 'Frame'
                            ? `${item.defaultTitle} ${frameCount}`
                            : `Frame ${frameCount}`
                          : item.defaultTitle || item.label;
                      setPendingPlacement({
                        label: item.label,
                        partial: {
                          type: 'FRAME',
                          title: defaultTitle,
                          containerKind: item.kind,
                          content: '',
                          shapeKind: 'FRAME',
                          fillHex: item.kind === 'FRAME' || item.kind === 'GRID_FRAME' ? 'rgba(255,255,255,0.55)' : '#FFFFFF',
                          borderColorHex: '#94A3B8',
                          colorHex: '#64748B',
                          width: item.w,
                          height: item.h,
                        },
                      });
                    }}
                    onClose={() => setShowFramePopover(false)}
                  />
                )}
              </div>

              {/* Image Tools Side Drawer Trigger (image1.png) */}
              <div className="relative">
                <ToolTooltip label="Image tools & Media" shortcut="I" position="right" disabled={showMediaPopover}>
                  <button
                    onClick={() => {
                      const next = !showMediaPopover;
                      closeAllToolPopovers();
                      setShowMediaPopover(next);
                    }}
                    aria-label="Insert Cards & Media"
                    className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      showMediaPopover ? 'bg-[#FFF7ED] text-[#CC4E00]' : 'hover:bg-slate-500/15'
                    }`}
                  >
                    <ImagePlus className="w-4 h-4" />
                  </button>
                </ToolTooltip>
              </div>

              {/* Pen Tool Full Spectrum Drawer (image7.png) */}
              <div className="relative">
                <ToolTooltip label="Pen / Mark / Eraser" shortcut="P / M / E" position="right" disabled={showPenPopover}>
                  <button
                    onClick={() => {
                      const next = !showPenPopover;
                      closeAllToolPopovers();
                      setShowPenPopover(next);
                    }}
                    aria-label="Pen / Highlighter / Eraser (P)"
                    className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                      toolMode === 'PEN' || toolMode === 'HIGHLIGHTER' || toolMode === 'ERASER' || showPenPopover
                        ? 'bg-[#FFF7ED] text-[#CC4E00]'
                        : 'hover:bg-slate-500/15'
                    }`}
                  >
                    {toolMode === 'HIGHLIGHTER' ? (
                      <Highlighter className="w-4 h-4" />
                    ) : toolMode === 'ERASER' ? (
                      <Eraser className="w-4 h-4" />
                    ) : (
                      <PenTool className="w-4 h-4" />
                    )}
                  </button>
                </ToolTooltip>
                {showPenPopover && (
                  <LucidPenDrawer
                    toolMode={toolMode}
                    penColor={penColor}
                    penWidth={penWidth}
                    hasStrokes={boardStrokes.length > 0}
                    onChangeWidth={setPenWidth}
                    onChangeColor={setPenColor}
                    onSelectMode={(m) => {
                      setPendingPlacement(null);
                      setToolMode(m);
                    }}
                    onClearInk={async () => {
                      pushUndo();
                      await applyBoardPayload(activeBoardId, { nodes: boardNodes, connectors: boardConnectors, strokes: [] });
                    }}
                    onClose={() => setShowPenPopover(false)}
                  />
                )}
              </div>

              {/* Pin Comment */}
              <ToolTooltip label="Pin Comment" shortcut="C" position="right">
                <button
                  onClick={() => {
                    closeAllToolPopovers();
                    setPendingPlacement(null);
                    setToolMode((cur) => (cur === 'COMMENT' ? 'SELECT' : 'COMMENT'));
                  }}
                  aria-label="Pin Comment (C)"
                  className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                    toolMode === 'COMMENT' ? 'bg-[#FFF7ED] text-[#CC4E00]' : 'hover:bg-slate-500/15'
                  }`}
                >
                  <MessageSquare className="w-4 h-4" />
                </button>
              </ToolTooltip>

              <ToolTooltip label="Toggle Shapes Panel" shortcut="S" position="right" className="mt-auto" disabled={showShapeDrawer}>
                <button
                  onClick={() => {
                    const next = !showShapeDrawer;
                    closeAllToolPopovers();
                    setShowShapeDrawer(next);
                  }}
                  className={`w-9 h-9 rounded-lg flex items-center justify-center ${
                    showShapeDrawer ? 'bg-[#FFF7ED] text-[#CC4E00]' : 'hover:bg-slate-500/15'
                  }`}
                  aria-label="Toggle Shapes Selector"
                >
                  <PanelLeft className="w-4 h-4" />
                </button>
              </ToolTooltip>
            </div>

            {/* Docked Lucidchart Image Tools Side Panel (image1.png) */}
            {showMediaPopover && (
              <LucidImageToolsDrawer
                isRecordingVoice={isRecordingVoice}
                onUploadImage={() => {
                  closeAllToolPopovers();
                  imageInputRef.current?.click();
                }}
                onPasteImage={() => {
                  closeAllToolPopovers();
                  void handlePasteClipboardImage();
                }}
                onInsertLinkUrl={(url) => {
                  closeAllToolPopovers();
                  void handlePasteUrlCard(url);
                }}
                onEmbedPdf={() => {
                  closeAllToolPopovers();
                  pdfInputRef.current?.click();
                }}
                onToggleVoice={() => {
                  closeAllToolPopovers();
                  void toggleVoiceRecording();
                }}
                onArmPlacement={(p) => {
                  closeAllToolPopovers();
                  setPendingPlacement(p);
                }}
                onClose={() => setShowMediaPopover(false)}
              />
            )}
          </div>
        )}

        {/* Center Canvas */}
        <div className="flex-1 min-w-0 min-h-0 relative flex">
          <InfiniteCanvas
            nodes={boardNodes}
            connectors={boardConnectors}
            strokes={boardStrokes}
            nodeLinks={nodeLinks}
            pan={pan}
            zoom={zoom}
            darkTheme={darkTheme}
            toolMode={toolMode}
            defaultConnectorStyle={defaultConnectorStyle}
            penColor={penColor}
            penWidth={penWidth}
            snapToGrid={snapToGrid}
            gridStyle={gridStyle}
            comments={boardComments}
            remoteCursors={remoteCursors}
            showRemoteCursors={showRemoteCursors}
            votingActive={votingActive}
            onCanvasInteract={closeAllToolPopovers}
            pendingPlacement={pendingPlacement}
            onCancelPendingPlacement={() => setPendingPlacement(null)}
            onCancelCommentMode={() => setToolMode('SELECT')}
            onCancelConnectMode={() => setToolMode('SELECT')}
            onPlacePendingAt={(worldPos, bounds) => {
              if (!pendingPlacement) return;
              const p = pendingPlacement;
              setPendingPlacement(null);
              if (p.bulkLines && p.bulkLines.length > 0) {
                const cols = Math.min(4, Math.max(1, Math.ceil(Math.sqrt(p.bulkLines.length))));
                const startX = worldPos.x - (cols * 230) / 2;
                const startY = worldPos.y - 105;
                p.bulkLines.forEach((line, idx) => {
                  const col = idx % cols;
                  const row = Math.floor(idx / cols);
                  void addNode({
                    ...p.partial,
                    title: line,
                    content: line,
                    x: startX + col * 230,
                    y: startY + row * 230,
                  });
                });
                return;
              }
              if (bounds) {
                const isVertDivider = p.partial.type === 'DIVIDER' && bounds.height > bounds.width;
                void addNode({
                  ...p.partial,
                  ...(p.partial.type === 'DIVIDER'
                    ? { dividerOrientation: isVertDivider ? 'VERTICAL' : 'HORIZONTAL' }
                    : {}),
                  x: bounds.x,
                  y: bounds.y,
                  width: bounds.width,
                  height: bounds.height,
                }).then((created) => {
                  if (created.type === 'TEXT') setAutoEditNodeId(created.id);
                });
                return;
              }
              const w = p.partial.width ?? 220;
              const h = p.partial.height ?? 130;
              void addNode({
                ...p.partial,
                x: worldPos.x - w / 2,
                y: worldPos.y - h / 2,
              }).then((created) => {
                if (created.type === 'TEXT') setAutoEditNodeId(created.id);
              });
            }}
            onVoteNode={async (id) => {
              const target = boardNodes.find((n) => n.id === id);
              if (!target) return;
              const u = { ...target, votes: (target.votes ?? 0) + 1, updatedAt: Date.now() };
              const nextNodes = boardNodes.map((n) => (n.id === id ? u : n));
              setActiveNodes(nextNodes);
              setDriveDirtyTick((t) => t + 1);
              await dbStore.saveNode(u);
              broadcastCurrentBoard(nextNodes);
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
              setActiveStrokes((prev) => prev.filter((s) => s.id !== strokeId));
              setAllStrokes((prev) => prev.filter((s) => s.id !== strokeId));
              setDriveDirtyTick((t) => t + 1);
              await dbStore.deleteStroke(strokeId);
            }}
            selectedNodeIds={selectedNodeIds}
            selectedConnectorId={selectedConnectorId}
            spotlightNodeId={spotlightNodeId}
            isSpacePressed={isSpacePressed}
            readOnly={isReadOnly}
            autoEditNodeId={autoEditNodeId}
            onAutoEditConsumed={() => setAutoEditNodeId(null)}
            onStartInlineEdit={(id) => setAutoEditNodeId(id)}
            presentationActive={presentationActive}
            presentationIndex={presentationIndex}
            presentationTotal={presentationSlideIds.length}
            onChangePanZoom={(p, z) => { setPan(p); setZoom(z); }}
            onCommitViewport={() => void commitViewport()}
            onSelectNodes={(ids) => {
              closeAllToolPopovers();
              setSelectedNodeIds(ids);
            }}
            onSelectConnector={(id) => {
              if (id) closeAllToolPopovers();
              setSelectedConnectorId(id);
            }}
            onUpdateConnector={async (u) => {
              pushUndo();
              const nextConns = activeConnectors.map((c) => (c.id === u.id ? u : c));
              setActiveConnectors(nextConns);
              setAllConnectors((prev) => prev.map((c) => (c.id === u.id ? u : c)));
              setDriveDirtyTick((t) => t + 1);
              await dbStore.saveConnector(u);
              broadcastCurrentBoard(undefined, nextConns);
            }}
            onDeleteConnector={async (id) => {
              pushUndo();
              const nextConns = activeConnectors.filter((c) => c.id !== id);
              setActiveConnectors(nextConns);
              setAllConnectors((prev) => prev.filter((c) => c.id !== id));
              setDriveDirtyTick((t) => t + 1);
              await dbStore.deleteConnector(id);
              setSelectedConnectorId(null);
              broadcastCurrentBoard(undefined, nextConns);
            }}
            onMoveNodes={(updater) => setActiveNodes(updater)}
            onPushUndo={pushUndo}
            onCommitNodes={async (updatedBoardNodes) => {
              setActiveNodes(updatedBoardNodes);
              setAllNodes((prev) => [...prev.filter((n) => n.boardId !== activeBoardId), ...updatedBoardNodes]);
              setDriveDirtyTick((t) => t + 1);
              await dbStore.saveNodesBatch(updatedBoardNodes);
              broadcastCurrentBoard(updatedBoardNodes);
            }}
            onUpdateSingleNode={async (u, recordUndo = true) => {
              if (recordUndo) pushUndo();
              const next = activeNodes.map((n) => (n.id === u.id ? u : n));
              setActiveNodes(next);
              setAllNodes((prev) => prev.map((n) => (n.id === u.id ? u : n)));
              setDriveDirtyTick((t) => t + 1);
              await dbStore.saveNode(u);
              broadcastCurrentBoard(next);
            }}
            onAddConnector={async (fromNodeId, fromPort, toNodeId, toPort) => {
              if (fromNodeId === toNodeId) return;
              pushUndo();
              const from = boardNodes.find((n) => n.id === fromNodeId);
              const isColoredSticky = from?.type === 'NOTE' && !!from.stickyFillHex;
              const conn: BoardConnector = {
                id: uid(),
                boardId: activeBoardId,
                fromNodeId,
                toNodeId,
                fromPort,
                toPort,
                label: '',
                style: defaultConnectorStyle,
                colorHex: isColoredSticky ? from!.colorHex : '#334155',
                hasArrowHead: true,
                startArrow: 'NONE',
                endArrow: 'ARROW',
                strokeWidth: 2,
                dashStyle: 'solid',
                endpointScale: 1,
                textPill: true,
              };
              const nextConns = [...boardConnectors, conn];
              setActiveConnectors(nextConns);
              setAllConnectors((prev) => [...prev, conn]);
              setSelectedConnectorId(conn.id);
              setSelectedNodeIds(new Set());
              setDriveDirtyTick((t) => t + 1);
              await dbStore.saveConnector(conn);
              broadcastCurrentBoard(undefined, nextConns);
            }}
            onAddStandaloneConnector={async (fromPoint, toPoint, fromTarget, toTarget) => {
              if (fromTarget && toTarget && fromTarget.id === toTarget.id) return;
              pushUndo();
              const conn: BoardConnector = {
                id: uid(),
                boardId: activeBoardId,
                fromNodeId: fromTarget?.id ?? '',
                toNodeId: toTarget?.id ?? '',
                fromPoint: fromTarget ? undefined : fromPoint,
                toPoint: toTarget ? undefined : toPoint,
                fromPort: fromTarget?.port ?? 'RIGHT',
                toPort: toTarget?.port ?? 'LEFT',
                label: '',
                style: defaultConnectorStyle,
                colorHex: '#334155',
                hasArrowHead: true,
                startArrow: 'NONE',
                endArrow: 'ARROW',
                strokeWidth: 2,
                dashStyle: 'solid',
                endpointScale: 1,
                textPill: true,
              };
              const nextConns = [...boardConnectors, conn];
              setActiveConnectors(nextConns);
              setAllConnectors((prev) => [...prev, conn]);
              setSelectedConnectorId(conn.id);
              setSelectedNodeIds(new Set());
              setDriveDirtyTick((t) => t + 1);
              await dbStore.saveConnector(conn);
              broadcastCurrentBoard(undefined, nextConns);
            }}
            onAddStroke={async (points, isHighlighter) => {
              pushUndo();
              const stroke: FreehandStroke = {
                id: uid(),
                boardId: activeBoardId,
                points,
                colorHex: penColor,
                strokeWidth: isHighlighter ? Math.max(12, penWidth * 3) : penWidth,
                isHighlighter,
                createdAt: Date.now(),
              };
              setActiveStrokes((prev) => [...prev, stroke]);
              setAllStrokes((prev) => [...prev, stroke]);
              setDriveDirtyTick((t) => t + 1);
              await dbStore.saveStroke(stroke);
            }}
            onOpenEditor={setEditingNodeId}
            onOpenSubBoard={handleOpenSubBoard}
            onGridLayoutFrame={handleGridLayoutFrame}
            onPaintFormatTarget={handlePaintFormatTarget}
            onOpenPdfFullscreen={setFullscreenPdfNodeId}
            onSpotlightToggle={(id) => setSpotlightNodeId((cur) => (cur === id ? null : id))}
            onOpenLinkPicker={setLinkPickerNodeId}
            onDuplicateSelected={handleDuplicateSelected}
            onAlignSelected={handleAlignSelected}
            onDeleteSelected={() => void handleDeleteSelected()}
            onTransformSelected={(k) => void handleTransformSelected(k)}
            onCopyText={(t) => {
              void navigator.clipboard?.writeText(t);
              showToast('Copied to clipboard');
            }}
            onStepPresentation={(delta) => {
              const next = Math.min(presentationSlideIds.length - 1, Math.max(0, presentationIndex + delta));
              setPresentationIndex(next);
              const node = boardNodes.find((n) => n.id === presentationSlideIds[next]);
              if (node) focusOnNode(node, 1.15);
            }}
            onExitPresentation={handleExitPresentation}
            onDropFiles={(files, worldPos) => void handleFilesAdded(files, worldPos)}
            onDropShape={(shape, worldPos) => {
              closeAllToolPopovers();
              const sk = (shape.shapeKind as ShapeKind) || 'RECTANGLE';
              const w = sk === 'DIAMOND' ? 160 : 175;
              const h = sk === 'DIAMOND' ? 115 : 85;
              void addNode({
                type: 'SHAPE',
                title: '',
                shapeKind: sk,
                fillHex: '#FFFFFF',
                borderColorHex: '#334155',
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
                title: '',
                shapeKind: 'ROUNDED_RECT',
                fillHex: '#FFFFFF',
                borderColorHex: '#334155',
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
                colorHex: '#334155',
                hasArrowHead: true,
              };
              const nextConns = [...boardConnectors, conn];
              setActiveConnectors(nextConns);
              setAllConnectors((prev) => [...prev, conn]);
              setDriveDirtyTick((t) => t + 1);
              await dbStore.saveConnector(conn);
              broadcastCurrentBoard([...boardNodes, created], nextConns);
            }}
            onChangeSelectedColor={async (hex) => {
              const targets = boardNodes.filter((n) => selectedNodeIds.has(n.id) && !n.locked);
              if (targets.length === 0) return;
              pushUndo();
              const targetIds = new Set(targets.map((n) => n.id));
              const updated = boardNodes.map((n) => {
                if (!targetIds.has(n.id)) return n;
                const isSticky = n.type === 'NOTE' && !!n.stickyFillHex;
                return {
                  ...n,
                  colorHex: hex,
                  ...(isSticky
                    ? { stickyFillHex: hex }
                    : n.type === 'DIVIDER'
                      ? { borderColorHex: hex }
                      : n.type === 'TEXT'
                        ? { textColorHex: hex }
                        : { fillHex: hex }),
                  updatedAt: Date.now(),
                };
              });
              const changed = updated.filter((n) => targetIds.has(n.id));
              const changedMap = new Map(changed.map((n) => [n.id, n]));
              setActiveNodes(updated);
              setAllNodes((prev) => prev.map((n) => changedMap.get(n.id) ?? n));
              setDriveDirtyTick((t) => t + 1);
              await dbStore.saveNodesBatch(changed);
              broadcastCurrentBoard(updated);
            }}
            onChangeSelectedFillColor={async (hex) => {
              const targets = boardNodes.filter((n) => selectedNodeIds.has(n.id) && !n.locked);
              if (targets.length === 0) return;
              pushUndo();
              const targetIds = new Set(targets.map((n) => n.id));
              const updated = boardNodes.map((n) =>
                targetIds.has(n.id) ? { ...n, fillHex: hex, updatedAt: Date.now() } : n,
              );
              const changed = updated.filter((n) => targetIds.has(n.id));
              const changedMap = new Map(changed.map((n) => [n.id, n]));
              setActiveNodes(updated);
              setAllNodes((prev) => prev.map((n) => changedMap.get(n.id) ?? n));
              setDriveDirtyTick((t) => t + 1);
              await dbStore.saveNodesBatch(changed);
              broadcastCurrentBoard(updated);
            }}
            onChangeSelectedBorderColor={async (hex) => {
              const targets = boardNodes.filter((n) => selectedNodeIds.has(n.id) && !n.locked);
              if (targets.length === 0) return;
              pushUndo();
              const targetIds = new Set(targets.map((n) => n.id));
              const updated = boardNodes.map((n) =>
                targetIds.has(n.id) ? { ...n, borderColorHex: hex, colorHex: hex, updatedAt: Date.now() } : n,
              );
              const changed = updated.filter((n) => targetIds.has(n.id));
              const changedMap = new Map(changed.map((n) => [n.id, n]));
              setActiveNodes(updated);
              setAllNodes((prev) => prev.map((n) => changedMap.get(n.id) ?? n));
              setDriveDirtyTick((t) => t + 1);
              await dbStore.saveNodesBatch(changed);
              broadcastCurrentBoard(updated);
            }}
            onAdjustSelectedFontSize={handleAdjustSelectedFontSize}
            onToggleSelectedBold={handleToggleSelectedBold}
            onReplaceNodeImage={(nodeId) => {
              replaceTargetNodeIdRef.current = nodeId;
              replaceImageInputRef.current?.click();
            }}
            onRefreshLinkNode={(nodeId) => void handleRefreshLinkNode(nodeId)}
          />

          {toast && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 rounded-full border border-[#FA7811] bg-[#282C33] text-white px-4 py-1.5 text-xs font-medium shadow-xl">
              {toast}
            </div>
          )}
        </div>

        {/* Collapsible Backlinks Side Panel */}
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
      </div>

      {/* Bottom Full-Width Bar: Page Tabs (left) + Undo/Redo + All Zoom Controls + Join ID + Help (right) */}
      {!presentationActive && (
        <footer className={`relative z-30 h-9 border-t px-3 flex items-center justify-between text-xs shrink-0 ${darkTheme ? 'bg-[#18191D] border-[#3F424B]' : 'bg-white border-[#DFE3E8]'}`}>
          <div className="flex items-center gap-1 min-w-0">
            <div className="flex items-center gap-1 overflow-x-auto">
              {documentPages.map((pg, idx) => {
                const active = pg.id === activeBoardId;
                const displayName = idx === 0 && pg.title === rootDocument?.title ? 'Page 1' : pg.title;
                return editingPageId === pg.id ? (
                  <input
                    key={pg.id}
                    autoFocus
                    value={pageTitleDraft}
                    onChange={(e) => setPageTitleDraft(e.target.value)}
                    onBlur={async () => {
                      if (cancelPageEditRef.current) {
                        cancelPageEditRef.current = false;
                        return;
                      }
                      const clean = pageTitleDraft.trim();
                      if (clean && clean !== pg.title) {
                        const u = { ...pg, title: clean, updatedAt: Date.now() };
                        await dbStore.saveBoard(u);
                        setAllBoards((prev) => prev.map((b) => (b.id === u.id ? u : b)));
                      }
                      setEditingPageId(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                      if (e.key === 'Escape') {
                        e.preventDefault();
                        cancelPageEditRef.current = true;
                        setEditingPageId(null);
                      }
                    }}
                    className="w-24 px-2 py-0.5 rounded border border-[#2888FA] bg-transparent text-xs font-semibold outline-none"
                  />
                ) : (
                  <div
                    key={pg.id}
                    className={`group/page flex items-center gap-1 px-2.5 py-1 rounded-t border-t-2 font-medium shrink-0 ${
                      active ? 'border-[#FA7811] font-bold bg-[#FA7811]/10' : 'border-transparent opacity-70 hover:opacity-100'
                    }`}
                  >
                    <button
                      onClick={() => void openDocument(pg.id)}
                      onDoubleClick={() => {
                        cancelPageEditRef.current = false;
                        setPageTitleDraft(displayName);
                        setEditingPageId(pg.id);
                      }}
                      title="Click to switch · Double-click to rename page"
                      className="truncate max-w-[120px]"
                    >
                      {displayName}
                    </button>
                    {idx > 0 && documentPages.length > 1 && (
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
                          await dbStore.deleteBoard(pg.id);
                          setOpenDocTabIds((prev) => prev.filter((id) => id !== pg.id));
                          tabCacheRef.current.delete(pg.id);
                          setAllBoards((prev) => prev.filter((b) => b.id !== pg.id));
                          if (active) {
                            const fallback = documentPages[idx - 1] ?? documentPages[0];
                            if (fallback && fallback.id !== pg.id) {
                              await openDocument(fallback.id, { boardOverride: fallback });
                            }
                          }
                        }}
                        className="opacity-0 group-hover/page:opacity-80 hover:opacity-100 p-0.5 rounded hover:bg-black/10"
                        title="Delete page"
                        aria-label={`Delete ${displayName}`}
                      >
                        <X className="w-2.5 h-2.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
            <ToolTooltip label="Add Page" shortcut="Alt+P" align="start">
              <button
                onClick={() => void handleCreateNewPage()}
                className="p-1 rounded hover:bg-slate-500/15 shrink-0"
                aria-label="Add Page (Alt+P)"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </ToolTooltip>
          </div>

          <div className="flex items-center gap-1.5 text-[11px] shrink-0">
            <ToolTooltip label="Undo" shortcut="Ctrl+Z">
              <button
                onClick={() => void handleUndo()}
                disabled={!canUndo}
                className="p-1 rounded hover:bg-slate-500/15 disabled:opacity-30"
                aria-label="Undo (Ctrl+Z)"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
            </ToolTooltip>
            <ToolTooltip label="Redo" shortcut="Ctrl+Y">
              <button
                onClick={() => void handleRedo()}
                disabled={!canRedo}
                className="p-1 rounded hover:bg-slate-500/15 disabled:opacity-30"
                aria-label="Redo (Ctrl+Y)"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>
            </ToolTooltip>

            <div className="w-px h-4 bg-slate-400/30 mx-0.5" />

            {/* Zoom Controls Inside Bottom Bar */}
            <ToolTooltip label="Zoom Out" shortcut="-">
              <button
                onClick={() => handleZoomStep(0.85)}
                className="p-1 rounded hover:bg-slate-500/15"
                aria-label="Zoom Out"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
            </ToolTooltip>
            <ToolTooltip label="Reset Zoom (100%)" shortcut="0">
              <button
                onClick={handleResetZoom}
                data-atlas-zoom-label
                className="px-1.5 py-0.5 rounded hover:bg-slate-500/15 font-semibold"
              >
                {Math.round(zoom * 100)}%
              </button>
            </ToolTooltip>
            <ToolTooltip label="Zoom In" shortcut="+">
              <button
                onClick={() => handleZoomStep(1.18)}
                className="p-1 rounded hover:bg-slate-500/15"
                aria-label="Zoom In"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </ToolTooltip>
            <ToolTooltip label="Fit to Screen" shortcut="1 / Shift+1">
              <button
                onClick={fitToScreen}
                className="p-1 rounded hover:bg-slate-500/15"
                aria-label="Fit to Screen"
              >
                <Maximize className="w-3.5 h-3.5" />
              </button>
            </ToolTooltip>

            <div className="w-px h-4 bg-slate-400/30 mx-0.5 hidden sm:block" />
            <ToolTooltip label="Keyboard Shortcuts" shortcut="?" align="end">
              <button
                onClick={() => setShowHelpModal(true)}
                className="p-1 rounded-full hover:bg-slate-500/15 opacity-75 hover:opacity-100"
                aria-label="Keyboard Shortcuts"
              >
                <HelpCircle className="w-3.5 h-3.5" />
              </button>
            </ToolTooltip>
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
          onChangePermission={async (permission) => {
            const u = { ...rootDocument, shared: true, sharePermission: permission, updatedAt: Date.now() };
            await dbStore.saveBoard(u);
            setAllBoards((p) => p.map((b) => (b.id === u.id ? u : b)));
          }}
          onGenerateShareUrl={(permission) => buildShareUrlForBoard(rootDocument, permission)}
          onSaveToDrive={async () => {
            await syncSingleBoardToDrive(rootDocument);
          }}
          onClose={() => setShowShareDialog(false)}
        />
      )}

      {/* Board Notes Slide-Out Sheet (Miro Notes) */}
      {showBoardNotes && activeBoard && (
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className={`fixed right-4 top-24 z-40 w-80 rounded-2xl border shadow-2xl p-4 flex flex-col gap-3 ${
            darkTheme ? 'bg-[#18191D] text-slate-100 border-[#3F424B]' : 'bg-white text-[#282C33] border-[#DFE3E8]'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="font-bold text-sm flex items-center gap-1.5">
              <FileText className="w-4 h-4 text-[#635DFF]" /> Board Notes
            </span>
            <button onClick={() => setShowBoardNotes(false)} aria-label="Close Board Notes">
              <X className="w-4 h-4 text-[#6B7280]" />
            </button>
          </div>
          <textarea
            rows={8}
            value={boardNotesDraft}
            onChange={(e) => setBoardNotesDraft(e.target.value)}
            placeholder="Write meeting agenda, facilitation notes, or action items..."
            className={`w-full rounded-xl border p-2.5 text-xs outline-none focus:border-[#635DFF] resize-none ${
              darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-[#CED4DB] text-[#282C33]'
            }`}
          />
          <button
            onClick={async () => {
              const latestBoard = allBoardsRef.current.find((b) => b.id === activeBoard.id) ?? activeBoard;
              const u = { ...latestBoard, boardNotes: boardNotesDraft, updatedAt: Date.now() };
              await dbStore.saveBoard(u);
              setAllBoards((p) => p.map((b) => (b.id === u.id ? u : b)));
              setDriveDirtyTick((t) => t + 1);
              showToast('Board notes saved');
            }}
            className="py-1.5 rounded-lg bg-[#282C33] text-white text-xs font-semibold hover:bg-[#1a1d22]"
          >
            Save Notes
          </button>
        </div>
      )}

      {/* Board Settings Modal (Real Board Settings Only — Zero Cloud / API Keys) */}
      {showBoardSettings && (
        <BoardSettingsModal
          gridStyle={gridStyle}
          snapToGrid={snapToGrid}
          darkTheme={darkTheme}
          showRemoteCursors={showRemoteCursors}
          defaultConnectorStyle={defaultConnectorStyle}
          onChangeGridStyle={(g) => {
            setGridStyle(g);
            void dbStore.setPref('gridStyle', g);
          }}
          onToggleSnapToGrid={() => {
            setSnapToGrid((v) => {
              void dbStore.setPref('snapToGrid', !v);
              return !v;
            });
          }}
          onToggleDarkTheme={() => {
            setDarkTheme((v) => {
              void dbStore.setPref('darkTheme', !v);
              return !v;
            });
          }}
          onToggleShowRemoteCursors={() => setShowRemoteCursors((v) => !v)}
          onChangeDefaultConnectorStyle={setDefaultConnectorStyle}
          onClose={() => setShowBoardSettings(false)}
        />
      )}

      {/* Keyboard Shortcuts Help Modal */}
      {showHelpModal && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={() => setShowHelpModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white text-[#282C33] rounded-2xl max-w-4xl w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden text-xs">
            <div className="flex justify-between items-center px-6 py-4 border-b border-[#DFE3E8]">
              <div>
                <h3 className="font-bold text-base">AtlasBoard Keyboard Shortcuts &amp; Controls</h3>
                <p className="text-[11px] text-[#6B7280] mt-0.5">
                  Hover over any tool in the workspace to see its shortcut · Left-click selects &amp; draws marquee · Right-click drag moves the board
                </p>
              </div>
              <button onClick={() => setShowHelpModal(false)} className="p-1.5 rounded-lg hover:bg-[#F2F3F5]">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-6 overflow-y-auto grid grid-cols-1 md:grid-cols-2 gap-6">
              {SHORTCUT_GROUPS.map((group) => (
                <div key={group.title} className="space-y-2">
                  <h4 className="font-bold text-[11px] uppercase tracking-wider text-[#FA7811]">
                    {group.title}
                  </h4>
                  <div className="divide-y divide-[#F2F3F5] border border-[#DFE3E8] rounded-xl overflow-hidden">
                    {group.items.map((item) => (
                      <div key={`${group.title}-${item.keys}`} className="flex items-center justify-between gap-3 px-3 py-1.5 bg-white">
                        <span className="text-[#374151]">{item.label}</span>
                        <kbd className="shrink-0 px-1.5 py-0.5 bg-[#FAFBFC] border border-[#DFE3E8] rounded font-mono text-[10px] font-semibold text-[#18191D]">
                          {item.keys}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Modals */}
      {editingNodeId && activeNodes.find((n) => n.id === editingNodeId) && (
        <NodeEditorModal
          node={activeNodes.find((n) => n.id === editingNodeId)!}
          darkTheme={darkTheme}
          onSave={async (u) => {
            pushUndo();
            const next = activeNodes.map((n) => (n.id === u.id ? u : n));
            setActiveNodes(next);
            setAllNodes((prev) => prev.map((n) => (n.id === u.id ? u : n)));
            setDriveDirtyTick((t) => t + 1);
            await dbStore.saveNode(u);
            broadcastCurrentBoard(next);
          }}
          onClose={() => setEditingNodeId(null)}
        />
      )}

      {fullscreenPdfNodeId && activeNodes.find((n) => n.id === fullscreenPdfNodeId) && (
        <FullscreenPdfModal
          node={activeNodes.find((n) => n.id === fullscreenPdfNodeId)!}
          darkTheme={darkTheme}
          onUpdatePage={async (page) => {
            const cur = activeNodes.find((n) => n.id === fullscreenPdfNodeId);
            if (!cur) return;
            const u = { ...cur, pdfPage: page, updatedAt: Date.now() };
            setActiveNodes((prev) => prev.map((n) => (n.id === u.id ? u : n)));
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

      {linkPickerNodeId && activeNodes.find((n) => n.id === linkPickerNodeId) && (
        <LinkPickerModal
          sourceNode={activeNodes.find((n) => n.id === linkPickerNodeId)!}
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
            await openDocument(u.id, { boardOverride: u });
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
      {driveManagerModalElement}
    </div>
  );
}
