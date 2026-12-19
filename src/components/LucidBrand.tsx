import React from 'react';

export const LucidWordmark: React.FC<{ dark?: boolean }> = ({ dark = false }) => (
  <div className="flex items-center gap-2 select-none">
    <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
      <path d="M12 2L20.66 7V17L12 22L3.34 17V7L12 2Z" fill="#FA7811" />
      <path d="M12 6.5L16.76 9.25V14.75L12 17.5L7.24 14.75V9.25L12 6.5Z" fill="#FFFFFF" fillOpacity="0.92" />
      <circle cx="12" cy="12" r="2.2" fill="#EB5A00" />
    </svg>
    <span className={`font-extrabold tracking-tight text-lg ${dark ? 'text-white' : 'text-[#282C33]'}`}>
      Lucid<span className="font-semibold text-[#FA7811]">chart</span>
    </span>
  </div>
);

export const LucidProductMark: React.FC<{ size?: number }> = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none">
    <path d="M12 1.5L21 6.7V17.3L12 22.5L3 17.3V6.7L12 1.5Z" fill="#FA7811" />
    <path d="M7.5 9.3L12 6.7L16.5 9.3V14.7L12 17.3L7.5 14.7V9.3Z" stroke="#FFFFFF" strokeWidth="1.8" />
  </svg>
);

export const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24">
    <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
    <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
    <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
  </svg>
);

export const MicrosoftIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24">
    <rect x="1" y="1" width="10" height="10" fill="#F25022" />
    <rect x="13" y="1" width="10" height="10" fill="#7FBA00" />
    <rect x="1" y="13" width="10" height="10" fill="#00A4EF" />
    <rect x="13" y="13" width="10" height="10" fill="#FFB900" />
  </svg>
);

export const SlackIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none">
    <path d="M5.5 15a2 2 0 1 1-2-2h2v2Zm1 0a2 2 0 1 1 4 0v5a2 2 0 1 1-4 0v-5Z" fill="#E01E5A" />
    <path d="M8.5 5.5a2 2 0 1 1 2-2v2h-2Zm0 1a2 2 0 1 1 0 4h-5a2 2 0 1 1 0-4h5Z" fill="#36C5F0" />
    <path d="M18.5 8.5a2 2 0 1 1 2 2h-2v-2Zm-1 0a2 2 0 1 1-4 0v-5a2 2 0 1 1 4 0v5Z" fill="#2EB67D" />
    <path d="M15.5 18.5a2 2 0 1 1-2 2v-2h2Zm0-1a2 2 0 1 1 0-4h5a2 2 0 1 1 0 4h-5Z" fill="#ECB22E" />
  </svg>
);

export const ClaudeIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none">
    <circle cx="12" cy="12" r="10" fill="#D97757" />
    <path d="M12 6v12M6 12h12M7.8 7.8l8.4 8.4M16.2 7.8l-8.4 8.4" stroke="#FFF" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);
