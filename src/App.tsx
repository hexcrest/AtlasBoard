import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BoxSelect,
  BrainCircuit,
  Code2,
  ClipboardPaste,
  Eraser,
  FileText,
  FolderPlus,
  Hand,
  Highlighter,
  History,
  ImagePlus,
  LayoutGrid,
  Link2,
  Mic,
  Moon,
  MousePointer2,
  PenTool,
  Plus,
  Presentation,
  Redo2,
  Search,
  Share2,
  Shapes,
  Sparkles,
  Square,
  StickyNote,
  Sun,
  Undo2,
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
  CanvasNode,
  CanvasToolMode,
  FreehandStroke,
  NodeLink,
  PortSide,
  ShapeKind,
  SnapshotPayload,
  StrokePoint,
  TransformKind,
  uid,
} from './types';
import { DEFAULT_AI_SETTINGS, dbStore } from './storage/indexedDb';
import { StarterTemplate, createWelcomeBoard } from './utils/templates';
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
import { InfiniteCanvas } from './components/InfiniteCanvas';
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

export function App() {
  const [ready, setReady] = useState(false);
  const [darkTheme, setDarkTheme] = useState(true);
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
  const [penColor, setPenColor] = useState('#38BDF8');
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(new Set());
  const [selectedConnectorId, setSelectedConnectorId] = useState<string | null>(null);
  const [spotlightNodeId, setSpotlightNodeId] = useState<string | null>(null);
  const [isSpacePressed, setIsSpacePressed] = useState(false);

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
  const [showShapeMenu, setShowShapeMenu] = useState(false);
  const [renamingBoardId, setRenamingBoardId] = useState<string | null>(null);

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

  // Undo/Redo per board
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

  // Bootstrap from IndexedDB
  useEffect(() => {
    (async () => {
      let boards = await dbStore.getAllBoards();
      let nodes = await dbStore.getAllNodes();
      let conns = await dbStore.getAllConnectors();
      let strokes = await dbStore.getAllStrokes();
      const links = await dbStore.getAllLinks();
      const snaps = await dbStore.getAllSnapshots();
      const savedTheme = await dbStore.getPref<boolean>('darkTheme');
      const savedAi = await dbStore.getPref<AiSettings>('aiSettings');

      if (boards.length === 0) {
        const now = Date.now();
        const b: Board = {
          id: uid(),
          title: 'Main Workspace',
          parentBoardId: null,
          parentNodeId: null,
          viewportX: 0,
          viewportY: 0,
          viewportZoom: 1,
          createdAt: now,
          updatedAt: now,
        };
        const welcome = createWelcomeBoard(b.id, now);
        await dbStore.saveBoard(b);
        await dbStore.replaceBoardContent(b.id, welcome.nodes, welcome.connectors, welcome.strokes);
        boards = [b];
        nodes = welcome.nodes;
        conns = welcome.connectors;
        strokes = welcome.strokes;
      }

      if (savedTheme !== undefined) setDarkTheme(savedTheme);
      if (savedAi) setAiSettings(savedAi);

      boards.sort((a, b) => a.createdAt - b.createdAt);
      setAllBoards(boards);
      setAllNodes(nodes);
      setAllConnectors(conns);
      setAllStrokes(strokes);
      setNodeLinks(links);
      setAllSnapshots(snaps);

      const first = boards.find((b) => !b.parentBoardId) ?? boards[0];
      setActiveBoardId(first.id);
      setPan({ x: first.viewportX, y: first.viewportY });
      setZoom(first.viewportZoom || 1);
      setReady(true);
    })();
  }, []);

  const activeBoard = useMemo(() => allBoards.find((b) => b.id === activeBoardId) ?? null, [allBoards, activeBoardId]);
  const topLevelBoards = useMemo(() => allBoards.filter((b) => !b.parentBoardId), [allBoards]);
  const boardNodes = useMemo(() => allNodes.filter((n) => n.boardId === activeBoardId), [allNodes, activeBoardId]);
  const boardConnectors = useMemo(() => allConnectors.filter((c) => c.boardId === activeBoardId), [allConnectors, activeBoardId]);
  const boardStrokes = useMemo(() => allStrokes.filter((s) => s.boardId === activeBoardId), [allStrokes, activeBoardId]);
  const boardSnapshots = useMemo(
    () => allSnapshots.filter((s) => s.boardId === activeBoardId).sort((a, b) => b.createdAt - a.createdAt),
    [allSnapshots, activeBoardId]
  );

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

  const applyBoardPayload = useCallback(
    async (boardId: string, payload: SnapshotPayload) => {
      await dbStore.replaceBoardContent(boardId, payload.nodes, payload.connectors, payload.strokes);
      setAllNodes((prev) => [...prev.filter((n) => n.boardId !== boardId), ...payload.nodes]);
      setAllConnectors((prev) => [...prev.filter((c) => c.boardId !== boardId), ...payload.connectors]);
      setAllStrokes((prev) => [...prev.filter((s) => s.boardId !== boardId), ...payload.strokes]);
    },
    []
  );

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
      const updated = { ...activeBoard, viewportX: nextPan.x, viewportY: nextPan.y, viewportZoom: nextZoom, updatedAt: Date.now() };
      setAllBoards((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      await dbStore.saveBoard(updated);
    },
    [activeBoard, pan, zoom]
  );

  const focusOnNode = useCallback(
    (node: CanvasNode, targetZoom = 1) => {
      const vw = window.innerWidth - (showBacklinks ? 304 : 0) - (showAiChat ? 320 : 0);
      const vh = window.innerHeight - 96;
      const nz = Math.min(2, Math.max(0.25, targetZoom));
      const nx = vw / 2 - (node.x + node.width / 2) * nz;
      const ny = vh / 2 - (node.y + node.height / 2) * nz;
      setZoom(nz);
      setPan({ x: nx, y: ny });
      void commitViewport({ x: nx, y: ny }, nz);
    },
    [showBacklinks, showAiChat, commitViewport]
  );

  const openBoard = useCallback(
    (boardId: string, focusNodeId?: string) => {
      void commitViewport();
      const b = allBoards.find((x) => x.id === boardId);
      if (!b) return;
      setActiveBoardId(b.id);
      setSelectedNodeIds(new Set());
      setSelectedConnectorId(null);
      setSpotlightNodeId(null);
      setEditingNodeId(null);
      setPan({ x: b.viewportX, y: b.viewportY });
      setZoom(b.viewportZoom || 1);
      if (focusNodeId) {
        const target = allNodes.find((n) => n.id === focusNodeId);
        if (target) {
          setSelectedNodeIds(new Set([target.id]));
          setTimeout(() => focusOnNode(target, 1.0), 30);
        }
      }
    },
    [allBoards, allNodes, commitViewport, focusOnNode]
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
    const vw = window.innerWidth - 100;
    const vh = window.innerHeight - 140;
    const nz = Math.min(1.4, Math.max(0.05, Math.min(vw / Math.max(200, maxX - minX), vh / Math.max(200, maxY - minY))));
    const nx = vw / 2 - ((minX + maxX) / 2) * nz + 40;
    const ny = vh / 2 - ((minY + maxY) / 2) * nz;
    setZoom(nz);
    setPan({ x: nx, y: ny });
    void commitViewport({ x: nx, y: ny }, nz);
  }, [boardNodes, commitViewport]);

  const viewportCenterWorld = useCallback(() => {
    const vw = window.innerWidth / 2;
    const vh = window.innerHeight / 2;
    return { x: (vw - pan.x) / zoom, y: (vh - pan.y) / zoom };
  }, [pan, zoom]);

  const addNode = useCallback(
    async (partial: Partial<CanvasNode> & { type: CanvasNode['type'] }) => {
      pushUndo();
      const c = viewportCenterWorld();
      const now = Date.now();
      const w = partial.width ?? 270;
      const h = partial.height ?? 175;
      const node: CanvasNode = {
        id: uid(),
        boardId: activeBoardId,
        title: 'New Note',
        content: '',
        x: Math.round((partial.x ?? c.x - w / 2) / 20) * 20,
        y: Math.round((partial.y ?? c.y - h / 2) / 20) * 20,
        width: w,
        height: h,
        colorHex: '#F59E0B',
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
        zIndex: (boardNodes.reduce((m, n) => Math.max(m, n.zIndex), 0)) + 1,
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
            colorHex: '#38BDF8',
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
      showToast('Use Ctrl+V directly on the canvas to paste clipboard images');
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
        showToast('Select at least 2 cards to transform');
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
          // Graceful fallback to deterministic offline transform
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
        showToast(`Transformed ${res.updatedNodes.length} cards`);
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

  // Global keyboard shortcuts + Ctrl+V clipboard paste
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' && !(e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement)) {
        setIsSpacePressed(true);
      }
      const inInput = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      const modalOpen = Boolean(
        editingNodeId || showSearch || showTemplates || showSnapshots || showExport || showAiSettings || fullscreenPdfNodeId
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
    editingNodeId,
    showSearch,
    showTemplates,
    showSnapshots,
    showExport,
    showAiSettings,
    fullscreenPdfNodeId,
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
      <div className="w-full h-full bg-[#1E1F22] text-slate-200 flex items-center justify-center text-sm font-semibold">
        Loading AtlasBoard...
      </div>
    );
  }

  const aiActive = aiSettings.mode !== 'DISABLED';
  const canUndo = (undoMapRef.current.get(activeBoardId)?.length ?? 0) > 0 && undoTick >= 0;
  const canRedo = (redoMapRef.current.get(activeBoardId)?.length ?? 0) > 0 && undoTick >= 0;

  return (
    <div className={`w-full h-full flex flex-col overflow-hidden ${darkTheme ? 'bg-[#1E1F22] text-slate-100' : 'bg-[#F4F6FA] text-slate-900'}`}>
      {/* Hidden File Pickers */}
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

      {/* Top Browser-Style Tabs + Toolbar */}
      {!presentationActive && (
        <header className={`border-b shrink-0 ${darkTheme ? 'bg-[#18191D] border-[#3F424B]' : 'bg-white border-slate-200'}`}>
          <div className="flex items-center gap-1.5 px-3 py-1.5 overflow-x-auto border-b border-slate-600/20">
            <div className="flex items-center gap-1.5 mr-2 shrink-0">
              <img src="/atlasboard.png" alt="AtlasBoard" className="w-5 h-5 rounded" />
              <span className="font-extrabold text-sm text-sky-400">AtlasBoard</span>
            </div>

            {topLevelBoards.map((b) => {
              const active = activeBoardId === b.id || breadcrumbs[0]?.id === b.id;
              return (
                <div
                  key={b.id}
                  onClick={() => openBoard(b.id)}
                  onDoubleClick={() => setRenamingBoardId(b.id)}
                  className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs cursor-pointer shrink-0 border ${
                    active
                      ? darkTheme
                        ? 'bg-[#2B2D31] border-sky-400/60 font-semibold'
                        : 'bg-slate-100 border-blue-500 font-semibold'
                      : 'border-transparent opacity-70 hover:opacity-100'
                  }`}
                >
                  <span>{b.title}</span>
                  {topLevelBoards.length > 1 && (
                    <button
                      onClick={async (e) => {
                        e.stopPropagation();
                        await dbStore.deleteBoard(b.id);
                        const rem = allBoards.filter((x) => x.id !== b.id);
                        setAllBoards(rem);
                        if (activeBoardId === b.id && rem[0]) openBoard(rem[0].id);
                      }}
                      className="opacity-60 hover:opacity-100"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  )}
                </div>
              );
            })}

            <button
              onClick={async () => {
                const now = Date.now();
                const nb: Board = {
                  id: uid(),
                  title: `Board ${topLevelBoards.length + 1}`,
                  parentBoardId: null,
                  parentNodeId: null,
                  viewportX: 0,
                  viewportY: 0,
                  viewportZoom: 1,
                  createdAt: now,
                  updatedAt: now,
                };
                await dbStore.saveBoard(nb);
                setAllBoards((prev) => [...prev, nb]);
                setActiveBoardId(nb.id);
                setPan({ x: 0, y: 0 });
                setZoom(1);
              }}
              className="p-1 rounded-lg hover:bg-slate-500/20"
              title="New Board Tab"
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center gap-1 px-3 py-1.5 overflow-x-auto text-xs">
            <button onClick={() => void handleUndo()} disabled={!canUndo} className="p-1.5 rounded-lg hover:bg-slate-500/20 disabled:opacity-30" title="Undo (Ctrl+Z)">
              <Undo2 className="w-4 h-4" />
            </button>
            <button onClick={() => void handleRedo()} disabled={!canRedo} className="p-1.5 rounded-lg hover:bg-slate-500/20 disabled:opacity-30" title="Redo (Ctrl+Y)">
              <Redo2 className="w-4 h-4" />
            </button>

            <div className="w-px h-5 bg-slate-600/30 mx-1" />

            {(['CANVAS', 'KANBAN', 'TABLE'] as BoardViewMode[]).map((vm) => (
              <button
                key={vm}
                onClick={() => setViewMode(vm)}
                className={`px-2.5 py-1 rounded-lg font-medium ${
                  viewMode === vm ? 'bg-sky-500 text-slate-950 font-bold' : 'hover:bg-slate-500/20'
                }`}
              >
                {vm[0] + vm.slice(1).toLowerCase()}
              </button>
            ))}

            <div className="w-px h-5 bg-slate-600/30 mx-1" />

            <button onClick={() => setShowSearch(true)} className="p-1.5 rounded-lg hover:bg-slate-500/20" title="Search (Ctrl+F)">
              <Search className="w-4 h-4" />
            </button>
            <button
              onClick={() => {
                const ordered = [...boardNodes].sort(
                  (a, b) => (a.slideOrder ?? 9999) - (b.slideOrder ?? 9999) || a.y - b.y || a.x - b.x
                );
                if (ordered.length === 0) return;
                setPresentationSlideIds(ordered.map((n) => n.id));
                setPresentationIndex(0);
                setPresentationActive(true);
                focusOnNode(ordered[0], 1.15);
              }}
              className="p-1.5 rounded-lg hover:bg-slate-500/20"
              title="Presentation Mode"
            >
              <Presentation className="w-4 h-4" />
            </button>
            <button onClick={() => setShowTemplates(true)} className="p-1.5 rounded-lg hover:bg-slate-500/20" title="Templates">
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button onClick={() => setShowSnapshots(true)} className="p-1.5 rounded-lg hover:bg-slate-500/20" title="Version Snapshots">
              <History className="w-4 h-4" />
            </button>
            <button
              onClick={() => setShowBacklinks((v) => !v)}
              className={`p-1.5 rounded-lg hover:bg-slate-500/20 ${showBacklinks ? 'text-sky-400' : ''}`}
              title="Backlinks"
            >
              <Link2 className="w-4 h-4" />
            </button>
            <button onClick={() => setShowExport(true)} className="p-1.5 rounded-lg hover:bg-slate-500/20" title="Backup & Export">
              <Share2 className="w-4 h-4" />
            </button>
            <button
              onClick={async () => {
                const next = !darkTheme;
                setDarkTheme(next);
                await dbStore.setPref('darkTheme', next);
              }}
              className="p-1.5 rounded-lg hover:bg-slate-500/20"
              title="Toggle Light / Dark Grid"
            >
              {darkTheme ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <div className="ml-auto flex items-center gap-2">
              {aiActive && (
                <button
                  onClick={() => setShowAiChat((v) => !v)}
                  className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-semibold flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Ask Board
                </button>
              )}
              <button
                onClick={() => setShowAiSettings(true)}
                className="px-2.5 py-1 rounded-lg border border-slate-600/40 hover:border-sky-400 flex items-center gap-1.5 font-semibold"
              >
                <BrainCircuit className="w-3.5 h-3.5 text-sky-400" />
                {aiSettings.mode === 'DISABLED'
                  ? 'AI: Offline'
                  : aiSettings.mode === 'ON_DEVICE'
                    ? 'AI: WebGPU'
                    : aiSettings.mode === 'LOCAL_SERVER'
                      ? 'AI: Server'
                      : 'AI: BYO Key'}
              </button>
            </div>
          </div>

          {breadcrumbs.length > 1 && (
            <div className="flex items-center gap-1.5 px-3 py-1 text-xs border-t border-slate-600/20">
              <span className="opacity-60">Sub-board:</span>
              {breadcrumbs.map((b, i) => (
                <React.Fragment key={b.id}>
                  {i > 0 && <span className="opacity-50">/</span>}
                  <button
                    onClick={() => openBoard(b.id)}
                    className={i === breadcrumbs.length - 1 ? 'font-bold' : 'text-sky-400 hover:underline'}
                  >
                    {b.title}
                  </button>
                </React.Fragment>
              ))}
            </div>
          )}
        </header>
      )}

      {/* Workspace Body */}
      <div className="flex-1 min-h-0 flex relative">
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
                  style: 'BEZIER',
                  colorHex: from?.colorHex ?? '#38BDF8',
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
                  openBoard(frameNode.subBoardId);
                  return;
                }
                const now = Date.now();
                const sub: Board = {
                  id: uid(),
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
              }}
              onOpenPdfFullscreen={setFullscreenPdfNodeId}
              onSpotlightToggle={(id) => setSpotlightNodeId((cur) => (cur === id ? null : id))}
              onOpenLinkPicker={setLinkPickerNodeId}
              onDuplicateSelected={async () => {
                const sel = boardNodes.filter((n) => selectedNodeIds.has(n.id));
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
                setAllNodes((prev) => [...prev, ...copies]);
                setSelectedNodeIds(new Set(copies.map((c) => c.id)));
                await Promise.all(copies.map((c) => dbStore.saveNode(c)));
              }}
              onAlignSelected={async () => {
                const sel = boardNodes.filter((n) => selectedNodeIds.has(n.id)).sort((a, b) => a.x - b.x);
                if (sel.length < 2) return;
                pushUndo();
                const avgY = Math.round((sel.reduce((s, n) => s + n.y, 0) / sel.length) / 20) * 20;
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
                    'Synthesize the selected whiteboard cards into a concise summary with bullet takeaways.',
                    buildNodesContext(activeBoard, sel.length ? sel : boardNodes)
                  );
                  const anchor = sel[0];
                  const card = await addNode({
                    type: 'NOTE',
                    title: 'AI Summary',
                    content: summary,
                    colorHex: '#10B981',
                    x: anchor ? anchor.x + anchor.width + 140 : undefined,
                    y: anchor ? anchor.y : undefined,
                  });
                  for (const s of sel.slice(0, 3)) {
                    const conn: BoardConnector = {
                      id: uid(),
                      boardId: activeBoardId,
                      fromNodeId: s.id,
                      toNodeId: card.id,
                      fromPort: 'RIGHT',
                      toPort: 'LEFT',
                      label: '',
                      style: 'BEZIER',
                      colorHex: '#10B981',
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
              onAiExpand={async (node) => {
                setAiBusy(true);
                try {
                  const ideas = await requestExpandIdeas(aiSettings, node);
                  if (ideas.length === 0) {
                    showToast('No sub-ideas returned');
                    return;
                  }
                  pushUndo();
                  const startY = node.y - ((ideas.length - 1) * 90);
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
                      style: 'BEZIER',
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
                    ? `Refactor this ${node.codeLanguage} snippet for clarity and robustness. Return only improved code.`
                    : `Explain clearly what this ${node.codeLanguage} snippet does, edge cases, and complexity.`;
                  const out = await collectAiCompletion(aiSettings, task, node.content);
                  const created = await addNode({
                    type: refactor ? 'CODE' : 'NOTE',
                    title: refactor ? `${node.title} (Refactored)` : `Explanation: ${node.title}`,
                    content: out,
                    codeLanguage: node.codeLanguage,
                    colorHex: refactor ? '#8B5CF6' : '#38BDF8',
                    x: node.x + node.width + 120,
                    y: node.y,
                    width: 310,
                    height: 190,
                  });
                  const conn: BoardConnector = {
                    id: uid(),
                    boardId: activeBoardId,
                    fromNodeId: node.id,
                    toNodeId: created.id,
                    fromPort: 'RIGHT',
                    toPort: 'LEFT',
                    label: refactor ? 'Refactored' : 'Explains',
                    style: 'BEZIER',
                    colorHex: '#38BDF8',
                    hasArrowHead: true,
                  };
                  setAllConnectors((prev) => [...prev, conn]);
                  await dbStore.saveConnector(conn);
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

          {/* Left Creation Dock */}
          {viewMode === 'CANVAS' && !presentationActive && (
            <div
              className={`absolute left-3 top-1/2 -translate-y-1/2 z-30 rounded-2xl border p-1.5 shadow-2xl backdrop-blur-md flex flex-col items-center gap-1 max-h-[82vh] overflow-y-auto ${
                darkTheme ? 'bg-[#18191D]/92 border-[#3F424B]' : 'bg-white/95 border-slate-200'
              }`}
            >
              {[
                { mode: 'SELECT' as CanvasToolMode, icon: MousePointer2, label: 'Select / Pan' },
                { mode: 'PAN' as CanvasToolMode, icon: Hand, label: 'Pan (Space+Drag)' },
                { mode: 'BOX_SELECT' as CanvasToolMode, icon: BoxSelect, label: 'Box Multi-Select' },
                { mode: 'PEN' as CanvasToolMode, icon: PenTool, label: 'Freehand Pen' },
                { mode: 'HIGHLIGHTER' as CanvasToolMode, icon: Highlighter, label: 'Highlighter' },
              ].map((t) => (
                <button
                  key={t.mode}
                  onClick={() => setToolMode(t.mode)}
                  title={t.label}
                  className={`p-2 rounded-xl transition-colors ${
                    toolMode === t.mode ? 'bg-sky-500/25 text-sky-400' : 'hover:bg-slate-500/20'
                  }`}
                >
                  <t.icon className="w-4 h-4" />
                </button>
              ))}

              {(toolMode === 'PEN' || toolMode === 'HIGHLIGHTER') && (
                <div className="flex flex-col items-center gap-1.5 py-1 border-y border-slate-600/30">
                  {CARD_PALETTE.slice(0, 4).map((c) => (
                    <button
                      key={c.hex}
                      onClick={() => setPenColor(c.hex)}
                      style={{ backgroundColor: c.hex }}
                      className={`w-4 h-4 rounded-full border ${penColor === c.hex ? 'border-white scale-125' : 'border-transparent'}`}
                    />
                  ))}
                  {boardStrokes.length > 0 && (
                    <button
                      onClick={async () => {
                        pushUndo();
                        await applyBoardPayload(activeBoardId, { nodes: boardNodes, connectors: boardConnectors, strokes: [] });
                      }}
                      title="Clear Ink"
                      className="p-1 text-rose-400 hover:bg-rose-500/20 rounded"
                    >
                      <Eraser className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              )}

              <hr className="w-6 border-slate-600/30 my-0.5" />

              <button
                onClick={() => void addNode({ type: 'NOTE', title: 'New Note', content: 'Double-click to edit Markdown, checklists, or tags.' })}
                title="Add Note Card"
                className="p-2 rounded-xl hover:bg-slate-500/20"
              >
                <StickyNote className="w-4 h-4 text-amber-400" />
              </button>
              <button
                onClick={() =>
                  void addNode({
                    type: 'CODE',
                    title: 'Code Snippet',
                    content: 'function hello(name: string) {\n  return `Hello, ${name}`;\n}',
                    colorHex: '#8B5CF6',
                    width: 320,
                    height: 190,
                  })
                }
                title="Add Code Card"
                className="p-2 rounded-xl hover:bg-slate-500/20"
              >
                <Code2 className="w-4 h-4 text-violet-400" />
              </button>
              <button onClick={() => imageInputRef.current?.click()} title="Add Image" className="p-2 rounded-xl hover:bg-slate-500/20">
                <ImagePlus className="w-4 h-4 text-sky-400" />
              </button>
              <button onClick={() => void handlePasteClipboardImage()} title="Paste Image" className="p-2 rounded-xl hover:bg-slate-500/20">
                <ClipboardPaste className="w-4 h-4" />
              </button>
              <button onClick={() => pdfInputRef.current?.click()} title="Add PDF Card" className="p-2 rounded-xl hover:bg-slate-500/20">
                <FileText className="w-4 h-4 text-rose-400" />
              </button>
              <button
                onClick={() => void toggleVoiceRecording()}
                title={isRecordingVoice ? 'Stop Recording' : 'Record Voice Memo'}
                className={`p-2 rounded-xl ${isRecordingVoice ? 'bg-rose-500/30 text-rose-400 animate-pulse' : 'hover:bg-slate-500/20'}`}
              >
                <Mic className="w-4 h-4" />
              </button>

              <div className="relative">
                <button
                  onClick={() => setShowShapeMenu((v) => !v)}
                  title="Shapes & Sub-Board Frame"
                  className="p-2 rounded-xl hover:bg-slate-500/20"
                >
                  <Shapes className="w-4 h-4 text-emerald-400" />
                </button>
                {showShapeMenu && (
                  <div
                    className={`absolute left-12 bottom-0 w-44 rounded-xl border p-1.5 shadow-2xl flex flex-col gap-1 text-xs ${
                      darkTheme ? 'bg-[#23252A] border-[#3F424B]' : 'bg-white border-slate-200'
                    }`}
                  >
                    {(['RECTANGLE', 'DIAMOND', 'CIRCLE', 'FRAME'] as ShapeKind[]).map((sk) => (
                      <button
                        key={sk}
                        onClick={() => {
                          setShowShapeMenu(false);
                          const isFrame = sk === 'FRAME';
                          void addNode({
                            type: isFrame ? 'FRAME' : 'SHAPE',
                            title: isFrame ? 'Sub-Board Folder' : sk[0] + sk.slice(1).toLowerCase(),
                            content: isFrame ? 'Double-click to open nested sub-board' : '',
                            shapeKind: sk,
                            colorHex: isFrame ? '#38BDF8' : '#10B981',
                            width: isFrame ? 280 : 200,
                            height: isFrame ? 175 : 130,
                          });
                        }}
                        className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-sky-500/20 text-left"
                      >
                        {sk === 'FRAME' ? <FolderPlus className="w-3.5 h-3.5" /> : <Square className="w-3.5 h-3.5" />}
                        {sk === 'FRAME' ? 'Sub-Board Frame' : sk[0] + sk.slice(1).toLowerCase()}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Status Toast */}
          {(toast || aiBusy) && (
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-40 rounded-full border border-sky-400/70 bg-[#18191D]/95 text-slate-100 px-4 py-1.5 text-xs font-medium shadow-xl flex items-center gap-2">
              {aiBusy ? 'AI thinking locally...' : toast}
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
            onNavigate={(bId, nId) => openBoard(bId, nId)}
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
                  "You are AtlasBoard's local visual thinking assistant. Ground answers concisely in the provided board cards.",
                  `Board Context:\n${ctx}\n\nQuestion: ${q}`,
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
            onAddNote={(title, body) => void addNode({ type: 'NOTE', title, content: body, colorHex: '#8B5CF6' })}
            onClose={() => setShowAiChat(false)}
          />
        )}
      </div>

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
          onSelectHit={(hit) => openBoard(hit.board.id, hit.node.id)}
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
          onApply={async (spec: StarterTemplate) => {
            const now = Date.now();
            const b: Board = {
              id: uid(),
              title: spec.name,
              parentBoardId: null,
              parentNodeId: null,
              viewportX: 0,
              viewportY: 0,
              viewportZoom: 1,
              createdAt: now,
              updatedAt: now,
            };
            const payload = spec.build(b.id, now);
            await dbStore.saveBoard(b);
            await dbStore.replaceBoardContent(b.id, payload.nodes, payload.connectors, payload.strokes);
            setAllBoards((prev) => [...prev, b]);
            setAllNodes((prev) => [...prev, ...payload.nodes]);
            setAllConnectors((prev) => [...prev, ...payload.connectors]);
            setActiveBoardId(b.id);
            setPan({ x: 0, y: 0 });
            setZoom(1);
          }}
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
            const [b, n, c, s, l] = await Promise.all([
              dbStore.getAllBoards(),
              dbStore.getAllNodes(),
              dbStore.getAllConnectors(),
              dbStore.getAllStrokes(),
              dbStore.getAllLinks(),
            ]);
            setAllBoards(b);
            setAllNodes(n);
            setAllConnectors(c);
            setAllStrokes(s);
            setNodeLinks(l);
            setActiveBoardId(imported.id);
            setPan({ x: 0, y: 0 });
            setZoom(1);
            showToast(`Imported board: ${imported.title}`);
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

      {renamingBoardId && allBoards.find((b) => b.id === renamingBoardId) && (
        <RenameBoardModal
          initialTitle={allBoards.find((b) => b.id === renamingBoardId)!.title}
          darkTheme={darkTheme}
          onSave={async (newTitle) => {
            const cur = allBoards.find((b) => b.id === renamingBoardId);
            if (!cur || !newTitle.trim()) return;
            const u = { ...cur, title: newTitle.trim(), updatedAt: Date.now() };
            setAllBoards((prev) => prev.map((b) => (b.id === u.id ? u : b)));
            await dbStore.saveBoard(u);
            setRenamingBoardId(null);
          }}
          onClose={() => setRenamingBoardId(null)}
        />
      )}
    </div>
  );
}

const RenameBoardModal: React.FC<{
  initialTitle: string;
  darkTheme: boolean;
  onSave: (title: string) => void;
  onClose: () => void;
}> = ({ initialTitle, darkTheme, onSave, onClose }) => {
  const [title, setTitle] = useState(initialTitle);
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-xs rounded-2xl border p-4 shadow-2xl flex flex-col gap-3 ${
          darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <h3 className="font-bold text-sm">Rename Board</h3>
        <input
          autoFocus
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && onSave(title)}
          className="rounded-xl border border-slate-600/40 bg-transparent px-3 py-2 text-xs outline-none"
        />
        <div className="flex justify-end gap-2">
          <button onClick={onClose} className="px-3 py-1 rounded-lg bg-slate-500/20 text-xs">Cancel</button>
          <button onClick={() => onSave(title)} className="px-3 py-1 rounded-lg bg-sky-500 text-slate-950 font-bold text-xs">Save</button>
        </div>
      </div>
    </div>
  );
};
