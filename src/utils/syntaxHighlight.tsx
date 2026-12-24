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

const GENERAL_KEYWORDS = new Set([
  'fun', 'val', 'var', 'class', 'object', 'interface', 'data', 'sealed', 'if', 'else', 'when',
  'for', 'while', 'return', 'import', 'export', 'from', 'package', 'private', 'override', 'suspend',
  'function', 'const', 'let', 'async', 'await', 'def', 'elif', 'with', 'try', 'except', 'type',
  'true', 'false', 'null', 'undefined', 'True', 'False', 'None', 'echo', 'fi', 'then', 'do', 'done',
]);

const SQL_KEYWORDS = new Set([
  'SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE',
  'CREATE', 'TABLE', 'INDEX', 'ORDER', 'BY', 'ASC', 'DESC', 'JOIN', 'ON', 'AND', 'OR', 'NOT', 'NULL',
  'LEFT', 'RIGHT', 'INNER', 'GROUP', 'HAVING', 'LIMIT', 'AS', 'DISTINCT',
]);

export function highlightCode(code: string, language = 'typescript'): React.ReactNode[] {
  const lang = language.toLowerCase();
  const tokenRegex =
    lang === 'sql'
      ? /(--[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g
      : lang === 'python' || lang === 'bash'
        ? /(#[^\n]*|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g
        : /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\.|[^`])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|\b\d+(?:\.\d+)?\b|\b[A-Za-z_][A-Za-z0-9_]*\b)/g;

  const parts: React.ReactNode[] = [];
  let lastIndex = 0;
  let key = 0;

  for (const match of code.matchAll(tokenRegex)) {
    const idx = match.index ?? 0;
    if (idx > lastIndex) {
      parts.push(
        <span key={key++} className="text-slate-300">
          {code.slice(lastIndex, idx)}
        </span>,
      );
    }
    const val = match[0];
    let cls = 'text-slate-100';
    if (val.startsWith('//') || val.startsWith('/*') || (val.startsWith('#') && (lang === 'python' || lang === 'bash')) || (val.startsWith('--') && lang === 'sql')) {
      cls = 'text-slate-400 italic';
    } else if (val.startsWith('"') || val.startsWith("'") || val.startsWith('`')) {
      cls = 'text-emerald-400';
    } else if (/^\d/.test(val)) {
      cls = 'text-amber-400';
    } else if (lang === 'sql' ? SQL_KEYWORDS.has(val.toUpperCase()) : GENERAL_KEYWORDS.has(val)) {
      cls = 'text-purple-300 font-semibold';
    } else if (/^[A-Z]/.test(val) && val.length > 1) {
      cls = 'text-sky-300';
    }
    parts.push(
      <span key={key++} className={cls}>
        {val}
      </span>,
    );
    lastIndex = idx + val.length;
  }

  if (lastIndex < code.length) {
    parts.push(
      <span key={key++} className="text-slate-300">
        {code.slice(lastIndex)}
      </span>,
    );
  }
  return parts;
}
