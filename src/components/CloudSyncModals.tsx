import React, { useEffect, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Database,
  ExternalLink,
  KeyRound,
  Link2,
  RefreshCw,
  Share2,
  StickyNote,
  Users,
  X,
} from 'lucide-react';
import { Board, MIRO_STICKY_PALETTE } from '../types';
import { ToolTooltip } from './ToolTooltip';
import {
  clearDriveToken,
  getConfiguredGoogleClientId,
  hasGoogleClientId,
  setCustomGoogleClientId,
} from '../services/googleDrive';
import {
  getSupabaseConfig,
  isSupabaseConfigured,
  setCustomSupabaseConfig,
} from '../services/realtimeCollab';
import { GoogleIcon } from './AtlasBrand';

interface CloudSetupModalProps {
  driveConnected: boolean;
  onConnectDrive: () => Promise<void>;
  onSyncDrive: () => Promise<void>;
  onClose: () => void;
}

export const CloudSetupModal: React.FC<CloudSetupModalProps> = ({
  driveConnected,
  onConnectDrive,
  onSyncDrive,
  onClose,
}) => {
  const [googleClientId, setGoogleClientId] = useState(() => getConfiguredGoogleClientId());
  const supa = getSupabaseConfig();
  const [supabaseUrl, setSupabaseUrl] = useState(supa.url);
  const [supabaseAnonKey, setSupabaseAnonKey] = useState(supa.anonKey);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const originUrl = typeof window !== 'undefined' ? window.location.origin : 'https://atlasboard-black.vercel.app';

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-white text-[#282C33] rounded-2xl max-w-lg w-full p-6 shadow-2xl flex flex-col gap-5 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between border-b border-[#F2F3F5] pb-3">
          <div className="flex items-center gap-2">
            <Cloud className="w-5 h-5 text-[#2888FA]" />
            <h3 className="font-bold text-base">Google Drive & Real-Time Cloud Settings</h3>
          </div>
          <button onClick={onClose} className="p-1 rounded hover:bg-[#F2F3F5]">
            <X className="w-4 h-4 text-[#6B7280]" />
          </button>
        </div>

        {/* Google Drive Section */}
        <section className="rounded-xl border border-[#DFE3E8] bg-[#FAFBFC] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm">
              <GoogleIcon className="w-4 h-4" />
              <span>Google Sign-In & Google Drive Storage</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                driveConnected ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'
              }`}
            >
              {driveConnected ? 'Connected' : 'Not Connected'}
            </span>
          </div>
          <p className="text-xs text-[#4B5563]">
            Boards save as <code className="font-mono">.atlas.json</code> inside your Google Drive <code className="font-mono">AtlasBoard/</code> folder.
            Authorized origin: <code className="px-1 bg-white border rounded">{originUrl}</code>
          </p>
          <div>
            <label className="text-[11px] font-semibold text-[#4B5563] flex items-center gap-1">
              <KeyRound className="w-3 h-3" /> Google OAuth Client ID (Web Application)
            </label>
            <input
              value={googleClientId}
              onChange={(e) => setGoogleClientId(e.target.value)}
              placeholder="1234567890-xxxx.apps.googleusercontent.com"
              className="mt-1 w-full rounded-lg border border-[#CED4DB] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#2888FA]"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={async () => {
                setCustomGoogleClientId(googleClientId);
                if (hasGoogleClientId()) {
                  setBusy(true);
                  try {
                    await onConnectDrive();
                    setSavedMsg('Google Drive connected & synced!');
                  } catch (e) {
                    setSavedMsg((e as Error).message);
                  } finally {
                    setBusy(false);
                  }
                } else {
                  setSavedMsg('Saved Client ID. Enter a valid Google Client ID to connect Drive.');
                }
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#2888FA] hover:bg-[#1071E5] text-white text-xs font-semibold flex items-center gap-1.5"
            >
              <GoogleIcon className="w-3.5 h-3.5 bg-white rounded-full p-0.5" />
              {driveConnected ? 'Reconnect Google Drive' : 'Save & Connect Google Drive'}
            </button>
            {driveConnected && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    setBusy(true);
                    try {
                      await onSyncDrive();
                      setSavedMsg('Synced boards with Google Drive AtlasBoard/ folder.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg border border-[#CED4DB] bg-white hover:bg-[#F2F3F5] text-xs font-semibold flex items-center gap-1"
                >
                  <RefreshCw className="w-3.5 h-3.5 text-[#2888FA]" /> Sync Now
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearDriveToken();
                    setSavedMsg('Disconnected Google Drive token from this browser.');
                  }}
                  className="px-3 py-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 text-xs font-semibold"
                >
                  Disconnect
                </button>
              </>
            )}
            <a
              href="https://console.cloud.google.com/apis/credentials"
              target="_blank"
              rel="noreferrer"
              className="ml-auto text-[11px] text-[#2888FA] font-semibold inline-flex items-center gap-1 hover:underline"
            >
              Cloud Console <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </section>

        {/* Supabase Realtime Collaboration Section */}
        <section className="rounded-xl border border-[#DFE3E8] bg-[#FAFBFC] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold text-sm">
              <Database className="w-4 h-4 text-[#635DFF]" />
              <span>Multi-Device Live Collaboration (Supabase)</span>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                isSupabaseConfigured() ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'
              }`}
            >
              {isSupabaseConfigured() ? 'Cloud Realtime Active' : 'Multi-Tab Local Fallback'}
            </span>
          </div>
          <p className="text-xs text-[#4B5563]">
            Same-browser multi-tab collaboration works automatically. Add your free Supabase URL &amp; Anon Key (with <code className="font-mono">supabase_schema.sql</code>) to sync live cursors, reactions, and shared board links across devices.
          </p>
          <div className="grid grid-cols-1 gap-2">
            <input
              value={supabaseUrl}
              onChange={(e) => setSupabaseUrl(e.target.value)}
              placeholder="https://your-project.supabase.co"
              className="w-full rounded-lg border border-[#CED4DB] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#635DFF]"
            />
            <input
              value={supabaseAnonKey}
              onChange={(e) => setSupabaseAnonKey(e.target.value)}
              placeholder="Supabase Anon Public Key"
              className="w-full rounded-lg border border-[#CED4DB] bg-white px-3 py-1.5 text-xs outline-none focus:border-[#635DFF]"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setCustomSupabaseConfig(supabaseUrl, supabaseAnonKey);
                setSavedMsg('Saved Supabase settings. Re-open board to connect cloud realtime.');
              }}
              className="px-3.5 py-1.5 rounded-lg bg-[#282C33] hover:bg-[#1a1d22] text-white text-xs font-semibold"
            >
              Save Cloud Config
            </button>
          </div>
        </section>

        {savedMsg && (
          <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-800 flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            <span>{savedMsg}</span>
          </div>
        )}
      </div>
    </div>
  );
};

