import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, EyeOff, Github, Lock, Mail, User } from 'lucide-react';
import { UserAccount } from '../types';
import { dbStore } from '../storage/indexedDb';
import { loginOrRegisterWithProvider, loginWithPassword, registerUser } from '../storage/authStore';
import { hasGoogleClientId, signInWithGooglePopup } from '../services/googleDrive';
import { isSupabaseConfigured } from '../services/realtimeCollab';
import { AtlasWordmark, GoogleIcon } from './AtlasBrand';

interface AuthScreenProps {
  onAuthenticated: (user: UserAccount) => void;
  onJoinCodeSubmit: (joinCode: string) => Promise<boolean>;
  onBackToLanding: () => void;
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  onAuthenticated,
  onBackToLanding,
}) => {
  const [authTab, setAuthTab] = useState<'login' | 'signup'>('login');
  const [fullName, setFullName] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [savedUsers, setSavedUsers] = useState<UserAccount[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const cloudAuthActive = isSupabaseConfigured();

  useEffect(() => {
    void dbStore.getAllUsers().then((users) => {
      setSavedUsers(users.slice(0, 4));
    });
  }, []);

  const handleRealGooglePopup = async (promptMode: 'select_account' | 'consent' = 'select_account') => {
    setError(null);
    setInfoMsg(null);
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
    setInfoMsg(null);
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

  const handleEmailAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setBusy(true);
    try {
      if (authTab === 'signup') {
        const user = await registerUser({
          email: emailInput,
          name: fullName,
          password: passwordInput,
          provider: 'email',
          rememberMe,
        });
        onAuthenticated(user);
      } else {
        const user = await loginWithPassword({
          email: emailInput,
          password: passwordInput,
          rememberMe,
        });
        onAuthenticated(user);
      }
    } catch (err) {
      const msg = (err as Error).message;
      if (msg.toLowerCase().includes('check your email inbox')) {
        setInfoMsg(msg);
        setAuthTab('login');
      } else {
        setError(msg);
      }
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
          <span className="px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold">
            100% Free — All Features Included
          </span>
        </div>
      </header>

      {/* Centered Google + Email/Password Card */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-[430px] rounded-2xl bg-white border border-[#DFE3E8] shadow-2xl p-7 flex flex-col gap-4">
          <div className="flex flex-col items-center gap-1.5 text-center">
            <img src="/atlasboard.png" alt="AtlasBoard" className="w-11 h-11 rounded-xl shadow-sm" />
            <h1 className="text-[22px] font-bold text-[#282C33]">
              {authTab === 'login' ? 'Sign in to AtlasBoard' : 'Create AtlasBoard Account'}
            </h1>
            <p className="text-xs text-[#6B7280]">
              Continue with Google or use your email ID and password.
            </p>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleRealGooglePopup('select_account')}
            className="w-full py-2.5 px-4 rounded-lg border border-[#CED4DB] bg-white hover:bg-[#FAFBFC] text-[#282C33] text-sm font-semibold flex items-center justify-center gap-3 shadow-xs transition-colors"
          >
            <GoogleIcon className="w-5 h-5" />
            <span>{busy ? 'Please wait...' : 'Continue with Google'}</span>
          </button>

          <div className="flex items-center gap-3 text-[11px] text-[#6B7280]">
            <div className="flex-1 h-px bg-[#E5E7EB]" />
            <span>or with Email &amp; Password</span>
            <div className="flex-1 h-px bg-[#E5E7EB]" />
          </div>

          {/* Log In / Sign Up Switcher */}
          <div className="grid grid-cols-2 p-1 rounded-lg bg-[#F2F3F5] text-xs font-semibold">
            <button
              type="button"
              onClick={() => {
                setAuthTab('login');
                setError(null);
              }}
              className={`py-1.5 rounded-md transition-colors ${
                authTab === 'login' ? 'bg-white text-[#282C33] shadow-xs' : 'text-[#6B7280] hover:text-[#282C33]'
              }`}
            >
              Log In
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthTab('signup');
                setError(null);
              }}
              className={`py-1.5 rounded-md transition-colors ${
                authTab === 'signup' ? 'bg-white text-[#282C33] shadow-xs' : 'text-[#6B7280] hover:text-[#282C33]'
              }`}
            >
              Sign Up
            </button>
          </div>

          <form onSubmit={(e) => void handleEmailAuthSubmit(e)} className="flex flex-col gap-3">
            {authTab === 'signup' && (
              <div>
                <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Your name"
                    className="w-full rounded-lg border border-[#CED4DB] bg-white pl-9 pr-3 py-2 text-xs text-[#282C33] outline-none focus:border-[#2888FA]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Email ID</label>
              <div className="relative">
                <Mail className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-lg border border-[#CED4DB] bg-white pl-9 pr-3 py-2 text-xs text-[#282C33] outline-none focus:border-[#2888FA]"
                />
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold text-[#4B5563] mb-1">Password</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#9CA3AF] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full rounded-lg border border-[#CED4DB] bg-white pl-9 pr-9 py-2 text-xs text-[#282C33] outline-none focus:border-[#2888FA]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#282C33]"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded-lg bg-[#282C33] hover:bg-[#1a1d22] text-white text-xs font-bold transition-colors disabled:opacity-60"
            >
              {busy
                ? authTab === 'login'
                  ? 'Signing in...'
                  : 'Creating account...'
                : authTab === 'login'
                  ? 'Log in with Email'
                  : 'Create Free Account'}
            </button>
          </form>

          {infoMsg && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs text-emerald-700">
              {infoMsg}
            </div>
          )}

          {error && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
              {error}
            </div>
          )}

          {savedUsers.length > 0 && (
            <div className="flex flex-col gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-[#6B7280]">
                Recent Accounts
              </span>
              {savedUsers.map((u) => (
                <button
                  key={u.id}
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (u.provider === 'email') {
                      setAuthTab('login');
                      setEmailInput(u.email);
                      setError(null);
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
                  {u.provider === 'google' ? (
                    <GoogleIcon className="w-4 h-4 shrink-0" />
                  ) : (
                    <Mail className="w-4 h-4 text-[#6B7280] shrink-0" />
                  )}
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

          <div className="rounded-lg bg-[#FAFBFC] border border-[#F2F3F5] p-3 flex items-start gap-2 text-[11px] text-[#4B5563]">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              {cloudAuthActive
                ? 'Cloud email authentication active — your email account syncs online across devices.'
                : 'Email accounts use PBKDF2-SHA256 encryption in your browser. All diagramming features are 100% free.'}
            </span>
          </div>

          <div className="pt-1 border-t border-[#F2F3F5] flex items-center justify-center gap-1.5 text-[11px] text-[#6B7280]">
            <span>Built by <strong className="text-[#282C33]">Subrata Das</strong> ·</span>
            <a
              href="https://github.com/hexcrest"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 font-semibold text-[#282C33] hover:text-[#AB4200]"
            >
              <Github className="w-3 h-3" /> github.com/hexcrest
            </a>
          </div>
        </div>
      </main>
    </div>
  );
};
