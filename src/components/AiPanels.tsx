import React, { useState } from 'react';
import { Send, Sparkles, X } from 'lucide-react';
import {
  AiChatMessage,
  AiMode,
  AiSettings,
  CLOUD_PRESETS,
  CloudApiPreset,
  LOCAL_SERVER_DEFAULTS,
  LocalServerPreset,
} from '../types';
import {
  CURATED_WEB_MODELS,
  collectAiCompletion,
  fetchLocalServerModels,
  getLoadedWebLlmModelId,
  loadWebLlmModel,
  unloadWebLlmModel,
} from '../ai/aiEngine';
import { loadApiKeyLocal, saveApiKeyLocal } from '../storage/indexedDb';

export const AiSettingsModal: React.FC<{
  settings: AiSettings;
  darkTheme: boolean;
  onUpdateSettings: (s: AiSettings) => void;
  onClose: () => void;
}> = ({ settings, darkTheme, onUpdateSettings, onClose }) => {
  const [apiKey, setApiKey] = useState(() => loadApiKeyLocal(settings.cloudPreset));
  const [localModels, setLocalModels] = useState<string[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [webLlmProgress, setWebLlmProgress] = useState<{ pct: number; text: string } | null>(null);
  const [loadedWebModel, setLoadedWebModel] = useState<string | null>(() => getLoadedWebLlmModelId());

  const modes: Array<[AiMode, string]> = [
    ['DISABLED', 'Disabled (Offline)'],
    ['ON_DEVICE', 'In-Browser WebGPU'],
    ['LOCAL_SERVER', 'Local Server (Ollama)'],
    ['BYO_API', 'BYO API Key'],
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4" onClick={onClose}>
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full max-w-2xl max-h-[88vh] overflow-y-auto rounded-2xl border p-5 shadow-2xl flex flex-col gap-4 ${
          darkTheme ? 'bg-[#23252A] border-[#3F424B] text-slate-100' : 'bg-white border-slate-200 text-slate-900'
        }`}
      >
        <div className="flex items-start justify-between">
          <div>
            <h2 className="font-bold text-base">Zero-Account Hybrid AI Engine</h2>
            <p className="text-xs opacity-70">Pure offline by default. Network only runs when you trigger a download or remote prompt.</p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg hover:bg-slate-500/20"><X className="w-4 h-4" /></button>
        </div>

        <div className="flex flex-wrap gap-2">
          {modes.map(([m, label]) => (
            <button
              key={m}
              onClick={() => {
                onUpdateSettings({ ...settings, mode: m });
                setStatusMsg(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold ${
                settings.mode === m ? 'bg-sky-500 text-slate-950 font-bold' : 'bg-slate-500/20 hover:bg-slate-500/30'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {settings.mode === 'DISABLED' && (
          <div className={`rounded-xl p-4 border text-xs leading-relaxed ${darkTheme ? 'bg-[#2B2D31] border-[#3F424B]' : 'bg-slate-50 border-slate-200'}`}>
            <div className="font-bold text-emerald-400 mb-1">Pure Offline Mode Active</div>
            Zero network requests are made. Deterministic offline Auto-Transform (Mind Map, Flowchart, Presentation Slides), IndexedDB local storage, PDF/Image/Voice/Code cards, Backlinks, Search, and .atlas archives all work 100% locally.
          </div>
        )}

        {settings.mode === 'ON_DEVICE' && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold">In-Browser Local Models (WebGPU / WebLLM)</span>
              {loadedWebModel && (
                <button
                  onClick={() => { unloadWebLlmModel(); setLoadedWebModel(null); setStatusMsg('Unloaded model from memory'); }}
                  className="text-xs text-rose-400 hover:underline"
                >
                  Unload from RAM
                </button>
              )}
            </div>
            {CURATED_WEB_MODELS.map((m) => {
              const isLoaded = loadedWebModel === m.id;
              return (
                <div
                  key={m.id}
                  className={`rounded-xl border p-3 flex flex-col gap-1.5 ${
                    isLoaded ? 'border-sky-400' : darkTheme ? 'border-[#3F424B]' : 'border-slate-200'
                  } ${darkTheme ? 'bg-[#2B2D31]' : 'bg-slate-50'}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <div className="font-bold text-xs">{m.name}</div>
                      <div className="text-[11px] opacity-65">{m.sizeLabel} • {m.ramNote}</div>
                    </div>
                    <button
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        setStatusMsg(null);
                        try {
                          onUpdateSettings({ ...settings, onDeviceModelId: m.id });
                          await loadWebLlmModel(m.id, (pct, text) => setWebLlmProgress({ pct, text }));
                          setLoadedWebModel(m.id);
                          setWebLlmProgress(null);
                          setStatusMsg(`Loaded ${m.name} locally in browser cache!`);
                        } catch (err) {
                          setStatusMsg(`Error: ${(err as Error).message}`);
                          setWebLlmProgress(null);
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-3 py-1.5 rounded-lg bg-sky-500 text-slate-950 font-bold text-xs disabled:opacity-50"
                    >
                      {isLoaded ? 'Active' : 'Download & Load'}
                    </button>
                  </div>
                  <p className="text-[11px] opacity-75">{m.description}</p>
                </div>
              );
            })}
            {webLlmProgress && (
              <div className="text-xs flex flex-col gap-1">
                <div className="w-full h-2 rounded-full bg-slate-700 overflow-hidden">
                  <div className="h-full bg-sky-400 transition-all" style={{ width: `${webLlmProgress.pct}%` }} />
                </div>
                <span className="opacity-75 truncate">{webLlmProgress.pct}% — {webLlmProgress.text}</span>
              </div>
            )}
          </div>
        )}

        {settings.mode === 'LOCAL_SERVER' && (
          <div className="flex flex-col gap-3 text-xs">
            <div className="flex gap-2">
              {(['OLLAMA', 'LM_STUDIO', 'CUSTOM_LAN'] as LocalServerPreset[]).map((p) => (
                <button
                  key={p}
                  onClick={() => onUpdateSettings({ ...settings, localServerPreset: p, localServerUrl: LOCAL_SERVER_DEFAULTS[p].url })}
                  className={`px-3 py-1 rounded-lg ${settings.localServerPreset === p ? 'bg-sky-500 text-slate-950 font-bold' : 'bg-slate-500/20'}`}
                >
                  {LOCAL_SERVER_DEFAULTS[p].label}
                </button>
              ))}
            </div>
            <input
              value={settings.localServerUrl}
              onChange={(e) => onUpdateSettings({ ...settings, localServerUrl: e.target.value })}
              placeholder="http://localhost:11434/v1"
              className="w-full rounded-xl border border-slate-600/40 bg-transparent px-3 py-2 outline-none"
            />
            <div className="flex gap-2">
              <input
                value={settings.localServerModel}
                onChange={(e) => onUpdateSettings({ ...settings, localServerModel: e.target.value })}
                placeholder="Model name (e.g. qwen2.5:7b)"
                className="flex-1 rounded-xl border border-slate-600/40 bg-transparent px-3 py-2 outline-none"
              />
              <button
                onClick={async () => {
                  setBusy(true);
                  try {
                    const list = await fetchLocalServerModels(settings.localServerUrl);
                    setLocalModels(list);
                    if (!settings.localServerModel && list.length > 0) {
                      onUpdateSettings({ ...settings, localServerModel: list[0] });
                    }
                    setStatusMsg(`Connected (${list.length} models found)`);
                  } catch (err) {
                    setStatusMsg(`Error: ${(err as Error).message}`);
                  } finally {
                    setBusy(false);
                  }
                }}
                className="px-3 py-2 rounded-xl bg-sky-500/20 text-sky-400 font-semibold"
              >
                {busy ? '...' : 'Fetch /models'}
              </button>
            </div>
            {localModels.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {localModels.map((m) => (
                  <button
                    key={m}
                    onClick={() => onUpdateSettings({ ...settings, localServerModel: m })}
                    className={`px-2 py-1 rounded-lg ${settings.localServerModel === m ? 'bg-sky-500 text-slate-950 font-bold' : 'bg-slate-500/20'}`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {settings.mode === 'BYO_API' && (
          <div className="flex flex-col gap-3 text-xs">
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(CLOUD_PRESETS) as CloudApiPreset[]).map((p) => (
                <button
                  key={p}
                  onClick={() => {
                    onUpdateSettings({
                      ...settings,
                      cloudPreset: p,
                      cloudBaseUrl: CLOUD_PRESETS[p].url,
                      cloudModel: CLOUD_PRESETS[p].model,
                    });
                    setApiKey(loadApiKeyLocal(p));
                  }}
                  className={`px-2.5 py-1 rounded-lg ${settings.cloudPreset === p ? 'bg-sky-500 text-slate-950 font-bold' : 'bg-slate-500/20'}`}
                >
                  {CLOUD_PRESETS[p].label}
                </button>
              ))}
            </div>
            <input
              value={settings.cloudBaseUrl}
              onChange={(e) => onUpdateSettings({ ...settings, cloudBaseUrl: e.target.value })}
              placeholder="Base URL"
              className="w-full rounded-xl border border-slate-600/40 bg-transparent px-3 py-2 outline-none"
            />
            <input
              value={settings.cloudModel}
              onChange={(e) => onUpdateSettings({ ...settings, cloudModel: e.target.value })}
              placeholder="Model Name"
              className="w-full rounded-xl border border-slate-600/40 bg-transparent px-3 py-2 outline-none"
            />
            <input
              type="password"
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                saveApiKeyLocal(settings.cloudPreset, e.target.value);
              }}
              placeholder="Paste API Key (stored strictly locally in browser storage)"
              className="w-full rounded-xl border border-slate-600/40 bg-transparent px-3 py-2 outline-none"
            />
            <button
              onClick={async () => {
                setBusy(true);
                try {
                  const res = await collectAiCompletion(settings, 'Reply with OK.', 'Ping');
                  setStatusMsg(`Connected: ${res.slice(0, 40)}`);
                } catch (err) {
                  setStatusMsg(`Error: ${(err as Error).message}`);
                } finally {
                  setBusy(false);
                }
              }}
              className="self-start px-4 py-2 rounded-xl bg-sky-500 text-slate-950 font-bold"
            >
              {busy ? 'Testing...' : 'Test Connection'}
            </button>
          </div>
        )}

        {statusMsg && (
          <p className={`text-xs font-medium ${statusMsg.startsWith('Error') ? 'text-rose-400' : 'text-emerald-400'}`}>
            {statusMsg}
          </p>
        )}
      </div>
    </div>
  );
};

export const AiChatPanel: React.FC<{
  messages: AiChatMessage[];
  streamingText: string;
  selectedCount: number;
  totalCount: number;
  busy: boolean;
  darkTheme: boolean;
  onSend: (q: string) => void;
  onAddNote: (title: string, body: string) => void;
  onClose: () => void;
}> = ({ messages, streamingText, selectedCount, totalCount, busy, darkTheme, onSend, onAddNote, onClose }) => {
  const [input, setInput] = useState('');

  return (
    <div className={`w-80 shrink-0 h-full border-l p-3 flex flex-col gap-2 ${darkTheme ? 'bg-[#23252A] border-[#3F424B]' : 'bg-white border-slate-200'}`}>
      <div className="flex items-center justify-between">
        <span className="font-bold text-sm flex items-center gap-1.5">
          <Sparkles className="w-4 h-4 text-amber-400" /> Ask Your Board
        </span>
        <button onClick={onClose}><X className="w-4 h-4" /></button>
      </div>
      <p className="text-[11px] opacity-65">
        {selectedCount > 0 ? `Using ${selectedCount} selected cards as context` : `Using active board (${totalCount} cards)`}
      </p>

      <div className="flex-1 overflow-y-auto flex flex-col gap-2">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-xl p-2.5 text-xs whitespace-pre-wrap ${
              m.role === 'user'
                ? 'bg-sky-500/20 ml-4'
                : darkTheme
                  ? 'bg-[#2B2D31] mr-2'
                  : 'bg-slate-100 mr-2'
            }`}
          >
            <div className="text-[10px] font-bold opacity-60 mb-0.5">{m.role === 'user' ? 'You' : 'Assistant'}</div>
            {m.text}
            {m.role === 'assistant' && (
              <button
                onClick={() => onAddNote('AI Insight', m.text)}
                className="block mt-1.5 text-[11px] text-sky-400 hover:underline"
              >
                + Add as Note Card
              </button>
            )}
          </div>
        ))}
        {streamingText && (
          <div className={`rounded-xl p-2.5 text-xs whitespace-pre-wrap ${darkTheme ? 'bg-[#2B2D31]' : 'bg-slate-100'}`}>
            {streamingText}
          </div>
        )}
      </div>

      <div className="flex gap-1.5">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && input.trim() && !busy) {
              onSend(input.trim());
              setInput('');
            }
          }}
          placeholder="Ask about this board..."
          className="flex-1 rounded-xl border border-slate-600/40 bg-transparent px-3 py-1.5 text-xs outline-none"
        />
        <button
          disabled={busy || !input.trim()}
          onClick={() => {
            onSend(input.trim());
            setInput('');
          }}
          className="p-2 rounded-xl bg-sky-500 text-slate-950 disabled:opacity-40"
        >
          <Send className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