interface ShareBoardModalProps {
  board: Board;
  peerCount: number;
  cloudSynced: boolean;
  driveConnected: boolean;
  onToggleShared: (shared: boolean) => Promise<void>;
  onCopyLink: () => void;
  onCopyJoinCode: () => void;
  onSaveToDrive: () => Promise<void>;
  onClose: () => void;
}

export const ShareBoardModal: React.FC<ShareBoardModalProps> = ({
  board,
  peerCount,
  cloudSynced,
  driveConnected,
  onToggleShared,
  onCopyLink,
  onCopyJoinCode,
  onSaveToDrive,
  onClose,
}) => {
  const [busy, setBusy] = useState(false);
  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/#/document/${board.id}?share=1` : '';

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={onClose}>
      <div onClick={(e) => e.stopPropagation()} className="bg-white text-[#282C33] rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4">
        <div className="flex justify-between items-center gap-2">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <Share2 className="w-4 h-4 text-[#FA7811] shrink-0" />
            <h3 className="font-bold text-base truncate">Share &ldquo;{board.title}&rdquo;</h3>
          </div>
          <button onClick={onClose} aria-label="Close Share Modal" className="p-1 rounded hover:bg-[#F2F3F5] shrink-0">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-[#FAFBFC] border border-[#DFE3E8] p-3.5 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Users className="w-4 h-4 text-[#2888FA] shrink-0" />
            <div className="min-w-0">
              <div className="font-bold">Live Collaboration ({peerCount} active)</div>
              <div className="text-[11px] text-[#6B7280] truncate">
                {cloudSynced ? 'Published to Cloud' : isSupabaseConfigured() ? 'Enable Live sharing to sync online' : 'Live across open browser tabs'}
              </div>
            </div>
          </div>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onToggleShared(!board.shared);
              } finally {
                setBusy(false);
              }
            }}
            className={`px-3 py-1 rounded-full text-xs font-bold shrink-0 disabled:opacity-50 ${
              board.shared ? 'bg-emerald-500 text-white' : 'bg-[#282C33] text-white'
            }`}
          >
            {board.shared ? 'Live ON' : 'Go Live'}
          </button>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-semibold text-[#4B5563]">Shareable Board Link</label>
          <div className="flex gap-2">
            <input
              readOnly
              value={shareUrl}
              className="flex-1 min-w-0 rounded-lg border border-[#CED4DB] bg-[#FAFBFC] px-2.5 py-1.5 text-xs font-mono text-[#282C33]"
            />
            <button
              onClick={onCopyLink}
              className="px-3 py-1.5 rounded-lg bg-[#2888FA] text-white text-xs font-semibold flex items-center gap-1 shrink-0"
            >
              <Link2 className="w-3.5 h-3.5" /> Copy
            </button>
          </div>
        </div>

        <div className="space-y-2">
          <label className="text-xs font-semibold text-[#4B5563]">6-Digit Join ID</label>
          <div className="p-3 rounded-xl bg-[#FAFBFC] border border-[#DFE3E8] flex items-center justify-between">
            <span className="font-mono font-bold text-lg tracking-wider">{board.joinCode || 'Pending'}</span>
            <button
              disabled={!board.joinCode}
              onClick={onCopyJoinCode}
              className="px-3 py-1 rounded-lg bg-[#282C33] text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-40"
            >
              <Copy className="w-3.5 h-3.5" /> Copy ID
            </button>
          </div>
        </div>

        <div className="pt-2 border-t border-[#F2F3F5] flex items-center justify-between gap-2 text-xs">
          <span className="text-[#6B7280] flex items-center gap-1.5">
            <Cloud className="w-3.5 h-3.5 text-[#2888FA] shrink-0" />
            {driveConnected ? 'Google Drive connected' : 'Connect Google Drive to backup'}
          </span>
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              try {
                await onSaveToDrive();
              } finally {
                setBusy(false);
              }
            }}
            className="px-3 py-1.5 rounded-lg border border-[#CED4DB] hover:bg-[#FAFBFC] font-semibold text-[#282C33] shrink-0 disabled:opacity-50"
          >
            Save to Drive Folder
          </button>
        </div>
      </div>
    </div>
  );
};

