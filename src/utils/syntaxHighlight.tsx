import React from 'react';

export const SUPPORTED_CODE_LANGUAGES = [
  'typescript',
  'javascript',
  'kotlin',
  'python',
  'html',
  'css',
  'json',
  'sql',
  'bash',
];

const KEYWORDS = new Set([
  'fun', 'val', 'var', 'class', 'object', 'interface', 'data', 'sealed', 'if', 'else', 'when',
  'for', 'while', 'return', 'import', 'export', 'from', 'package', 'private', 'override', 'suspend',
  'function', 'const', 'let', 'async', 'await', 'def', 'elif', 'with', 'try', 'except', 'type',
  'true', 'false', 'null', 'undefined', 'True', 'False', 'None',
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'CREATE', 'TABLE', 'INDEX', 'ORDER', 'BY', 'ASC', 'DESC', 'JOIN', 'ON', 'AND', 'OR', 'NOT', 'NULL',
]);

export function highlightCode(code: string): React.ReactNode[] {
  const tokenRegex = /(\/\/.*|#.*|--.*|"(?:\\.|[^"])*"|'(?:\\.|[^'])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;
  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;

  for (const match of code.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parts.push(code.slice(lastIndex, idx));
    }
    const val = match[0];
    let cls = 'text-slate-200';
    if (val.startsWith('//') || val.startsWith('#') || val.startsWith('--')) {
      cls = 'text-slate-500 italic';
    } else if (val.startsWith('"') || val.startsWith("'")) {
      cls = 'text-emerald-400';
    } else if (/^\d/.test(val)) {
      cls = 'text-amber-400';
    } else if (KEYWORDS.has(val) || KEYWORDS.has(val.toUpperCase())) {
      cls = 'text-purple-400 font-semibold';
    } else if (/^[A-Z]/.test(val) && val.length > 1) {
      cls = 'text-sky-400';
    }
    parts.push(
      <span key={key++} className={cls}>
        {val}
      </span>
    );
    lastIndex = idx + val.length;
  }

  if (lastIndex < code.length) {
    parts.push(code.slice(lastIndex));
  }
  return parts;
}
