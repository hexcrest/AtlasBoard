import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ChevronLeft,
  ChevronRight,
  Download,
  FileCode2,
  FileText,
  Image as ImageIcon,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  Board,
  BoardConnector,
  BoardSnapshot,
  CARD_PALETTE,
  CanvasNode,
  ChecklistItem,
  KANBAN_LABELS,
  KanbanStatus,
  NodeLink,
  SearchHit,
  uid,
} from '../types';
import { STARTER_TEMPLATES, StarterTemplate } from '../utils/templates';
import { SUPPORTED_CODE_LANGUAGES } from '../utils/syntaxHighlight';
import { dbStore } from '../storage/indexedDb';
import { renderPdfPageToDataUrl } from '../utils/pdfHelper';

export const KanbanView: React.FC<{
  nodes: CanvasNode[];
  darkTheme: boolean;
  onUpdateNode: (n: CanvasNode) => void;
  onOpenEditor: (id: string) => void;
}> = ({ nodes, darkTheme, onUpdateNode, onOpenEditor }) => {
  const cols: KanbanStatus[] = ['TODO', 'DOING', 'DONE', 'NONE'];
  return (
    <div className={`w-full h-full overflow-x-auto p-4 flex gap-4 ${darkTheme ? 'bg-[#1E1F22]' : 'bg-[#F4F6FA]'}`}>
      {cols.map((status) => {
        const colNodes = nodes.filter((n) => n.kanbanStatus === status);
        return (
          <div
            key={status}
            className={`w-72 shrink-0 rounded-2xl border p-3 flex flex-col gap-2.5 ${
              darkTheme ? 'bg-[#23252A] border-[#3F424B]' : 'bg-white border-slate-200'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm">{KANBAN_LABELS[status]}</span>
              <span className="px-2 py-0.5 rounded-full text-xs bg-sky-500/20 text-sky-400 font-semibold">
                {colNodes.length}
              </span>
            </div>
            <div className="flex-1 overflow-y-auto flex flex-col gap-2">
              {colNodes.map((n) => (
                <div
                  key={n.id}
                  onClick={() => onOpenEditor(n.id)}
                  className={`rounded-xl border p-2.5 cursor-pointer hover:border-sky-400 transition-colors ${
                    darkTheme ? 'bg-[#2B2D31] border-[#3F424B]' : 'bg-slate-50 border-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: n.colorHex }} />
                    <span className="font-semibold text-xs truncate">{n.title || n.type}</span>
                  </div>
                  {n.content && <p className="text-[11px] opacity-70 line-clamp-2 mb-2">{n.content}</p>}
                  <div className="flex flex-wrap gap-1">
                    {cols
                      .filter((t) => t !== status)
                      .map((t) => (
                        <button
                          key={t}
                          onClick={(e) => {
                            e.stopPropagation();
                            onUpdateNode({ ...n, kanbanStatus: t, updatedAt: Date.now() });
                          }}
                          className="px-1.5 py-0.5 rounded bg-slate-500/20 hover:bg-sky-500/25 text-[10px]"
                        >
                          → {KANBAN_LABELS[t]}
                        </button>
                      ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
};

export const TableView: React.FC<{
  nodes: CanvasNode[];
  darkTheme: boolean;
  onJumpToNode: (n: CanvasNode) => void;
}> = ({ nodes, darkTheme, onJumpToNode }) => {
  const [sortBy, setSortBy] = useState<'title' | 'type' | 'status' | 'tags' | 'updatedAt'>('title');
  const [asc, setAsc] = useState(true);

  const sorted = useMemo(() => {
    const arr = [...nodes].sort((a, b) => {
      if (sortBy === 'updatedAt') return a.updatedAt - b.updatedAt;
      if (sortBy === 'type') return a.type.localeCompare(b.type);
      if (sortBy === 'status') return a.kanbanStatus.localeCompare(b.kanbanStatus);
      if (sortBy === 'tags') return (a.tags[0] ?? '').localeCompare(b.tags[0] ?? '');
      return a.title.localeCompare(b.title);
    });
    return asc ? arr : arr.reverse();
  }, [nodes, sortBy, asc]);

  const toggleSort = (col: typeof sortBy) => {
    if (sortBy === col) setAsc(!asc);
    else {
      setSortBy(col);
      setAsc(true);
    }
  };

  return (
    <div className={`w-full h-full overflow-auto p-4 ${darkTheme ? 'bg-[#1E1F22]' : 'bg-[#F4F6FA]'}`}>
      <div className={`rounded-2xl border overflow-hidden ${darkTheme ? 'bg-[#23252A] border-[#3F424B]' : 'bg-white border-slate-200'}`}>
        <table className="w-full text-left text-xs">
          <thead className={darkTheme ? 'bg-[#18191D]' : 'bg-slate-100'}>
            <tr>
              {[
                ['title', 'Title'],
                ['type', 'Type'],
                ['tags', 'Tags'],
                ['status', 'Status'],
                ['updatedAt', 'Updated'],
              ].map(([k, label]) => (
                <th
                  key={k}
                  onClick={() => toggleSort(k as typeof sortBy)}
                  className="px-4 py-3 font-bold cursor-pointer hover:text-sky-400"
                >
                  {label} {sortBy === k ? (asc ? '↑' : '↓') : ''}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {sorted.map((n) => (
              <tr
                key={n.id}
                onClick={() => onJumpToNode(n)}
                className={`border-t cursor-pointer hover:bg-sky-500/10 ${darkTheme ? 'border-[#3F424B]' : 'border-slate-200'}`}
              >
                <td className="px-4 py-2.5 font-medium flex items-center gap-2">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: n.colorHex }} />
                  {n.title || '(Untitled)'}
                </td>
                <td className="px-4 py-2.5 opacity-80">{n.type}</td>
                <td className="px-4 py-2.5 opacity-75">{n.tags.join(', ') || '-'}</td>
                <td className="px-4 py-2.5">{KANBAN_LABELS[n.kanbanStatus]}</td>
                <td className="px-4 py-2.5 opacity-70">{new Date(n.updatedAt).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

export const NodeEditorModal: React.FC<{
  node: CanvasNode;
  darkTheme: boolean;
  onSave: (u: CanvasNode) => void;
  onClose: () => void;
}> = ({ node, darkTheme, onSave, onClose }) => {
  const [title, setTitle] = useState(node.title);
  const [content, setContent] = useState(node.content);
  const [tagsText, setTagsText] = useState(node.tags.join(', '));
  const [colorHex, setColorHex] = useState(node.colorHex);
  const [checklist, setChecklist] = useState<ChecklistItem[]>(node.checklist);
  const [newCheck, setNewCheck] = useState('');
  const [codeLang, setCodeLang] = useState(node.codeLanguage);
  const [kanbanStatus, setKanbanStatus] = useState<KanbanStatus>(node.kanbanStatus);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-2xl border p-5 shadow-2xl flex flex-col gap-3 ${
          darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-base">Edit {node.type}</h2>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-500/20">
            <X className="w-4 h-4" />
          </button>
        </div>

        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Card Title"
          className="w-full rounded-xl border border-slate-600/40 bg-transparent px-3 py-2 text-sm outline-none focus:border-sky-400"
        />

        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={5}
          placeholder={node.type === 'CODE' ? 'Paste source code...' : 'Markdown / notes / caption...'}
          className={`w-full rounded-xl border border-slate-600/40 bg-transparent px-3 py-2 text-sm outline-none focus:border-sky-400 ${
            node.type === 'CODE' ? 'font-mono text-xs' : ''
          }`}
        />

        {node.type === 'CODE' && (
          <div className="flex flex-wrap gap-1.5">
            {SUPPORTED_CODE_LANGUAGES.map((lang) => (
              <button
                key={lang}
                onClick={() => setCodeLang(lang)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium ${
                  codeLang === lang ? 'bg-sky-500 text-slate-950 font-bold' : 'bg-slate-500/20'
                }`}
              >
                {lang}
              </button>
            ))}
          </div>
        )}

        {node.type === 'NOTE' && (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs opacity-70 font-semibold">Checklist</span>
            {checklist.map((item) => (
              <div key={item.id} className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) =>
                    setChecklist((prev) =>
                      prev.map((c) => (c.id === item.id ? { ...c, checked: e.target.checked } : c))
                    )
                  }
                />
                <span className="flex-1 truncate">{item.text}</span>
                <button
                  onClick={() => setChecklist((prev) => prev.filter((c) => c.id !== item.id))}
                  className="text-rose-400 hover:underline"
                >
                  Remove
                </button>
              </div>
            ))}
            <div className="flex gap-2">
              <input
                value={newCheck}
                onChange={(e) => setNewCheck(e.target.value)}
                placeholder="Add checklist item..."
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newCheck.trim()) {
                    setChecklist((p) => [...p, { id: uid(), text: newCheck.trim(), checked: false }]);
                    setNewCheck('');
                  }
                }}
                className="flex-1 rounded-lg border border-slate-600/40 bg-transparent px-2.5 py-1.5 text-xs outline-none"
              />
              <button
                onClick={() => {
                  if (newCheck.trim()) {
                    setChecklist((p) => [...p, { id: uid(), text: newCheck.trim(), checked: false }]);
                    setNewCheck('');
                  }
                }}
                className="px-3 py-1 rounded-lg bg-sky-500/20 text-sky-400 text-xs font-semibold"
              >
                Add
              </button>
            </div>
          </div>
        )}

        <input
          value={tagsText}
          onChange={(e) => setTagsText(e.target.value)}
          placeholder="Tags (comma separated)"
          className="w-full rounded-xl border border-slate-600/40 bg-transparent px-3 py-2 text-xs outline-none focus:border-sky-400"
        />

        <div className="flex flex-wrap items-center gap-1.5">
          {(['NONE', 'TODO', 'DOING', 'DONE'] as KanbanStatus[]).map((st) => (
            <button
              key={st}
              onClick={() => setKanbanStatus(st)}
              className={`px-2.5 py-1 rounded-lg text-xs ${
                kanbanStatus === st ? 'bg-sky-500 text-slate-950 font-bold' : 'bg-slate-500/20'
              }`}
            >
              {KANBAN_LABELS[st]}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2.5">
          {CARD_PALETTE.map((c) => (
            <button
              key={c.hex}
              onClick={() => setColorHex(c.hex)}
              style={{ backgroundColor: c.hex }}
              className={`w-7 h-7 rounded-full border-2 ${colorHex === c.hex ? 'border-white scale-110' : 'border-transparent'}`}
              title={c.name}
            />
          ))}
        </div>

        <div className="flex justify-end gap-2 mt-2">
          <button onClick={onClose} className="px-4 py-1.5 rounded-xl bg-slate-500/20 text-xs font-semibold">
            Cancel
          </button>
          <button
            onClick={() => {
              const tags = tagsText
                .split(',')
                .map((s) => s.trim().replace(/^#/, ''))
                .filter(Boolean);
              onSave({
                ...node,
                title,
                content,
                tags,
                colorHex,
                checklist,
                codeLanguage: codeLang,
                kanbanStatus,
                updatedAt: Date.now(),
              });
              onClose();
            }}
            className="px-4 py-1.5 rounded-xl bg-sky-500 text-slate-950 text-xs font-bold hover:bg-sky-400"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
};

export const ConnectorEditorModal: React.FC<{
  connector: BoardConnector;
  darkTheme: boolean;
  onSave: (c: BoardConnector) => void;
  onDelete: () => void;
  onClose: () => void;
}> = ({ connector, darkTheme, onSave, onDelete, onClose }) => {
  const [label, setLabel] = useState(connector.label);
  const [style, setStyle] = useState(connector.style);
  const [hasArrowHead, setHasArrowHead] = useState(connector.hasArrowHead);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl flex flex-col gap-3 ${
          darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <h2 className="font-bold text-sm">Edit Connector</h2>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="Optional edge label"
          className="w-full rounded-xl border border-slate-600/40 bg-transparent px-3 py-2 text-xs outline-none"
        />
        <div className="flex gap-1.5">
          <button
            onClick={() => setStyle('BEZIER')}
            className={`flex-1 py-1.5 rounded-lg text-xs ${style === 'BEZIER' ? 'bg-sky-500 text-slate-950 font-bold' : 'bg-slate-500/20'}`}
          >
            Curved
          </button>
          <button
            onClick={() => setStyle('ORTHOGONAL')}
            className={`flex-1 py-1.5 rounded-lg text-xs ${style === 'ORTHOGONAL' ? 'bg-sky-500 text-slate-950 font-bold' : 'bg-slate-500/20'}`}
          >
            Orthogonal
          </button>
          <button
            onClick={() => setStyle('STRAIGHT')}
            className={`flex-1 py-1.5 rounded-lg text-xs ${style === 'STRAIGHT' ? 'bg-sky-500 text-slate-950 font-bold' : 'bg-slate-500/20'}`}
          >
            Straight
          </button>
        </div>
        <label className="flex items-center gap-2 text-xs">
          <input type="checkbox" checked={hasArrowHead} onChange={(e) => setHasArrowHead(e.target.checked)} />
          Show Arrowhead
        </label>
        <div className="flex justify-between items-center mt-2">
          <button onClick={() => { onDelete(); onClose(); }} className="text-rose-400 text-xs font-semibold hover:underline">
            Delete
          </button>
          <div className="flex gap-2">
            <button onClick={onClose} className="px-3 py-1.5 rounded-lg bg-slate-500/20 text-xs">Close</button>
            <button
              onClick={() => { onSave({ ...connector, label, style, hasArrowHead }); onClose(); }}
              className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-bold text-xs"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

export const FullscreenPdfModal: React.FC<{
  node: CanvasNode;
  darkTheme: boolean;
  onUpdatePage: (page: number) => void;
  onClose: () => void;
}> = ({ node, darkTheme, onUpdatePage, onClose }) => {
  const [page, setPage] = useState(node.pdfPage);
  const [imgUrl, setImgUrl] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!node.mediaId) return;
      const rec = await dbStore.getMedia(node.mediaId);
      if (!rec || !active) return;
      const url = await renderPdfPageToDataUrl(rec.blob, page, 2.0);
      if (active) setImgUrl(url);
    })();
    return () => { active = false; };
  }, [node.mediaId, page]);

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-4xl h-[90vh] rounded-2xl border p-4 flex flex-col gap-3 ${
          darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center justify-between">
          <span className="font-bold text-sm">{node.title}</span>
          <div className="flex items-center gap-2 text-xs">
            <button onClick={() => page > 0 && setPage(page - 1)} className="p-1.5 rounded-lg hover:bg-slate-500/20">
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span>Page {page + 1} / {Math.max(1, node.pdfPageCount)}</span>
            <button onClick={() => page + 1 < node.pdfPageCount && setPage(page + 1)} className="p-1.5 rounded-lg hover:bg-slate-500/20">
              <ChevronRight className="w-4 h-4" />
            </button>
            <button onClick={() => { onUpdatePage(page); onClose(); }} className="p-1.5 rounded-lg hover:bg-slate-500/20">
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
        <div className="flex-1 min-h-0 rounded-xl bg-white overflow-auto flex items-center justify-center p-2">
          {imgUrl ? <img src={imgUrl} alt="PDF" className="max-w-full max-h-full object-contain" /> : <span className="text-slate-500 text-sm">Rendering PDF...</span>}
        </div>
      </div>
    </div>
  );
};

export const GlobalSearchModal: React.FC<{
  allBoards: Board[];
  allNodes: CanvasNode[];
  darkTheme: boolean;
  onSelectHit: (hit: SearchHit) => void;
  onClose: () => void;
}> = ({ allBoards, allNodes, darkTheme, onSelectHit, onClose }) => {
  const [query, setQuery] = useState('');
  const hits = useMemo<SearchHit[]>(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    const boardsMap = new Map(allBoards.map((b) => [b.id, b]));
    const out: SearchHit[] = [];
    for (const n of allNodes) {
      const board = boardsMap.get(n.boardId);
      if (!board) continue;
      const hay = `${n.title}\n${n.content}\n${n.tags.join(' ')}\n${n.checklist.map((c) => c.text).join(' ')}\n${n.codeLanguage}`.toLowerCase();
      if (hay.includes(q)) {
        out.push({ node: n, board, snippet: n.content.slice(0, 90) || n.tags.join(', ') });
      }
    }
    return out;
  }, [query, allBoards, allNodes]);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-center pt-16 p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-xl rounded-2xl border p-4 shadow-2xl flex flex-col gap-3 ${
          darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-center gap-2 border-b border-slate-600/40 pb-2">
          <Search className="w-4 h-4 text-sky-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search across all boards, notes, checklists, code, tags..."
            className="flex-1 bg-transparent text-sm outline-none"
          />
          <button onClick={onClose}><X className="w-4 h-4" /></button>
        </div>
        <div className="max-h-80 overflow-y-auto flex flex-col gap-2">
          {query && hits.length === 0 && <p className="text-xs opacity-60">No matching cards found offline.</p>}
          {hits.map((h) => (
            <button
              key={h.node.id}
              onClick={() => { onSelectHit(h); onClose(); }}
              className={`text-left rounded-xl p-2.5 border hover:border-sky-400 ${
                darkTheme ? 'bg-[#2B2D31] border-[#3F424B]' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <div className="flex justify-between text-xs font-bold">
                <span>{h.node.title || h.node.type}</span>
                <span className="text-sky-400">{h.board.title}</span>
              </div>
              {h.snippet && <p className="text-[11px] opacity-70 truncate mt-0.5">{h.snippet}</p>}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const BacklinksPanel: React.FC<{
  links: NodeLink[];
  allBoards: Board[];
  allNodes: CanvasNode[];
  selectedNodeId: string | null;
  darkTheme: boolean;
  onNavigate: (boardId: string, nodeId: string) => void;
  onDeleteLink: (id: string) => void;
  onClose: () => void;
}> = ({ links, allBoards, allNodes, selectedNodeId, darkTheme, onNavigate, onDeleteLink, onClose }) => {
  const nodesMap = useMemo(() => new Map(allNodes.map((n) => [n.id, n])), [allNodes]);
  const boardsMap = useMemo(() => new Map(allBoards.map((b) => [b.id, b])), [allBoards]);
  const relevant = selectedNodeId
    ? links.filter((l) => l.sourceNodeId === selectedNodeId || l.targetNodeId === selectedNodeId)
    : links;

  return (
    <div className={`w-76 shrink-0 h-full border-l p-3 flex flex-col gap-2 ${darkTheme ? 'bg-[#23252A] border-[#3F424B]' : 'bg-white border-slate-200'}`}>
      <div className="flex items-center justify-between">
        <span className="font-bold text-sm">Backlinks & References</span>
        <button onClick={onClose}><X className="w-4 h-4" /></button>
      </div>
      <p className="text-[11px] opacity-65">
        {selectedNodeId ? 'Filtered to selected card' : 'All cross-board node links'}
      </p>
      <div className="flex-1 overflow-y-auto flex flex-col gap-2">
        {relevant.length === 0 ? (
          <p className="text-xs opacity-60">No links yet. Select a card and click Link to connect across boards.</p>
        ) : (
          relevant.map((l) => {
            const s = nodesMap.get(l.sourceNodeId);
            const t = nodesMap.get(l.targetNodeId);
            const sb = boardsMap.get(l.sourceBoardId);
            const tb = boardsMap.get(l.targetBoardId);
            return (
              <div key={l.id} className={`rounded-xl border p-2.5 text-xs flex flex-col gap-1 ${darkTheme ? 'bg-[#2B2D31] border-[#3F424B]' : 'bg-slate-50 border-slate-200'}`}>
                <span className="font-semibold">{s?.title || 'Card'} → {t?.title || 'Card'}</span>
                <span className="text-[11px] opacity-65">{sb?.title} → {tb?.title}</span>
                <div className="flex gap-3 text-[11px] pt-1">
                  <button onClick={() => onNavigate(l.sourceBoardId, l.sourceNodeId)} className="text-sky-400 hover:underline">Source</button>
                  <button onClick={() => onNavigate(l.targetBoardId, l.targetNodeId)} className="text-emerald-400 hover:underline">Target</button>
                  <button onClick={() => onDeleteLink(l.id)} className="ml-auto text-rose-400 hover:underline">Remove</button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

export const LinkPickerModal: React.FC<{
  sourceNode: CanvasNode;
  allBoards: Board[];
  allNodes: CanvasNode[];
  darkTheme: boolean;
  onPickTarget: (target: CanvasNode) => void;
  onClose: () => void;
}> = ({ sourceNode, allBoards, allNodes, darkTheme, onPickTarget, onClose }) => {
  const boardsMap = useMemo(() => new Map(allBoards.map((b) => [b.id, b])), [allBoards]);
  const candidates = allNodes.filter((n) => n.id !== sourceNode.id);

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-2xl border p-4 shadow-2xl flex flex-col gap-3 ${
          darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-sm">Link &quot;{sourceNode.title}&quot; to...</h3>
          <button onClick={onClose}><X className="w-4 h-4" /></button>
        </div>
        <div className="max-h-72 overflow-y-auto flex flex-col gap-1.5">
          {candidates.map((c) => (
            <button
              key={c.id}
              onClick={() => { onPickTarget(c); onClose(); }}
              className={`flex justify-between items-center rounded-xl p-2.5 text-xs border hover:border-sky-400 ${
                darkTheme ? 'bg-[#2B2D31] border-[#3F424B]' : 'bg-slate-50 border-slate-200'
              }`}
            >
              <span className="font-semibold">{c.title || c.type}</span>
              <span className="opacity-65">{boardsMap.get(c.boardId)?.title}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export const SnapshotsModal: React.FC<{
  snapshots: BoardSnapshot[];
  darkTheme: boolean;
  onCreateSnapshot: (label: string) => void;
  onRestoreSnapshot: (s: BoardSnapshot) => void;
  onClose: () => void;
}> = ({ snapshots, darkTheme, onCreateSnapshot, onRestoreSnapshot, onClose }) => {
  const [label, setLabel] = useState('Checkpoint');
  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-md rounded-2xl border p-5 shadow-2xl flex flex-col gap-3 ${
          darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex justify-between items-center">
          <h3 className="font-bold text-sm">Offline Version Snapshots</h3>
          <button onClick={onClose}><X className="w-4 h-4" /></button>
        </div>
        <div className="flex gap-2">
          <input
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            className="flex-1 rounded-xl border border-slate-600/40 bg-transparent px-3 py-1.5 text-xs outline-none"
          />
          <button
            onClick={() => { onCreateSnapshot(label || 'Manual Snapshot'); setLabel('Checkpoint'); }}
            className="px-3 py-1.5 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs"
          >
            Save Now
          </button>
        </div>
        <div className="max-h-72 overflow-y-auto flex flex-col gap-2">
          {snapshots.map((s) => (
            <div key={s.id} className={`flex items-center justify-between rounded-xl border p-2.5 text-xs ${darkTheme ? 'bg-[#2B2D31] border-[#3F424B]' : 'bg-slate-50 border-slate-200'}`}>
              <div>
                <div className="font-semibold">{s.label}</div>
                <div className="text-[11px] opacity-65">{s.payload.nodes.length} cards • {new Date(s.createdAt).toLocaleString()}</div>
              </div>
              <button
                onClick={() => { onRestoreSnapshot(s); onClose(); }}
                className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-400 font-semibold hover:bg-sky-500/30"
              >
                Restore
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export const TemplatesModal: React.FC<{
  darkTheme: boolean;
  onApply: (t: StarterTemplate) => void;
  onClose: () => void;
}> = ({ darkTheme, onApply, onClose }) => (
  <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
    <div
      onClick={(e) => e.stopPropagation()}
      className={`w-full max-w-lg rounded-2xl border p-5 shadow-2xl flex flex-col gap-3 ${
        darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div className="flex justify-between items-center">
        <h3 className="font-bold text-base">Offline Starter Templates</h3>
        <button onClick={onClose}><X className="w-4 h-4" /></button>
      </div>
      {STARTER_TEMPLATES.map((t) => (
        <button
          key={t.id}
          onClick={() => { onApply(t); onClose(); }}
          className={`flex items-center gap-3 text-left rounded-xl border p-3 hover:border-sky-400 ${
            darkTheme ? 'bg-[#2B2D31] border-[#3F424B]' : 'bg-slate-50 border-slate-200'
          }`}
        >
          <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: t.accentHex }} />
          <div className="flex-1">
            <div className="font-bold text-sm">{t.name}</div>
            <div className="text-xs opacity-70">{t.subtitle}</div>
          </div>
          <Plus className="w-4 h-4 opacity-70" />
        </button>
      ))}
    </div>
  </div>
);

export const ExportBackupModal: React.FC<{
  darkTheme: boolean;
  onExportAtlas: () => void;
  onImportAtlas: (f: File) => void;
  onExportPng: () => void;
  onExportPdf: () => void;
  onExportMarkdown: () => void;
  onClose: () => void;
}> = ({ darkTheme, onExportAtlas, onImportAtlas, onExportPng, onExportPdf, onExportMarkdown, onClose }) => (
  <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
    <div
      onClick={(e) => e.stopPropagation()}
      className={`w-full max-w-sm rounded-2xl border p-5 shadow-2xl flex flex-col gap-2.5 ${
        darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
      }`}
    >
      <div className="flex justify-between items-center mb-1">
        <h3 className="font-bold text-base">Portable Backup & Exports</h3>
        <button onClick={onClose}><X className="w-4 h-4" /></button>
      </div>
      <p className="text-xs opacity-70 mb-1">Export boards with embedded media as portable .atlas archives or static files.</p>

      <button onClick={() => { onExportAtlas(); onClose(); }} className="w-full py-2 rounded-xl bg-sky-500 text-slate-950 font-bold text-xs flex items-center justify-center gap-2">
        <Archive className="w-4 h-4" /> Export Portable .atlas (.zip)
      </button>
      <label className="w-full py-2 rounded-xl border border-slate-600/50 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer hover:bg-slate-500/15">
        <Upload className="w-4 h-4" /> Import .atlas Archive
        <input
          type="file"
          accept=".atlas,.zip"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) { onImportAtlas(f); onClose(); }
          }}
        />
      </label>
      <hr className="border-slate-600/30 my-1" />
      <button onClick={() => { onExportPng(); onClose(); }} className="w-full py-2 rounded-xl bg-slate-500/20 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-slate-500/30">
        <ImageIcon className="w-4 h-4" /> Export Board as PNG
      </button>
      <button onClick={() => { onExportPdf(); onClose(); }} className="w-full py-2 rounded-xl bg-slate-500/20 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-slate-500/30">
        <FileText className="w-4 h-4" /> Export Board as PDF
      </button>
      <button onClick={() => { onExportMarkdown(); onClose(); }} className="w-full py-2 rounded-xl bg-slate-500/20 text-xs font-semibold flex items-center justify-center gap-2 hover:bg-slate-500/30">
        <FileCode2 className="w-4 h-4" /> Export Board as Markdown (.md)
      </button>
    </div>
  </div>
);