interface MiroStickyPopoverProps {
  onPickStickyColor: (hex: string) => void;
  onBulkCreateStickies: (lines: string[], hex: string) => void;
  onClose: () => void;
}

export const MiroStickyPopover: React.FC<MiroStickyPopoverProps> = ({
  onPickStickyColor,
  onBulkCreateStickies,
  onClose,
}) => {
  const [bulkMode, setBulkMode] = useState(false);
  const [bulkHex, setBulkHex] = useState<string>(MIRO_STICKY_PALETTE[0]);
  const [bulkText, setBulkText] = useState('User Interviews\nWireframes\nUsability Testing\nLaunch Checklist');

  return (
    <div
      onPointerDown={(e) => e.stopPropagation()}
      className="absolute left-14 top-16 z-40 w-60 rounded-xl bg-white border border-[#DFE3E8] shadow-2xl p-3 text-[#282C33]"
    >
      <div className="flex items-center justify-between mb-2">
        <span className="text-xs font-bold flex items-center gap-1.5">
          <StickyNote className="w-3.5 h-3.5 text-[#F59E0B]" /> Sticky Notes
        </span>
        <button onClick={onClose} className="text-[#6B7280] hover:text-[#282C33]">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {!bulkMode ? (
        <>
          <div className="grid grid-cols-6 gap-1.5 mb-2.5">
            {MIRO_STICKY_PALETTE.map((hex, idx) => (
              <ToolTooltip key={hex} label="Sticky Note (Click board)" shortcut={idx === 0 ? 'N' : `${idx + 1}`} position="top">
                <button
                  onClick={() => {
                    onPickStickyColor(hex);
                    onClose();
                  }}
                  style={{ backgroundColor: hex }}
                  className="w-7 h-7 rounded shadow-xs border border-black/15 hover:scale-110 transition-transform"
                  aria-label={`Add Sticky Note (${hex})`}
                />
              </ToolTooltip>
            ))}
          </div>
          <ToolTooltip label="Create Multiple Stickies" shortcut="Shift+N" position="bottom" className="w-full">
            <button
              onClick={() => setBulkMode(true)}
              className="w-full py-1.5 px-2.5 rounded-lg bg-[#FAFBFC] hover:bg-[#F2F3F5] border border-[#DFE3E8] text-xs font-semibold text-[#282C33]"
            >
              + Bulk Mode (Multiple Stickies)
            </button>
          </ToolTooltip>
        </>
      ) : (
        <div className="space-y-2">
          <div className="flex items-center gap-1 overflow-x-auto pb-1">
            {MIRO_STICKY_PALETTE.slice(0, 8).map((hex) => (
              <button
                key={hex}
                onClick={() => setBulkHex(hex)}
                style={{ backgroundColor: hex }}
                className={`w-5 h-5 rounded shrink-0 border ${bulkHex === hex ? 'ring-2 ring-[#2888FA] border-white' : 'border-black/15'}`}
              />
            ))}
          </div>
          <textarea
            rows={4}
            value={bulkText}
            onChange={(e) => setBulkText(e.target.value)}
            placeholder="One sticky note per line..."
            className="w-full rounded-lg border border-[#CED4DB] p-2 text-xs outline-none focus:border-[#2888FA]"
          />
          <div className="flex justify-between">
            <button onClick={() => setBulkMode(false)} className="text-xs text-[#6B7280] hover:text-[#282C33]">
              ← Back
            </button>
            <button
              onClick={() => {
                const lines = bulkText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
                if (lines.length) onBulkCreateStickies(lines, bulkHex);
                onClose();
              }}
              className="px-3 py-1 rounded-lg bg-[#2888FA] text-white text-xs font-semibold"
            >
              Create Stickies
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
