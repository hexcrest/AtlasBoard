import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Check,
  ChevronDown,
  Clock,
  Cloud,
  Copy,
  FilePlus2,
  Folder as FolderIcon,
  FolderPlus,
  Grid,
  HelpCircle,
  LayoutTemplate,
  Link2,
  List,
  LogOut,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Share2,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import { Board, BoardConnector, CanvasNode, Folder, UserAccount } from '../types';
import { STARTER_TEMPLATES, StarterTemplate } from '../utils/templates';
import { AtlasIconMark, AtlasWordmark } from './AtlasBrand';

export type HomeFolderView =
  | 'recent'
  | 'my-documents'
  | 'google-drive'
  | 'starred'
  | 'shared'
  | 'templates'
  | 'trash'
  | string;

interface DocumentsHomeProps {
  user: UserAccount;
  activeFolder: HomeFolderView;
  folders: Folder[];
  boards: Board[];
  allNodes: CanvasNode[];
  allConnectors: BoardConnector[];
  driveConnected: boolean;
  driveSyncing: boolean;
  onSyncGoogleDrive: () => void;
  onConnectGoogleDrive: () => void;
  onOpenDriveManager?: () => void;
  onOpenCloudSettings: () => void;
  onSelectFolder: (folderId: HomeFolderView) => void;
  onOpenBoard: (boardId: string) => void;
  onCreateBlankBoard: (folderId?: string | null) => void;
  onOpenBoardSettings: () => void;
  onCreateFromTemplate: (tpl: StarterTemplate) => void;
  onCreateFolder: (name: string) => void;
  onDeleteFolder: (folderId: string) => void;
  onRenameBoard: (boardId: string, newTitle: string) => void;
  onToggleStar: (boardId: string) => void;
  onDuplicateBoard: (boardId: string) => void;
  onMoveBoardToFolder: (boardId: string, folderId: string | null) => void;
  onTrashBoard: (boardId: string, trashed: boolean) => void;
  onDeleteBoardForever: (boardId: string) => void;
  onImportAtlas: (file: File) => void;
  onClearAllWorkspace?: () => void;
  onSwitchWorkspace: (workspaceName: string) => void;
  onLogout: () => void;
}

