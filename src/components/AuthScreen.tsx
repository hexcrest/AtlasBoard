import React, { useState } from 'react';
import { Eye, EyeOff, KeyRound, Mail, Monitor, ShieldCheck, X } from 'lucide-react';
import { AuthProviderKind, UserAccount } from '../types';
import {
  findUserByEmail,
  loginOrRegisterWithProvider,
  loginWithPassword,
  registerUser,
} from '../storage/authStore';
import { ClaudeIcon, GoogleIcon, LucidWordmark, MicrosoftIcon, SlackIcon } from './LucidBrand';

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
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [usePasswordMode, setUsePasswordMode] = useState(false);
  const [isSignUpFlow, setIsSignUpFlow] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinError, setJoinError] = useState<string | null>(null);
  const [showPlansModal, setShowPlansModal] = useState(false);

  const handleEmailContinue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid work email address.');
      return;
    }

    setBusy(true);
    try {
      if (usePasswordMode) {
        if (isSignUpFlow) {
          if (password.length < 4) {
            setError('Password must be at least 4 characters.');
            setBusy(false);
            return;
          }
          const user = await registerUser({
            email: cleanEmail,
            name: fullName || cleanEmail.split('@')[0],
            password,
            provider: 'email',
            rememberMe,
          });
          onAuthenticated(user);
        } else {
          const existing = await findUserByEmail(cleanEmail);
          if (!existing) {
            // Switch smoothly into create-account step if new email
            setIsSignUpFlow(true);
            setError('New work email detected — enter your name & password to create your free account.');
            setBusy(false);
            return;
          }
          const user = await loginWithPassword({ email: cleanEmail, password, rememberMe });
          onAuthenticated(user);
        }
      } else {
        // Passwordless / 1-click email workspace flow matching Lucid's default "Continue with email"
        const user = await loginOrRegisterWithProvider({
          provider: 'email',
          email: cleanEmail,
          name: fullName || undefined,
          rememberMe,
        });
        onAuthenticated(user);
      }
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleOAuthProvider = async (provider: AuthProviderKind) => {
    setError(null);
    setBusy(true);
    try {
      const user = await loginOrRegisterWithProvider({
        provider,
        email: email.trim() || undefined,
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
      {/* Blurred Diagramming Canvas Backdrop (exact lucid.app/users/login aesthetic) */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div
          className="w-full h-full opacity-45 blur-[4px] scale-105"
          style={{
            backgroundColor: '#FAFBFC',
            backgroundImage: 'radial-gradient(#CBD5E1 1.4px, transparent 1.4px)',
            backgroundSize: '24px 24px',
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
          <LucidWordmark />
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
          <button
            onClick={() => setShowPlansModal(true)}
            className="px-3.5 py-1.5 rounded border border-[#CED4DB] bg-white font-semibold text-[#282C33] hover:bg-[#FAFBFC]"
          >
            View all plans
          </button>
        </div>
      </header>

      {/* Centered White Auth Modal */}
      <main className="relative z-10 flex-1 flex items-center justify-center p-4">
        <div className="w-full max-w-[430px] rounded-xl bg-white border border-[#DFE3E8] shadow-2xl p-8 flex flex-col gap-4">
          <h1 className="text-[22px] font-bold text-[#282C33] text-center">Sign up free or log in</h1>

          <form onSubmit={handleEmailContinue} className="flex flex-col gap-3">
            {usePasswordMode && isSignUpFlow && (
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#4B5563]">Full name</label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Alex Morgan"
                  className="w-full rounded border border-[#CED4DB] px-3 py-2.5 text-sm text-[#282C33] outline-none focus:border-[#282C33]"
                />
              </div>
            )}

            <div className="flex flex-col gap-1">
              <label className="text-xs font-semibold text-[#4B5563]">Work email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full rounded border border-[#CED4DB] px-3 py-2.5 text-sm text-[#282C33] outline-none focus:border-[#282C33]"
              />
            </div>

            {usePasswordMode && (
              <div className="flex flex-col gap-1">
                <label className="text-xs font-semibold text-[#4B5563]">Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter password"
                    className="w-full rounded border border-[#CED4DB] px-3 py-2.5 pr-10 text-sm text-[#282C33] outline-none focus:border-[#282C33]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B7280] hover:text-[#282C33]"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {/* Options Row */}
            <div className="flex items-center justify-between text-xs pt-0.5">
              <label className="flex items-center gap-2 text-[#282C33] cursor-pointer">
                <input
                  type="checkbox"
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  className="w-4 h-4 accent-[#282C33] rounded"
                />
                Remember me
              </label>

              <button
                type="button"
                onClick={() => {
                  setUsePasswordMode((v) => !v);
                  setIsSignUpFlow(false);
                  setError(null);
                }}
                className="text-[#AB4200] font-semibold hover:underline"
              >
                {usePasswordMode ? 'Use email link instead' : 'Log in with password'}
              </button>
            </div>

            {usePasswordMode && (
              <div className="flex justify-end text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUpFlow((v) => !v);
                    setError(null);
                  }}
                  className="text-[#4B5563] hover:text-[#282C33] underline"
                >
                  {isSignUpFlow ? 'Already have an account? Log in' : 'Need a password account? Create one'}
                </button>
              </div>
            )}

            {error && (
              <div className="rounded bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 rounded bg-[#282C33] text-white font-semibold text-sm hover:bg-[#1a1d22] disabled:opacity-60 flex items-center justify-center gap-2 transition-colors"
            >
              <Mail className="w-4 h-4" />
              {usePasswordMode
                ? isSignUpFlow
                  ? 'Create account'
                  : 'Log in with password'
                : 'Continue with email'}
            </button>
          </form>

          {/* Divider */}
          <div className="flex items-center gap-3 my-1">
            <div className="flex-1 h-px bg-[#DFE3E8]" />
            <span className="text-xs text-[#6B7280] font-medium">or</span>
            <div className="flex-1 h-px bg-[#DFE3E8]" />
          </div>

          {/* Stacked OAuth / SSO Buttons */}
          <div className="flex flex-col gap-2.5">
            {[
              { id: 'google' as AuthProviderKind, label: 'Continue with Google', icon: <GoogleIcon /> },
              { id: 'claude' as AuthProviderKind, label: 'Continue with Claude', icon: <ClaudeIcon /> },
              { id: 'microsoft' as AuthProviderKind, label: 'Continue with Microsoft', icon: <MicrosoftIcon /> },
              { id: 'slack' as AuthProviderKind, label: 'Continue with Slack', icon: <SlackIcon /> },
              { id: 'sso' as AuthProviderKind, label: 'Continue with SSO', icon: <KeyRound className="w-4 h-4 text-[#4B5563]" /> },
            ].map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={busy}
                onClick={() => void handleOAuthProvider(p.id)}
                className="w-full py-2.5 px-4 rounded border border-[#CED4DB] bg-white hover:bg-[#FAFBFC] text-[#282C33] text-sm font-medium flex items-center justify-between transition-colors"
              >
                <span>{p.label}</span>
                {p.icon}
              </button>
            ))}
          </div>

          <p className="text-[11px] text-[#6B7280] leading-relaxed text-center pt-1">
            By registering, you agree to the{' '}
            <span className="text-[#AB4200] underline cursor-pointer">Terms of Service</span>, acknowledge that you have read and understood the{' '}
            <span className="text-[#AB4200] underline cursor-pointer">Privacy Policy</span>, and agree to workspace session storage.
          </p>
        </div>
      </main>

      {/* Enter Join ID Modal */}
      {showJoinModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setShowJoinModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl max-w-sm w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-base text-[#282C33]">Enter Join ID</h3>
              <button onClick={() => setShowJoinModal(false)}><X className="w-4 h-4 text-[#6B7280]" /></button>
            </div>
            <p className="text-xs text-[#4B5563] mb-3">
              Enter a 6-digit diagram Join ID (e.g., <code className="font-mono">123-456</code>) shared from a workspace document.
            </p>
            <input
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value)}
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
                onClick={async () => {
                  const ok = await onJoinCodeSubmit(joinCode.trim());
                  if (!ok) setJoinError('No shared document found with that Join ID.');
                }}
                className="px-4 py-1.5 rounded bg-[#282C33] text-white text-xs font-semibold"
              >
                Join Document
              </button>
            </div>
          </div>
        </div>
      )}

      {/* View All Plans Modal */}
      {showPlansModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4" onClick={() => setShowPlansModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl max-w-2xl w-full p-6 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-extrabold text-lg text-[#282C33]">Lucidchart Workspace Plans</h3>
              <button onClick={() => setShowPlansModal(false)}><X className="w-4 h-4 text-[#6B7280]" /></button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              {[
                { name: 'Free', price: '$0', desc: 'Unlimited local documents, folders, templates, AI & exports.', highlight: true },
                { name: 'Individual', price: '$9/mo', desc: 'Advanced shape libraries, version history & unlimited pages.', highlight: false },
                { name: 'Team', price: '$11/user', desc: 'Shared team folders, SSO, Join IDs & enterprise controls.', highlight: false },
              ].map((plan) => (
                <div key={plan.name} className={`rounded-xl p-4 border flex flex-col gap-2 ${plan.highlight ? 'border-[#FA7811] bg-[#FFF7ED]' : 'border-[#DFE3E8]'}`}>
                  <div className="font-bold text-sm text-[#282C33]">{plan.name}</div>
                  <div className="text-xl font-extrabold text-[#282C33]">{plan.price}</div>
                  <p className="text-[#4B5563]">{plan.desc}</p>
                  <button
                    onClick={() => setShowPlansModal(false)}
                    className="mt-auto py-1.5 rounded bg-[#282C33] text-white font-semibold flex items-center justify-center gap-1"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Start Free
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
