import React, { useEffect, useState } from 'react';
import { CheckCircle2, Monitor, X } from 'lucide-react';
import { UserAccount } from '../types';
import { dbStore } from '../storage/indexedDb';
import { loginOrRegisterWithProvider } from '../storage/authStore';
import { hasGoogleClientId, signInWithGooglePopup } from '../services/googleDrive';
import { AtlasWordmark, GoogleIcon } from './AtlasBrand';

interface AuthScreenProps {
  onAuthenticated: (user: UserAccount) => void;
  onJoinCodeSubmit: (joinCode: string) => Promise<boolean>;
  onBackToLanding: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthenticated,
  onJoinCodeSubmit,
  onBackToLanding,
}) => {
  const [rememberMe, setRememberMe] = useState(true);
  const [savedGoogleUsers, setSavedGoogleUsers] = useState<UserAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);

  useEffect(() => {
    void dbStore.getAllUsers().then((users) => {
      setSavedGoogleUsers(users.filter((u) => u.provider === 'google'));
    });
  }, []);

  const handleRealGooglePopup = async (promptMode: 'select_account' | 'consent' = 'select_account') => {
    setError(null);
    if (!hasGoogleClientId()) {
      await signInGuestWorkspace('workspace@atlasboard.app', 'AtlasBoard User');
      return;
    }
    setBusy(true);
    try {
      const { profile } = await signInWithGooglePopup(promptMode);
      const user = await loginOrRegisterWithProvider({
        provider: 'google',
        email: profile.email,
        name: profile.name,
        picture: profile.picture,
        rememberMe,
      });
      onAuthenticated(user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const signInGuestWorkspace = async (email: string, name?: string) => {
    setError(null);
    setBusy(true);
    try {
      const user = await loginOrRegisterWithProvider({
        provider: 'google',
        email: email.trim().toLowerCase(),
        name: name?.trim() || undefined,
        rememberMe,
      });
      onAuthenticated(user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="relative w-full h-full overflow-y-auto bg-[#F2F3F5] flex flex-col">
      {/* Engineering Grid Backdrop */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div
          className="w-full h-full opacity-60 blur-[3px] scale-105"
          style={{
            backgroundColor: '#FFFFFF',
            backgroundImage:
              'linear-gradient(to right, #E2E8F0 1px, transparent 1px), linear-gradient(to bottom, #E2E8F0 1px, transparent 1px), linear-gradient(to right, #F1F5F9 1px, transparent 1px), linear-gradient(to bottom, #F1F5F9 1px, transparent 1px)',
            backgroundSize: '100px 100px, 100px 100px, 20px 20px, 20px 20px',
          }}
        >
          <svg className="w-full h-full" viewBox="0 0 1440 900">
            <rect x="180" y="160" width="210" height="90" rx="14" fill="#FFF7ED" stroke="#FA7811" strokeWidth="3" />
            <polygon points="590,140 700,205 590,270 480,205" fill="#EEF2FF" stroke="#635DFF" strokeWidth="3" />
            <rect x="860" y="160" width="220" height="95" rx="14" fill="#EFF6FF" stroke="#2888FA" strokeWidth="3" />
            <path d="M390 205 L480 205 M700 205 L860 205 M590 270 L590 420" stroke="#64748B" strokeWidth="3" />
            <rect x="470" y="420" width="240" height="100" rx="14" fill="#ECFDF5" stroke="#10B981" strokeWidth="3" />
            <rect x="920" y="440" width="220" height="110" rx="14" fill="#FEF2F2" stroke="#FB7185" strokeWidth="3" />
            <path d="M710 470 L920 495" stroke="#64748B" strokeWidth="3" />
          </svg>
        </div>
      </div>

      {/* Top Auth Header */}
      <header className="relative z-10 w-full px-6 h-16 flex items-center justify-between shrink-0">
        <button onClick={onBackToLanding} className="cursor-pointer">
          <AtlasWordmark />
        </button>
        <div className="flex items-center gap-3 text-xs sm:text-sm">
          <button
            onClick={() => {
              setJoinError(null);
              setShowJoinModal(true);
            }}
            className="flex items-center gap-1.5 font-medium text-[#282C33] hover:text-[#AB4200]"
          >
            <Monitor className="w-4 h-4" /> Enter Join ID
          </button>
          <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
            100% Free — All Features Included
          </span>
        </div>
      </header>

      {/* Centered Google Sign-In Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-[420px] rounded-2xl bg-white border border-[#DFE3E8] shadow-2xl p-8 flex flex-col gap-5">
          <div className="flex flex-col items-center gap-2 text-center">
            <img src="/atlasboard.png" alt="AtlasBoard" className="w-11 h-11 rounded-xl shadow-sm" />
            <h1 className="text-[22px] font-bold text-[#282C33]">Sign in to AtlasBoard</h1>
            <p className="text-xs text-[#6B7280]">
              Sign in with Google to save boards in Google Drive and collaborate online in real time.
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRealGooglePopup('select_account')}
            className="w-full py-3 px-4 rounded-lg border border-[#CED4DB] bg-white hover:bg-[#FAFBFC] text-[#282C33] text-sm font-semibold flex items-center justify-center gap-3 shadow-xs transition-colors"
          >
            <GoogleIcon className="w-5 h-5" />
            <span>{busy ? 'Opening Google Sign-In...' : 'Continue with Google'}</span>
          </button>

          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {savedGoogleUsers.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Recent Accounts
              </span>
              {savedGoogleUsers.map((u) => (
                <button
                  key={u.id}
                  disabled={busy}
                  onClick={() => {
                    if (hasGoogleClientId()) {
                      void handleRealGooglePopup('select_account');
                    } else {
                      void signInGuestWorkspace(u.email, u.name);
                    }
                  }}
                  className="w-full p-2.5 rounded-lg border border-[#DFE3E8] hover:border-[#FA7811] bg-[#FAFBFC] flex items-center gap-3 text-left disabled:opacity-50"
                >
                  {u.picture ? (
                    <img src={u.picture} alt={u.name} className="w-8 h-8 rounded-full object-cover shrink-0" />
                  ) : (
                    <span
                      style={{ backgroundColor: u.avatarColor }}
                      className="w-8 h-8 rounded-full text-white text-xs font-bold flex items-center justify-center shrink-0"
                    >
                      {u.name.slice(0, 2).toUpperCase()}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-bold text-[#282C33] truncate">{u.name}</div>
                    <div className="text-[11px] text-[#6B7280] truncate">{u.email}</div>
                  </div>
                  <GoogleIcon className="w-4 h-4 shrink-0" />
                </button>
              ))}
            </div>
          )}

          <label className="flex items-center justify-center gap-2 text-xs text-[#282C33] cursor-pointer">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="w-4 h-4 accent-[#282C33] rounded"
            />
            Keep me signed in
          </label>

          <div className="rounded-lg bg-[#FAFBFC] border border-[#F2F3F5] p-3 flex items-start gap-2 text-[11.5px] text-[#4B5563]">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              No subscriptions, no credit card, and no paid tiers. Every diagramming &amp; online collaboration feature in AtlasBoard is 100% free.
            </span>
          </div>
        </div>
      </main>

      {/* Enter Join ID Modal */}
      {showJoinModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setShowJoinModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl max-w-sm w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-base text-[#282C33]">Enter Join ID</h3>
              <button onClick={() => setShowJoinModal(false)} aria-label="Close Join ID Modal"><X className="w-4 h-4 text-[#6B7280]" /></button>
            </div>
            <p className="text-xs text-[#4B5563] mb-3">
              Enter a 6-digit diagram Join ID (e.g., <code className="font-mono">123-456</code>) shared from an AtlasBoard document.
            </p>
            <input
              autoFocus
              value={joinCode}
              onChange={(e) => {
                setJoinCode(e.target.value);
                if (joinError) setJoinError(null);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.preventDefault();
                  setShowJoinModal(false);
                } else if (e.key === 'Enter' && joinCode.trim() && !busy) {
                  e.preventDefault();
                  void (async () => {
                    setBusy(true);
                    try {
                      const ok = await onJoinCodeSubmit(joinCode.trim());
                      if (!ok) setJoinError('No shared document found with that Join ID.');
                    } catch {
                      setJoinError('Could not look up that Join ID.');
                    } finally {
                      setBusy(false);
                    }
                  })();
                }
              }}
              placeholder="123-456"
              className="w-full rounded border border-[#CED4DB] px-3 py-2 text-sm text-[#282C33] outline-none focus:border-[#282C33]"
            />
            {joinError && <p className="text-xs text-rose-600 mt-2">{joinError}</p>}
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setShowJoinModal(false)}
                className="px-3.5 py-1.5 rounded border border-[#CED4DB] bg-white text-[#282C33] hover:bg-[#FAFBFC] text-xs font-semibold"
              >
                Cancel
              </button>
              <button
                disabled={!joinCode.trim() || busy}
                onClick={async () => {
                  if (!joinCode.trim()) return;
                  setBusy(true);
                  try {
                    const ok = await onJoinCodeSubmit(joinCode.trim());
                    if (!ok) setJoinError('No shared document found with that Join ID.');
                  } catch {
                    setJoinError('Could not look up that Join ID.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-4 py-1.5 rounded bg-[#282C33] text-white text-xs font-semibold disabled:opacity-50"
              >
                {busy ? 'Joining...' : 'Join Document'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