export const DocumentsHome: React.FC<DocumentsHomeProps> = ({
  user,
  activeFolder,
  folders,
  boards,
  allNodes,
  allConnectors,
  driveConnected,
  driveSyncing,
  onSyncGoogleDrive,
  onConnectGoogleDrive,
  onOpenDriveManager,
  onOpenCloudSettings,
  onSelectFolder,
  onOpenBoard,
  onCreateBlankBoard,
  onOpenBoardSettings,
  onCreateFromTemplate,
  onCreateFolder,
  onDeleteFolder,
  onRenameBoard,
  onToggleStar,
  onDuplicateBoard,
  onMoveBoardToFolder,
  onTrashBoard,
  onDeleteBoardForever,
  onImportAtlas,
  onClearAllWorkspace,
  onSwitchWorkspace,
  onLogout,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [viewLayout, setViewLayout] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'updated' | 'title' | 'created'>('updated');
  const [showNewMenu, setShowNewMenu] = useState(false);
  const [showWorkspaceMenu, setShowWorkspaceMenu] = useState(false);
  const [workspaceDraft, setWorkspaceDraft] = useState(user.workspaceName || 'Personal Workspace');
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showNotifications, setShowNotifications] = useState(false);
  const [showHomeHelp, setShowHomeHelp] = useState(false);
  const [openMenuBoardId, setOpenMenuBoardId] = useState<string | null>(null);
  const [shareModalBoard, setShareModalBoard] = useState<Board | null>(null);
  const [copiedShareId, setCopiedShareId] = useState(false);
  const [newFolderModal, setNewFolderModal] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renameTarget, setRenameTarget] = useState<Board | null>(null);
  const [renameText, setRenameText] = useState('');
  const [moveTarget, setMoveTarget] = useState<Board | null>(null);

  const VIRTUAL_FOLDERS = useMemo(
    () => new Set(['recent', 'my-documents', 'google-drive', 'starred', 'shared', 'templates', 'trash']),
    [],
  );
  const activeCustomFolderId = VIRTUAL_FOLDERS.has(activeFolder) ? null : activeFolder;

  const closeAllMenus = () => {
    setShowNewMenu(false);
    setShowWorkspaceMenu(false);
    setShowUserMenu(false);
    setShowNotifications(false);
    setOpenMenuBoardId(null);
  };

  useEffect(() => {
    setWorkspaceDraft(user.workspaceName || 'Personal Workspace');
  }, [user.workspaceName]);

  useEffect(() => {
    const onPointerDown = () => {
      setShowNewMenu(false);
      setShowWorkspaceMenu(false);
      setShowUserMenu(false);
      setShowNotifications(false);
      setOpenMenuBoardId(null);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowNewMenu(false);
        setShowWorkspaceMenu(false);
        setShowUserMenu(false);
        setShowNotifications(false);
        setOpenMenuBoardId(null);
        setShowHomeHelp(false);
        setShareModalBoard(null);
        setNewFolderModal(false);
        setNewFolderName('');
        setRenameTarget(null);
        setMoveTarget(null);
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const atlasInputRef = useRef<HTMLInputElement | null>(null);

  // Only top-level documents (exclude nested sub-board frames from main docs grid)
  const topDocuments = useMemo(
    () => boards.filter((b) => !b.parentBoardId && b.ownerId === user.id),
    [boards, user.id]
  );

  const filteredDocuments = useMemo(() => {
    let list = topDocuments;
    if (activeFolder === 'trash') {
      list = list.filter((b) => b.trashed);
    } else {
      list = list.filter((b) => !b.trashed);
      if (activeFolder === 'starred') list = list.filter((b) => b.starred);
      else if (activeFolder === 'shared') list = list.filter((b) => b.shared);
      else if (activeFolder === 'google-drive') list = list.filter((b) => !!b.driveFileId);
      else if (activeFolder !== 'recent' && activeFolder !== 'my-documents' && activeFolder !== 'templates') {
        list = list.filter((b) => b.folderId === activeFolder);
      }
    }

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter((b) => b.title.toLowerCase().includes(q));
    }

    return [...list].sort((a, b) => {
      if (sortBy === 'title') return a.title.localeCompare(b.title);
      if (sortBy === 'created') return b.createdAt - a.createdAt;
      return (b.lastOpenedAt ?? b.updatedAt) - (a.lastOpenedAt ?? a.updatedAt);
    });
  }, [topDocuments, activeFolder, searchQuery, sortBy]);

  const currentFolderTitle = useMemo(() => {
    switch (activeFolder) {
      case 'recent':
        return 'Recent';
      case 'my-documents':
        return 'My Documents';
      case 'starred':
        return 'Starred';
      case 'shared':
        return 'Shared with me';
      case 'google-drive':
        return 'Google Drive (AtlasBoard/)';
      case 'templates':
        return 'Templates';
      case 'trash':
        return 'Trash';
      default:
        return folders.find((f) => f.id === activeFolder)?.name ?? 'Folder';
    }
  }, [activeFolder, folders]);

  const userInitials = user.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="w-full h-full flex bg-[#FAFBFC] text-[#282C33] overflow-hidden">
      <input
        ref={atlasInputRef}
        type="file"
        accept=".atlas,.zip"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportAtlas(f);
          e.target.value = '';
        }}
      />

      {/* Left AtlasBoard Sidebar */}
      <aside className="w-60 shrink-0 bg-white border-r border-[#DFE3E8] flex flex-col justify-between">
        <div className="flex flex-col">
          {/* Brand + Workspace Switcher */}
          <div className="p-4 border-b border-[#F2F3F5] flex flex-col gap-3">
            <AtlasWordmark />

            <div className="relative" onPointerDown={(e) => e.stopPropagation()}>
              <button
                onClick={() => {
                  const next = !showWorkspaceMenu;
                  closeAllMenus();
                  setShowWorkspaceMenu(next);
                }}
                className="w-full px-2.5 py-1.5 rounded-lg border border-[#DFE3E8] bg-[#FAFBFC] hover:bg-[#F2F3F5] text-xs font-semibold flex items-center justify-between gap-2"
              >
                <span className="truncate">{user.workspaceName || 'Personal Workspace'}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-60 shrink-0" />
              </button>
              {showWorkspaceMenu && (
                <div className="absolute left-0 right-0 mt-1 rounded-xl border border-[#DFE3E8] bg-white shadow-2xl p-2 z-50 text-xs space-y-2">
                  <div className="font-bold text-[10px] uppercase tracking-wider text-[#6B7280] px-1">
                    Workspace Name
                  </div>
                  <div className="flex gap-1">
                    <input
                      value={workspaceDraft}
                      onChange={(e) => setWorkspaceDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && workspaceDraft.trim()) {
                          onSwitchWorkspace(workspaceDraft.trim());
                          setShowWorkspaceMenu(false);
                        }
                      }}
                      className="flex-1 min-w-0 rounded border border-[#CED4DB] px-2 py-1 text-xs outline-none focus:border-[#282C33]"
                    />
                    <button
                      onClick={() => {
                        if (workspaceDraft.trim()) {
                          onSwitchWorkspace(workspaceDraft.trim());
                          setShowWorkspaceMenu(false);
                        }
                      }}
                      className="px-2 py-1 rounded bg-[#282C33] text-white font-semibold"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* + New Button */}
            <div className="relative" onPointerDown={(e) => e.stopPropagation()}>
              <button
                onClick={() => {
                  const next = !showNewMenu;
                  closeAllMenus();
                  setShowNewMenu(next);
                }}
                className="w-full py-2.5 px-3 rounded-lg bg-[#282C33] hover:bg-[#1a1d22] text-white font-semibold text-sm flex items-center justify-center gap-2 shadow-sm transition-colors"
              >
                <Plus className="w-4 h-4 text-[#FA7811]" /> New
              </button>
              {showNewMenu && (
                <div className="absolute left-0 right-0 mt-1.5 rounded-xl border border-[#DFE3E8] bg-white shadow-2xl py-1.5 z-40 text-xs">
                  <button
                    onClick={() => {
                      setShowNewMenu(false);
                      onCreateBlankBoard(activeCustomFolderId);
                    }}
                    className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] flex items-center gap-2.5 font-medium"
                  >
                    <AtlasIconMark size={16} /> Blank AtlasBoard diagram
                  </button>
                  <button
                    onClick={() => {
                      setShowNewMenu(false);
                      onSelectFolder('templates');
                    }}
                    className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] flex items-center gap-2.5 font-medium"
                  >
                    <LayoutTemplate className="w-4 h-4 text-[#FA7811]" /> Create from template
                  </button>
                  <hr className="my-1 border-[#F2F3F5]" />
                  <button
                    onClick={() => {
                      setShowNewMenu(false);
                      setNewFolderModal(true);
                    }}
                    className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] flex items-center gap-2.5 font-medium"
                  >
                    <FolderPlus className="w-4 h-4 text-[#635DFF]" /> New folder
                  </button>
                  <button
                    onClick={() => {
                      setShowNewMenu(false);
                      atlasInputRef.current?.click();
                    }}
                    className="w-full px-3.5 py-2 hover:bg-[#FAFBFC] flex items-center gap-2.5 font-medium"
                  >
                    <Upload className="w-4 h-4 text-emerald-600" /> Import .atlas file
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Primary Navigation */}
          <nav className="p-2.5 flex flex-col gap-0.5 text-[13px]">
            {[
              { id: 'recent', label: 'Recent', icon: Clock },
              { id: 'my-documents', label: 'My Documents', icon: FilePlus2 },
              { id: 'google-drive', label: 'Google Drive', icon: Cloud },
              { id: 'starred', label: 'Starred', icon: Star },
              { id: 'shared', label: 'Shared with me', icon: Users },
              { id: 'templates', label: 'Templates', icon: LayoutTemplate },
              { id: 'trash', label: 'Trash', icon: Trash2 },
            ].map((item) => {
              const active = activeFolder === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => onSelectFolder(item.id)}
                  className={`w-full px-3 py-2 rounded-lg flex items-center gap-2.5 transition-colors ${
                    active ? 'bg-[#FFF7ED] text-[#AB4200] font-bold' : 'text-[#374151] hover:bg-[#F2F3F5] font-medium'
                  }`}
                >
                  <item.icon className={`w-4 h-4 ${active ? 'text-[#FA7811]' : 'text-[#6B7280]'}`} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Custom Folders */}
          <div className="px-4 pt-3 pb-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-[#6B7280]">
            <span>Folders</span>
            <button onClick={() => setNewFolderModal(true)} className="hover:text-[#282C33]" title="New Folder">
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="px-2.5 flex flex-col gap-0.5 text-[13px] max-h-48 overflow-y-auto">
            {folders
              .filter((f) => f.ownerId === user.id)
              .map((f) => {
                const active = activeFolder === f.id;
                return (
                  <div
                    key={f.id}
                    onClick={() => onSelectFolder(f.id)}
                    className={`group px-3 py-1.5 rounded-lg flex items-center gap-2 cursor-pointer ${
                      active ? 'bg-[#FFF7ED] text-[#AB4200] font-bold' : 'text-[#374151] hover:bg-[#F2F3F5]'
                    }`}
                  >
                    <FolderIcon className="w-4 h-4 shrink-0" style={{ color: f.colorHex || '#6B7280' }} />
                    <span className="truncate flex-1">{f.name}</span>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        if (window.confirm(`Delete folder "${f.name}"? Documents inside will move to My Documents.`)) {
                          onDeleteFolder(f.id);
                        }
                      }}
                      className="opacity-0 group-hover:opacity-75 group-focus-within:opacity-75 hover:!opacity-100 text-rose-500"
                      title="Delete folder"
                      aria-label={`Delete folder ${f.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                );
              })}
          </div>
        </div>

        {/* Workspace Footer */}
        <div className="p-3 border-t border-[#DFE3E8] text-xs bg-[#FAFBFC] space-y-2">
          <div className="flex items-center justify-between font-semibold text-[#282C33]">
            <span>All Features Free</span>
            <span className={`text-[11px] font-bold ${driveConnected ? 'text-emerald-600' : 'text-[#2888FA]'}`}>
              {driveConnected ? 'Drive Synced' : 'Online Sync'}
            </span>
          </div>
          <div className="flex items-center gap-1.5">
            {driveConnected ? (
              <>
                <button
                  onClick={onSyncGoogleDrive}
                  disabled={driveSyncing}
                  className="flex-1 py-1.5 px-2 rounded-md border border-[#DFE3E8] bg-white hover:bg-[#F2F3F5] text-[11px] font-semibold flex items-center justify-center gap-1.5"
                >
                  <RefreshCw className={`w-3 h-3 text-[#2888FA] ${driveSyncing ? 'animate-spin' : ''}`} />
                  {driveSyncing ? 'Syncing...' : 'Sync Drive'}
                </button>
                {onOpenDriveManager && (
                  <button
                    onClick={onOpenDriveManager}
                    className="py-1.5 px-2 rounded-md border border-[#DFE3E8] bg-white hover:bg-[#F2F3F5] text-[11px] font-semibold text-[#2888FA]"
                    title="Manage Google Drive Folders & Files"
                  >
                    Folders
                  </button>
                )}
              </>
            ) : (
              <button
                onClick={onConnectGoogleDrive}
                className="flex-1 py-1.5 px-2 rounded-md border border-[#DFE3E8] bg-white hover:bg-[#F2F3F5] text-[11px] font-semibold flex items-center justify-center gap-1.5 text-[#282C33]"
              >
                <Cloud className="w-3 h-3 text-[#2888FA]" /> Sync Google Drive
              </button>
            )}
            <button
              onClick={onOpenBoardSettings}
              className="p-1.5 rounded-md border border-[#DFE3E8] bg-white hover:bg-[#F2F3F5] text-[#4B5563]"
              title="Board Settings"
              aria-label="Board Settings"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-[#6B7280]">{topDocuments.filter((b) => !b.trashed).length} active documents</p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Header Bar */}
        <header className="h-14 bg-white border-b border-[#DFE3E8] px-6 flex items-center justify-between gap-4 shrink-0">
          <div className="flex-1 max-w-xl relative">
            <Search className="w-4 h-4 text-[#6B7280] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search in AtlasBoard documents..."
              className="w-full rounded-lg border border-[#DFE3E8] bg-[#FAFBFC] focus:bg-white focus:border-[#282C33] pl-9 pr-4 py-1.5 text-sm outline-none transition-colors"
            />
          </div>

          <div className="flex items-center gap-3">
            <div className="relative" onPointerDown={(e) => e.stopPropagation()}>
              <button
                onClick={() => {
                  const next = !showNotifications;
                  closeAllMenus();
                  setShowNotifications(next);
                }}
                className="p-2 rounded-lg hover:bg-[#F2F3F5] text-[#4B5563]"
                title="Notifications"
                aria-label="Notifications"
              >
                <Bell className="w-4 h-4" />
              </button>
              {showNotifications && (
                <div className="absolute right-0 mt-1.5 w-64 rounded-xl border border-[#DFE3E8] bg-white shadow-2xl p-3 z-50 text-xs space-y-1.5">
                  <div className="font-bold text-[#282C33]">Workspace Activity</div>
                  <p className="text-[#6B7280]">
                    {driveConnected ? 'Google Drive auto-sync is connected.' : 'Click Sync Google Drive in the sidebar to back up your diagrams.'}
                  </p>
                </div>
              )}
            </div>
            <button
              onClick={() => {
                closeAllMenus();
                setShowHomeHelp(true);
              }}
              className="p-2 rounded-lg hover:bg-[#F2F3F5] text-[#4B5563]"
              title="Help"
              aria-label="Help"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            <div className="relative" onPointerDown={(e) => e.stopPropagation()}>
              <button
                onClick={() => {
                  const next = !showUserMenu;
                  closeAllMenus();
                  setShowUserMenu(next);
                }}
                className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-full border border-[#DFE3E8] hover:bg-[#FAFBFC]"
              >
                {user.picture ? (
                  <img src={user.picture} alt={user.name} className="w-7 h-7 rounded-full object-cover" />
                ) : (
                  <span
                    style={{ backgroundColor: user.avatarColor }}
                    className="w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center"
                  >
                    {userInitials}
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-semibold">{user.name}</span>
                <ChevronDown className="w-3.5 h-3.5 opacity-60" />
              </button>

              {showUserMenu && (
                <div className="absolute right-0 mt-1.5 w-60 rounded-xl border border-[#DFE3E8] bg-white shadow-2xl p-2 z-50 text-xs">
                  <div className="px-2.5 py-2 border-b border-[#F2F3F5]">
                    <div className="font-bold text-[#282C33] truncate">{user.name}</div>
                    <div className="text-[11px] text-[#6B7280] truncate">{user.email}</div>
                    <div className="mt-1 inline-block px-1.5 py-0.5 rounded bg-[#FFF7ED] text-[#AB4200] text-[10px] font-bold">
                      Signed in via {user.provider === 'google' ? 'Google' : 'Email'}
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      onOpenCloudSettings();
                    }}
                    className="w-full mt-1 px-2.5 py-2 rounded-lg hover:bg-[#FAFBFC] text-[#282C33] font-medium flex items-center gap-2"
                  >
                    <Cloud className="w-3.5 h-3.5 text-[#2888FA]" /> Sync &amp; Storage Settings
                  </button>
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      onLogout();
                    }}
                    className="w-full px-2.5 py-2 rounded-lg hover:bg-rose-50 text-rose-600 font-semibold flex items-center gap-2"
                  >
                    <LogOut className="w-3.5 h-3.5" /> Log out
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        {/* Main Scrollable Workspace */}
        <main className="flex-1 overflow-y-auto p-6">
          {/* Template Gallery (only under Templates tab so Recent stays completely clean) */}
          {activeFolder === 'templates' && (
            <section className="mb-8">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-sm font-bold text-[#282C33]">Template Gallery</h2>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                <button
                  onClick={() => onCreateBlankBoard()}
                  className="rounded-xl border-2 border-dashed border-[#CED4DB] hover:border-[#FA7811] bg-white p-3 h-32 flex flex-col items-center justify-center gap-2 text-xs font-semibold text-[#282C33] transition-colors"
                >
                  <Plus className="w-6 h-6 text-[#FA7811]" />
                  Blank document
                </button>
                {STARTER_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    onClick={() => onCreateFromTemplate(tpl)}
                    className="rounded-xl border border-[#DFE3E8] hover:border-[#FA7811] bg-white p-3 h-32 flex flex-col justify-between text-left shadow-xs hover:shadow-md transition-all"
                  >
                    <div className="w-full h-16 rounded-lg bg-[#FAFBFC] border border-[#F2F3F5] flex items-center justify-center gap-1.5">
                      <span className="w-6 h-4 rounded border" style={{ borderColor: tpl.accentHex, backgroundColor: `${tpl.accentHex}20` }} />
                      <span className="w-3 h-0.5 bg-slate-300" />
                      <span className="w-5 h-5 rotate-45 border border-[#635DFF] bg-[#635DFF]/15" />
                    </div>
                    <span className="text-xs font-bold text-[#282C33] truncate w-full">{tpl.name}</span>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Documents List Header */}
          {activeFolder !== 'templates' && (
            <section>
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h1 className="text-lg font-extrabold text-[#282C33]">{currentFolderTitle}</h1>

                <div className="flex flex-wrap items-center gap-2 text-xs">
                  {activeFolder !== 'trash' && (
                    <button
                      onClick={() => onCreateBlankBoard(activeCustomFolderId)}
                      className="px-3 py-1.5 rounded-lg bg-[#282C33] text-white font-semibold hover:bg-[#1a1d22] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5 text-[#FA7811]" /> Blank document
                    </button>
                  )}
                  {topDocuments.length > 0 && activeFolder !== 'trash' && onClearAllWorkspace && (
                    <button
                      onClick={() => {
                        if (window.confirm('Clear all documents and folders from your workspace? This cannot be undone.')) {
                          onClearAllWorkspace();
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg border border-red-200 bg-red-50 text-red-700 font-semibold hover:bg-red-100 flex items-center gap-1.5 whitespace-nowrap"
                      title="Clear all documents and folders"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Clear All
                    </button>
                  )}
                  {activeFolder === 'google-drive' && onOpenDriveManager && (
                    <button
                      onClick={onOpenDriveManager}
                      className="px-3 py-1.5 rounded-lg bg-[#2888FA] text-white font-semibold hover:bg-[#1071E5] flex items-center gap-1.5 whitespace-nowrap"
                    >
                      <Cloud className="w-3.5 h-3.5" /> Manage Drive Folders
                    </button>
                  )}
                  <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                    className="rounded-lg border border-[#DFE3E8] bg-white px-2.5 py-1.5 font-medium outline-none"
                  >
                    <option value="updated">Last modified</option>
                    <option value="title">Name (A-Z)</option>
                    <option value="created">Date created</option>
                  </select>

                  <div className="flex rounded-lg border border-[#DFE3E8] bg-white overflow-hidden">
                    <button
                      onClick={() => setViewLayout('grid')}
                      className={`p-1.5 ${viewLayout === 'grid' ? 'bg-[#F2F3F5] text-[#282C33]' : 'text-[#6B7280]'}`}
                      title="Grid View"
                    >
                      <Grid className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => setViewLayout('list')}
                      className={`p-1.5 ${viewLayout === 'list' ? 'bg-[#F2F3F5] text-[#282C33]' : 'text-[#6B7280]'}`}
                      title="List View"
                    >
                      <List className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              {filteredDocuments.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-[#CED4DB] bg-white p-12 text-center">
                  <p className="text-sm font-semibold text-[#4B5563]">No documents in {currentFolderTitle}</p>
                  {activeFolder !== 'trash' && (
                    <button
                      onClick={() => onCreateBlankBoard(activeCustomFolderId)}
                      className="mt-3 px-4 py-2 rounded-lg bg-[#282C33] text-white text-xs font-semibold"
                    >
                      + Create Blank Document
                    </button>
                  )}
                </div>
              ) : viewLayout === 'grid' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {filteredDocuments.map((doc) => {
                    const docNodes = allNodes.filter((n) => n.boardId === doc.id);
                    const docConns = allConnectors.filter((c) => c.boardId === doc.id);
                    return (
                      <div
                        key={doc.id}
                        className="group rounded-xl border border-[#DFE3E8] hover:border-[#FA7811] bg-white shadow-xs hover:shadow-lg transition-all flex flex-col relative"
                      >
                        {/* Live SVG Thumbnail */}
                        <div
                          role={doc.trashed ? undefined : 'button'}
                          tabIndex={doc.trashed ? undefined : 0}
                          onClick={() => !doc.trashed && onOpenBoard(doc.id)}
                          onKeyDown={(e) => {
                            if (!doc.trashed && (e.key === 'Enter' || e.key === ' ')) {
                              e.preventDefault();
                              onOpenBoard(doc.id);
                            }
                          }}
                          className={`h-40 rounded-t-xl bg-[#FAFBFC] border-b border-[#F2F3F5] p-3 relative overflow-hidden ${
                            doc.trashed ? 'cursor-default' : 'cursor-pointer'
                          }`}
                        >
                          <DocumentThumbnail nodes={docNodes} connectors={docConns} />
                          {!doc.trashed && (
                            <div className="absolute inset-0 bg-[#282C33]/35 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                              <span className="px-4 py-1.5 rounded-lg bg-white text-[#282C33] font-bold text-xs shadow">
                                Open
                              </span>
                            </div>
                          )}
                          {!doc.trashed && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onToggleStar(doc.id);
                              }}
                              aria-label={doc.starred ? `Unstar ${doc.title}` : `Star ${doc.title}`}
                              className={`absolute top-2.5 right-2.5 p-1 rounded-full bg-white/90 shadow ${
                                doc.starred ? 'text-[#FA7811]' : 'text-[#9CA3AF] opacity-0 group-hover:opacity-100 group-focus-within:opacity-100'
                              }`}
                              title={doc.starred ? 'Unstar document' : 'Star document'}
                            >
                              <Star className={`w-3.5 h-3.5 ${doc.starred ? 'fill-current' : ''}`} />
                            </button>
                          )}
                        </div>

                        {/* Card Footer */}
                        <div className="p-3 flex items-center justify-between gap-2">
                          <div
                            className={`min-w-0 flex-1 ${doc.trashed ? 'cursor-default' : 'cursor-pointer'}`}
                            onClick={() => !doc.trashed && onOpenBoard(doc.id)}
                          >
                            <div className="flex items-center gap-1.5">
                              <AtlasIconMark size={14} />
                              <span className="font-bold text-xs text-[#282C33] truncate">
                                {doc.title}
                              </span>
                            </div>
                            <div className="text-[11px] text-[#6B7280] mt-0.5 flex items-center gap-1.5">
                              <span>Edited {new Date(doc.updatedAt).toLocaleDateString()}</span>
                              {doc.driveFileId && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-blue-50 text-[#2888FA] font-semibold text-[10px]">
                                  <Cloud className="w-2.5 h-2.5" /> Drive
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="relative" onPointerDown={(e) => e.stopPropagation()}>
                            <button
                              onClick={() => {
                                const next = openMenuBoardId === doc.id ? null : doc.id;
                                closeAllMenus();
                                setOpenMenuBoardId(next);
                              }}
                              aria-label={`Actions for ${doc.title}`}
                              className="p-1.5 rounded-lg hover:bg-[#F2F3F5] text-[#6B7280]"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                            {openMenuBoardId === doc.id && (
                              <div className="absolute right-0 bottom-8 w-44 rounded-xl border border-[#DFE3E8] bg-white shadow-2xl py-1 z-40 text-xs">
                                {!doc.trashed ? (
                                  <>
                                    <button
                                      onClick={() => {
                                        setOpenMenuBoardId(null);
                                        setRenameTarget(doc);
                                        setRenameText(doc.title);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-[#FAFBFC] text-left"
                                    >
                                      Rename
                                    </button>
                                    <button
                                      onClick={() => {
                                        setOpenMenuBoardId(null);
                                        setCopiedShareId(false);
                                        setShareModalBoard(doc);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-[#FAFBFC] text-left flex items-center gap-1.5"
                                    >
                                      <Share2 className="w-3.5 h-3.5" /> Share Link
                                    </button>
                                    <button
                                      onClick={() => {
                                        setOpenMenuBoardId(null);
                                        onDuplicateBoard(doc.id);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-[#FAFBFC] text-left flex items-center gap-1.5"
                                    >
                                      <Copy className="w-3.5 h-3.5" /> Duplicate
                                    </button>
                                    <button
                                      onClick={() => {
                                        setOpenMenuBoardId(null);
                                        setMoveTarget(doc);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-[#FAFBFC] text-left"
                                    >
                                      Move to folder
                                    </button>
                                    <hr className="my-1 border-[#F2F3F5]" />
                                    <button
                                      onClick={() => {
                                        setOpenMenuBoardId(null);
                                        onTrashBoard(doc.id, true);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-rose-50 text-rose-600 text-left"
                                    >
                                      Move to Trash
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      onClick={() => {
                                        setOpenMenuBoardId(null);
                                        onTrashBoard(doc.id, false);
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-[#FAFBFC] text-left flex items-center gap-1.5"
                                    >
                                      <RotateCcw className="w-3.5 h-3.5" /> Restore
                                    </button>
                                    <button
                                      onClick={() => {
                                        setOpenMenuBoardId(null);
                                        if (window.confirm(`Permanently delete "${doc.title}"? This cannot be undone.`)) {
                                          onDeleteBoardForever(doc.id);
                                        }
                                      }}
                                      className="w-full px-3 py-1.5 hover:bg-rose-50 text-rose-600 text-left"
                                    >
                                      Delete Forever
                                    </button>
                                  </>
                                )}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-xl border border-[#DFE3E8] bg-white overflow-visible">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAFBFC] border-b border-[#DFE3E8] text-[#6B7280]">
                      <tr>
                        <th className="px-4 py-2.5 font-semibold">Name</th>
                        <th className="px-4 py-2.5 font-semibold">Sharing</th>
                        <th className="px-4 py-2.5 font-semibold">Last Modified</th>
                        <th className="px-4 py-2.5 font-semibold text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredDocuments.map((doc) => (
                        <tr
                          key={doc.id}
                          onClick={() => !doc.trashed && onOpenBoard(doc.id)}
                          className={`border-b border-[#F2F3F5] hover:bg-[#FAFBFC] ${doc.trashed ? 'cursor-default' : 'cursor-pointer'}`}
                        >
                          <td className="px-4 py-3 font-semibold">
                            <div className="flex items-center gap-2">
                              <AtlasIconMark size={15} />
                              <span className="truncate">{doc.title}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-[#6B7280]">
                            {doc.shared ? (doc.sharePermission === 'VIEW' ? 'View only link' : 'Shared link') : 'Private'}
                          </td>
                          <td className="px-4 py-3 text-[#6B7280]">{new Date(doc.updatedAt).toLocaleString()}</td>
                          <td className="px-4 py-3 text-right" onClick={(e) => e.stopPropagation()}>
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {!doc.trashed ? (
                                <>
                                  <button
                                    onClick={() => onToggleStar(doc.id)}
                                    aria-label={doc.starred ? `Unstar ${doc.title}` : `Star ${doc.title}`}
                                    className="p-1 text-[#FA7811]"
                                  >
                                    <Star className={`w-4 h-4 ${doc.starred ? 'fill-current' : 'text-[#9CA3AF]'}`} />
                                  </button>
                                  <button
                                    onClick={() => {
                                      setRenameTarget(doc);
                                      setRenameText(doc.title);
                                    }}
                                    className="px-2 py-0.5 rounded hover:bg-[#F2F3F5] text-[#4B5563]"
                                  >
                                    Rename
                                  </button>
                                  <button
                                    onClick={() => setMoveTarget(doc)}
                                    className="px-2 py-0.5 rounded hover:bg-[#F2F3F5] text-[#4B5563]"
                                  >
                                    Move
                                  </button>
                                  <button
                                    onClick={() => onTrashBoard(doc.id, true)}
                                    aria-label={`Move ${doc.title} to Trash`}
                                    className="p-1 text-[#6B7280] hover:text-rose-600"
                                  >
                                    <Trash2 className="w-4 h-4" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    onClick={() => onTrashBoard(doc.id, false)}
                                    aria-label={`Restore ${doc.title}`}
                                    className="px-2 py-1 rounded hover:bg-[#F2F3F5] text-[#282C33] inline-flex items-center gap-1"
                                  >
                                    <RotateCcw className="w-3.5 h-3.5" /> Restore
                                  </button>
                                  <button
                                    onClick={() => {
                                      if (window.confirm(`Permanently delete "${doc.title}"? This cannot be undone.`)) {
                                        onDeleteBoardForever(doc.id);
                                      }
                                    }}
                                    className="px-2 py-1 rounded hover:bg-rose-50 text-rose-600 font-semibold"
                                  >
                                    Delete Forever
                                  </button>
                                </>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}
        </main>
      </div>

      {/* Share Link Modal */}
      {shareModalBoard && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setShareModalBoard(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl space-y-3">
            <h3 className="font-bold text-base text-[#282C33]">Share &ldquo;{shareModalBoard.title}&rdquo;</h3>
            <p className="text-xs text-[#4B5563]">
              Open this document to copy a full snapshot share link, or copy a direct link below:
            </p>
            <div className="flex gap-2">
              <input
                readOnly
                value={`${typeof window !== 'undefined' ? window.location.origin : 'https://atlasboard-black.vercel.app'}/#/document/${shareModalBoard.id}?share=1&perm=${
                  shareModalBoard.sharePermission === 'VIEW' ? 'view' : 'edit'
                }`}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 min-w-0 rounded-lg border border-[#CED4DB] bg-[#FAFBFC] px-2.5 py-1.5 text-xs font-mono text-[#282C33]"
              />
              <button
                onClick={() => {
                  const link = `${typeof window !== 'undefined' ? window.location.origin : 'https://atlasboard-black.vercel.app'}/#/document/${shareModalBoard.id}?share=1&perm=${
                    shareModalBoard.sharePermission === 'VIEW' ? 'view' : 'edit'
                  }`;
                  void navigator.clipboard?.writeText(link);
                  setCopiedShareId(true);
                }}
                className="px-3 py-1.5 rounded-lg bg-[#2888FA] hover:bg-[#1071E5] text-white text-xs font-semibold flex items-center gap-1 shrink-0"
              >
                {copiedShareId ? <><Check className="w-3.5 h-3.5" /> Copied</> : 'Copy Link'}
              </button>
            </div>
            <div className="pt-1 flex justify-between items-center gap-2">
              <button
                onClick={() => {
                  const id = shareModalBoard.id;
                  setShareModalBoard(null);
                  onOpenBoard(id);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-[#282C33] text-white text-xs font-semibold"
              >
                Open Document
              </button>
              <button onClick={() => setShareModalBoard(null)} className="px-4 py-1.5 rounded-lg border border-[#CED4DB] text-xs font-semibold">
                Done
              </button>
            </div>
          </div>
        </div>
      )}

      {/* New Folder Modal */}
      {newFolderModal && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => {
            setNewFolderModal(false);
            setNewFolderName('');
          }}
        >
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl max-w-xs w-full p-5 shadow-2xl">
            <h3 className="font-bold text-sm mb-3">Create New Folder</h3>
            <input
              autoFocus
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newFolderName.trim()) {
                  onCreateFolder(newFolderName.trim());
                  setNewFolderName('');
                  setNewFolderModal(false);
                }
              }}
              className="w-full rounded border border-[#CED4DB] px-3 py-2 text-xs outline-none focus:border-[#282C33]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  setNewFolderModal(false);
                  setNewFolderName('');
                }}
                className="px-3 py-1.5 rounded border border-[#CED4DB] text-xs"
              >
                Cancel
              </button>
              <button
                disabled={!newFolderName.trim()}
                onClick={() => {
                  if (newFolderName.trim()) {
                    onCreateFolder(newFolderName.trim());
                    setNewFolderName('');
                    setNewFolderModal(false);
                  }
                }}
                className="px-3 py-1.5 rounded bg-[#282C33] text-white text-xs font-semibold disabled:opacity-40"
              >
                Create
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renameTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setRenameTarget(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl max-w-xs w-full p-5 shadow-2xl">
            <h3 className="font-bold text-sm mb-3">Rename Document</h3>
            <input
              autoFocus
              value={renameText}
              onChange={(e) => setRenameText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && renameText.trim()) {
                  onRenameBoard(renameTarget.id, renameText.trim());
                  setRenameTarget(null);
                }
              }}
              className="w-full rounded border border-[#CED4DB] px-3 py-2 text-xs outline-none focus:border-[#282C33]"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button onClick={() => setRenameTarget(null)} className="px-3 py-1.5 rounded border border-[#CED4DB] text-xs">Cancel</button>
              <button
                disabled={!renameText.trim()}
                onClick={() => {
                  if (renameText.trim()) {
                    onRenameBoard(renameTarget.id, renameText.trim());
                    setRenameTarget(null);
                  }
                }}
                className="px-3 py-1.5 rounded bg-[#282C33] text-white text-xs font-semibold disabled:opacity-40"
              >
                Save
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Move to Folder Modal */}
      {moveTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setMoveTarget(null)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl max-w-xs w-full p-5 shadow-2xl flex flex-col gap-2">
            <h3 className="font-bold text-sm truncate">Move &ldquo;{moveTarget.title}&rdquo;</h3>
            <button
              onClick={() => {
                onMoveBoardToFolder(moveTarget.id, null);
                setMoveTarget(null);
              }}
              className={`px-3 py-2 rounded-lg border text-left text-xs font-medium ${
                !moveTarget.folderId ? 'border-[#FA7811] bg-[#FFF7ED] text-[#AB4200]' : 'border-[#DFE3E8] hover:bg-[#FAFBFC]'
              }`}
            >
              My Documents (Root)
            </button>
            {folders
              .filter((f) => f.ownerId === user.id)
              .map((f) => (
                <button
                  key={f.id}
                  onClick={() => {
                    onMoveBoardToFolder(moveTarget.id, f.id);
                    setMoveTarget(null);
                  }}
                  className={`px-3 py-2 rounded-lg border text-left text-xs font-medium flex items-center gap-2 ${
                    moveTarget.folderId === f.id ? 'border-[#FA7811] bg-[#FFF7ED] text-[#AB4200]' : 'border-[#DFE3E8] hover:bg-[#FAFBFC]'
                  }`}
                >
                  <FolderIcon className="w-3.5 h-3.5" style={{ color: f.colorHex }} />
                  <span className="truncate">{f.name}</span>
                </button>
              ))}
            <div className="pt-2 flex justify-end">
              <button onClick={() => setMoveTarget(null)} className="px-3 py-1.5 rounded border border-[#CED4DB] text-xs">
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Home Help Modal */}
      {showHomeHelp && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setShowHomeHelp(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl max-w-md w-full p-5 shadow-2xl space-y-3 text-xs">
            <h3 className="font-bold text-base text-[#282C33]">AtlasBoard Quick Guide</h3>
            <ul className="space-y-1.5 text-[#4B5563]">
              <li>• Click <strong>+ New</strong> or <strong>+ Blank document</strong> to start diagramming.</li>
              <li>• Left-click drag selects items; Right-click drag moves the canvas.</li>
              <li>• Hover any shape to drag connection arrows from its 4 blue ports.</li>
              <li>• Connect Google Drive in the sidebar footer to auto-sync boards &amp; folders.</li>
            </ul>
            <div className="flex justify-end pt-1">
              <button onClick={() => setShowHomeHelp(false)} className="px-4 py-1.5 rounded bg-[#282C33] text-white font-semibold">
                Got it
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

const DocumentThumbnail: React.FC<{ nodes: CanvasNode[]; connectors: BoardConnector[] }> = ({
  nodes,
  connectors,
}) => {
  const safeNodes = nodes.filter(
    (n) =>
      Number.isFinite(n.x) &&
      Number.isFinite(n.y) &&
      Number.isFinite(n.width) &&
      Number.isFinite(n.height),
  );
  if (safeNodes.length === 0) {
    return (
      <div className="w-full h-full flex items-center justify-center text-[11px] text-[#9CA3AF]">
        Empty diagram
      </div>
    );
  }
  const rawMinX = Math.min(...safeNodes.map((n) => n.x)) - 20;
  const rawMinY = Math.min(...safeNodes.map((n) => n.y)) - 20;
  const rawMaxX = Math.max(...safeNodes.map((n) => n.x + n.width)) + 20;
  const rawMaxY = Math.max(...safeNodes.map((n) => n.y + n.height)) + 20;
  const rawW = rawMaxX - rawMinX;
  const rawH = rawMaxY - rawMinY;
  const w = Math.max(200, rawW);
  const h = Math.max(140, rawH);
  const minX = rawMinX - (w - rawW) / 2;
  const minY = rawMinY - (h - rawH) / 2;
  const byId = new Map(safeNodes.map((n) => [n.id, n]));

  return (
    <svg className="w-full h-full" viewBox={`${minX} ${minY} ${w} ${h}`} preserveAspectRatio="xMidYMid meet">
      {connectors.map((c) => {
        const a = byId.get(c.fromNodeId);
        const b = byId.get(c.toNodeId);
        if (!a || !b) return null;
        return (
          <line
            key={c.id}
            x1={a.x + a.width / 2}
            y1={a.y + a.height / 2}
            x2={b.x + b.width / 2}
            y2={b.y + b.height / 2}
            stroke={c.colorHex}
            strokeWidth={1.5}
            vectorEffect="non-scaling-stroke"
          />
        );
      })}
      {safeNodes.map((n) => (
        <rect
          key={n.id}
          x={n.x}
          y={n.y}
          width={n.width}
          height={n.height}
          rx={8}
          fill="#FFFFFF"
          stroke={n.colorHex}
          strokeWidth={1.75}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </svg>
  );
};
