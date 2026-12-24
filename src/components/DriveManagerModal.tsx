import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ChevronRight,
  Cloud,
  Download,
  ExternalLink,
  Folder as FolderIcon,
  FolderPlus,
  MoveRight,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { Board } from '../types';
import {
  DriveBoardFileSummary,
  DriveFolderItem,
  createDriveFolder,
  deleteDriveBoardFile,
  getValidDriveAccessToken,
  listDriveFolderContents,
  moveDriveItem,
  renameDriveItem,
} from '../services/googleDrive';

interface DriveManagerModalProps {
  driveConnected: boolean;
  autoSyncEnabled: boolean;
  activeBoard: Board | null;
  onToggleAutoSync: () => void;
  onConnectDrive: () => Promise<void>;
  onSyncAllToDrive: () => Promise<void>;
  onImportDriveFile: (fileId: string) => Promise<void>;
  onSelectBoardFolderForSync: (folderId: string | null) => Promise<void>;
  onClose: () => void;
}

export const DriveManagerModal: React.FC<DriveManagerModalProps> = ({
  driveConnected,
  autoSyncEnabled,
  activeBoard,
  onToggleAutoSync,
  onConnectDrive,
  onSyncAllToDrive,
  onImportDriveFile,
  onSelectBoardFolderForSync,
  onClose,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rootFolderId, setRootFolderId] = useState<string>('');
  const [currentFolderId, setCurrentFolderId] = useState<string>('');
  const [breadcrumbs, setBreadcrumbs] = useState<Array<{ id: string; name: string }>>([]);
  const [folders, setFolders] = useState<DriveFolderItem[]>([]);
  const [files, setFiles] = useState<DriveBoardFileSummary[]>([]);
  const [newFolderName, setNewFolderName] = useState('');
  const [creatingFolder, setCreatingFolder] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [movingFile, setMovingFile] = useState<DriveBoardFileSummary | null>(null);
  const loadSeqRef = useRef(0);
  const renameCommitRef = useRef(false);

  const loadFolder = useCallback(async (targetId?: string, trail?: Array<{ id: string; name: string }>) => {
    const tok = getValidDriveAccessToken();
    if (!tok) {
      setError('Google Drive session expired. Please reconnect Google Drive.');
      return;
    }
    const seq = ++loadSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const res = await listDriveFolderContents(tok, targetId);
      if (seq !== loadSeqRef.current) return;
      setRootFolderId(res.rootFolderId);
      setCurrentFolderId(res.currentFolderId);
      setFolders(res.folders);
      setFiles(res.files);
      if (trail) {
        setBreadcrumbs(trail);
      } else if (!targetId) {
        setBreadcrumbs([{ id: res.rootFolderId, name: 'AtlasBoard (Drive)' }]);
      }
    } catch (e) {
      if (seq === loadSeqRef.current) setError((e as Error).message);
    } finally {
      if (seq === loadSeqRef.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (driveConnected) void loadFolder();
  }, [driveConnected, loadFolder]);

  const handleCreateFolder = async () => {
    const tok = getValidDriveAccessToken();
    if (!tok || !newFolderName.trim()) return;
    setLoading(true);
    try {
      await createDriveFolder(tok, newFolderName.trim(), currentFolderId || rootFolderId);
      setNewFolderName('');
      setCreatingFolder(false);
      await loadFolder(currentFolderId, breadcrumbs);
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  };

  const handleRename = async (id: string) => {
    if (renameCommitRef.current) return;
    const tok = getValidDriveAccessToken();
    if (!tok || !renameDraft.trim()) {
      setRenamingId(null);
      return;
    }
    renameCommitRef.current = true;
    setLoading(true);
    try {
      await renameDriveItem(tok, id, renameDraft.trim());
      setRenamingId(null);
      await loadFolder(currentFolderId, breadcrumbs);
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    } finally {
      renameCommitRef.current = false;
    }
  };

  const handleDelete = async (id: string, label: string) => {
    if (!window.confirm(`Delete "${label}" from Google Drive?`)) return;
    const tok = getValidDriveAccessToken();
    if (!tok) return;
    setLoading(true);
    try {
      await deleteDriveBoardFile(tok, id);
      if (movingFile?.id === id) setMovingFile(null);
      await loadFolder(currentFolderId, breadcrumbs);
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  };

  const handleMove = async (targetFolderId: string) => {
    const tok = getValidDriveAccessToken();
    if (!tok || !movingFile) return;
    setLoading(true);
    try {
      await moveDriveItem(tok, movingFile.id, targetFolderId, movingFile.parents);
      setMovingFile(null);
      await loadFolder(currentFolderId, breadcrumbs);
    } catch (e) {
      setError((e as Error).message);
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white text-[#282C33] rounded-2xl max-w-2xl w-full max-h-[85vh] shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-[#DFE3E8] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Cloud className="w-5 h-5 text-[#2888FA]" />
            <div>
              <h3 className="font-bold text-base">Google Drive Workspace Manager</h3>
              <p className="text-[11px] text-[#6B7280]">
                Auto-sync boards and manage your Google Drive folders directly inside AtlasBoard
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[#F2F3F5]">
            <X className="w-4 h-4" />
          </button>
        </div>

        {!driveConnected ? (
          <div className="p-8 text-center space-y-3">
            <Cloud className="w-10 h-10 text-[#2888FA] mx-auto" />
            <h4 className="font-bold text-sm">Connect Google Drive to Auto-Sync &amp; Manage Folders</h4>
            <p className="text-[#6B7280] max-w-md mx-auto">
              Sign in with Google once to enable automatic background sync and organize all folders &amp; AtlasBoard files inside your Drive.
            </p>
            <button
              onClick={() => void onConnectDrive()}
              className="px-4 py-2 rounded-lg bg-[#2888FA] text-white font-semibold hover:bg-[#1071E5]"
            >
              Connect Google Drive
            </button>
          </div>
        ) : (
          <>
            {/* Auto-Sync & Actions Toolbar */}
            <div className="px-6 py-3 bg-[#FAFBFC] border-b border-[#DFE3E8] flex flex-wrap items-center justify-between gap-2">
              <label className="flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSyncEnabled}
                  onChange={onToggleAutoSync}
                  className="accent-[#2888FA] w-3.5 h-3.5"
                />
                <span>Auto-sync edits to Google Drive</span>
              </label>

              <div className="flex items-center gap-2">
                {activeBoard && (
                  <button
                    disabled={loading}
                    onClick={async () => {
                      setLoading(true);
                      try {
                        await onSelectBoardFolderForSync(currentFolderId || null);
                        await loadFolder(currentFolderId, breadcrumbs);
                      } finally {
                        setLoading(false);
                      }
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-[#CED4DB] bg-white hover:bg-[#F2F3F5] font-medium max-w-[200px] truncate disabled:opacity-50"
                  >
                    Save &ldquo;{activeBoard.title}&rdquo; Here
                  </button>
                )}
                <button
                  onClick={() => setCreatingFolder((v) => !v)}
                  className="px-2.5 py-1.5 rounded-lg border border-[#CED4DB] bg-white hover:bg-[#F2F3F5] font-semibold flex items-center gap-1"
                >
                  <FolderPlus className="w-3.5 h-3.5 text-[#FA7811]" /> New Folder
                </button>
                <button
                  onClick={async () => {
                    setLoading(true);
                    try {
                      await onSyncAllToDrive();
                      await loadFolder(currentFolderId, breadcrumbs);
                    } catch (e) {
                      setError((e as Error).message);
                    } finally {
                      setLoading(false);
                    }
                  }}
                  disabled={loading}
                  className="px-2.5 py-1.5 rounded-lg bg-[#282C33] text-white font-semibold hover:bg-[#111318] flex items-center gap-1 disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Sync Now
                </button>
              </div>
            </div>

            {/* Breadcrumbs */}
            <div className="px-6 py-2 border-b border-[#F2F3F5] flex items-center gap-1 overflow-x-auto">
              {breadcrumbs.map((bc, idx) => (
                <React.Fragment key={bc.id}>
                  {idx > 0 && <ChevronRight className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0" />}
                  <button
                    onClick={() => void loadFolder(bc.id, breadcrumbs.slice(0, idx + 1))}
                    className={`px-1.5 py-0.5 rounded hover:bg-[#F2F3F5] whitespace-nowrap shrink-0 ${
                      idx === breadcrumbs.length - 1 ? 'font-bold text-[#282C33]' : 'text-[#2888FA]'
                    }`}
                  >
                    {bc.name}
                  </button>
                </React.Fragment>
              ))}
            </div>

            {creatingFolder && (
              <div className="px-6 py-2.5 bg-[#FFF7ED] border-b border-[#FCD5A7] flex items-center gap-2">
                <input
                  autoFocus
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void handleCreateFolder();
                  }}
                  placeholder="Enter new Google Drive folder name..."
                  className="flex-1 rounded-lg border border-[#CED4DB] bg-white px-2.5 py-1 outline-none focus:border-[#2888FA]"
                />
                <button
                  onClick={() => void handleCreateFolder()}
                  className="px-3 py-1 rounded-lg bg-[#FA7811] text-white font-semibold"
                >
                  Create
                </button>
                <button onClick={() => setCreatingFolder(false)} className="px-2 py-1 text-[#6B7280]">
                  Cancel
                </button>
              </div>
            )}

            {error && (
              <div className="mx-6 mt-3 px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 font-medium">
                {error}
              </div>
            )}

            {/* Folder & File Browser */}
            <div className="flex-1 overflow-y-auto p-6 space-y-4">
              {/* Folders */}
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] mb-2">
                  Folders ({folders.length})
                </h4>
                {folders.length === 0 ? (
                  <p className="text-[#9CA3AF] italic">No subfolders in this folder.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {folders.map((folder) => (
                      <div
                        key={folder.id}
                        className="rounded-xl border border-[#DFE3E8] hover:border-[#2888FA] px-3 py-2.5 flex items-center justify-between gap-2 bg-white"
                      >
                        {renamingId === folder.id ? (
                          <input
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onBlur={() => void handleRename(folder.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleRename(folder.id);
                              if (e.key === 'Escape') {
                                renameCommitRef.current = true;
                                setRenamingId(null);
                              }
                            }}
                            className="flex-1 rounded border border-[#2888FA] px-1.5 py-0.5 outline-none"
                          />
                        ) : (
                          <button
                            onClick={() =>
                              void loadFolder(folder.id, [...breadcrumbs, { id: folder.id, name: folder.name }])
                            }
                            className="flex items-center gap-2 flex-1 min-w-0 text-left font-semibold hover:text-[#2888FA]"
                          >
                            <FolderIcon className="w-4 h-4 text-[#F59E0B] shrink-0" />
                            <span className="truncate">{folder.name}</span>
                          </button>
                        )}
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            onClick={() => {
                              setRenamingId(folder.id);
                              setRenameDraft(folder.name);
                            }}
                            className="p-1 rounded hover:bg-[#F2F3F5] text-[#6B7280]"
                            title="Rename folder"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => void handleDelete(folder.id, folder.name)}
                            className="p-1 rounded hover:bg-rose-50 text-rose-500"
                            title="Delete folder"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Files */}
              <div>
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#6B7280] mb-2">
                  Files ({files.length})
                </h4>
                {files.length === 0 ? (
                  <p className="text-[#9CA3AF] italic">No files in this folder yet.</p>
                ) : (
                  <div className="divide-y divide-[#F2F3F5] border border-[#DFE3E8] rounded-xl overflow-hidden">
                    {files.map((file) => (
                      <div key={file.id} className="px-3.5 py-2.5 flex items-center justify-between gap-2 bg-white hover:bg-[#FAFBFC]">
                        {renamingId === file.id ? (
                          <input
                            autoFocus
                            value={renameDraft}
                            onChange={(e) => setRenameDraft(e.target.value)}
                            onBlur={() => void handleRename(file.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') void handleRename(file.id);
                              if (e.key === 'Escape') {
                                renameCommitRef.current = true;
                                setRenamingId(null);
                              }
                            }}
                            className="flex-1 rounded border border-[#2888FA] px-2 py-0.5 outline-none"
                          />
                        ) : (
                          <div className="min-w-0 flex-1">
                            <div className="font-semibold truncate">{file.name}</div>
                            <div className="text-[10.5px] text-[#6B7280]">
                              Updated {new Date(file.modifiedTime).toLocaleString()}
                            </div>
                          </div>
                        )}
                        <div className="flex items-center gap-1 shrink-0">
                          {file.name.endsWith('.atlas.json') && (
                            <button
                              onClick={() => void onImportDriveFile(file.id)}
                              className="px-2 py-1 rounded bg-[#2888FA]/10 text-[#1071E5] hover:bg-[#2888FA]/20 font-semibold flex items-center gap-1"
                              title="Open board from Drive"
                            >
                              <Download className="w-3 h-3" /> Open
                            </button>
                          )}
                          <button
                            onClick={() => setMovingFile(file)}
                            className="p-1.5 rounded hover:bg-[#F2F3F5] text-[#4B5563]"
                            title="Move to folder"
                          >
                            <MoveRight className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => {
                              setRenamingId(file.id);
                              setRenameDraft(file.name);
                            }}
                            className="p-1.5 rounded hover:bg-[#F2F3F5] text-[#6B7280]"
                            title="Rename"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          {file.webViewLink && (
                            <a
                              href={file.webViewLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="p-1.5 rounded hover:bg-[#F2F3F5] text-[#4B5563]"
                              title="Open in Google Drive"
                            >
                              <ExternalLink className="w-3.5 h-3.5" />
                            </a>
                          )}
                          <button
                            onClick={() => void handleDelete(file.id, file.name)}
                            className="p-1.5 rounded hover:bg-rose-50 text-rose-500"
                            title="Delete from Drive"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {movingFile && (
                <div className="p-3 rounded-xl border border-[#2888FA] bg-[#EFF6FF] space-y-2">
                  <div className="flex items-center justify-between font-bold text-[#1E40AF]">
                    <span>Move "{movingFile.name}" to:</span>
                    <button onClick={() => setMovingFile(null)}><X className="w-3.5 h-3.5" /></button>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {breadcrumbs
                      .filter((bc) => bc.id !== currentFolderId)
                      .map((bc) => (
                        <button
                          key={bc.id}
                          onClick={() => void handleMove(bc.id)}
                          className="px-2.5 py-1 rounded bg-white border border-[#BFDBFE] hover:border-[#2888FA] font-semibold"
                        >
                          {bc.id === rootFolderId ? 'AtlasBoard (Root)' : bc.name}
                        </button>
                      ))}
                    {folders.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => void handleMove(f.id)}
                        className="px-2.5 py-1 rounded bg-white border border-[#BFDBFE] hover:border-[#2888FA] font-semibold"
                      >
                        {f.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
