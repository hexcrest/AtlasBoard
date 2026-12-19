import { AiSettings, Board, CanvasNode, TransformKind } from '../types';
import { loadApiKeyLocal } from '../storage/indexedDb';

export interface CuratedWebModel {
  id: string;
  name: string;
  sizeLabel: string;
  ramNote: string;
  description: string;
}

export const CURATED_WEB_MODELS: CuratedWebModel[] = [
  {
    id: 'SmolLM2-360M-Instruct-q4f16_1-MLC',
    name: 'SmolLM2 360M Instruct (WebGPU)',
    sizeLabel: '~260 MB',
    ramNote: '4 GB+ RAM / WebGPU',
    description: 'Ultra-lightweight in-browser model for quick summaries, brainstorming, and mind-map grouping.',
  },
  {
    id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC',
    name: 'Qwen 2.5 1.5B Instruct (WebGPU)',
    sizeLabel: '~1.05 GB',
    ramNote: '6 GB+ RAM / WebGPU',
    description: 'Balanced reasoning, coding help, and structured JSON diagram generation in Chrome/Edge.',
  },
  {
    id: 'gemma-2-2b-it-q4f16_1-MLC',
    name: 'Gemma 2 2B Instruct (WebGPU)',
    sizeLabel: '~1.45 GB',
    ramNote: '8 GB+ RAM / WebGPU',
    description: 'Strong instruction following and card synthesis directly inside the browser cache.',
  },
];

export interface AiStructuredBranch {
  nodeId: string;
  title: string;
  parentId?: string;
  edgeLabel?: string;
}

export interface AiBrainstormIdea {
  title: string;
  body: string;
}

// Optional WebLLM engine cached in browser memory only if user explicitly downloads/loads one
let activeWebLlmEngine: unknown = null;
let loadedWebLlmModelId: string | null = null;

export async function loadWebLlmModel(
  modelId: string,
  onProgress: (pct: number, text: string) => void
): Promise<void> {
  // Dynamically loaded ONLY on explicit user click; zero network traffic otherwise
  const webllmUrl = 'https://esm.run/@mlc-ai/web-llm@0.2.79';
  const mod = await import(/* @vite-ignore */ webllmUrl);
  activeWebLlmEngine = await mod.CreateMLCEngine(modelId, {
    initProgressCallback: (report: { progress: number; text: string }) => {
      onProgress(Math.round((report.progress ?? 0) * 100), report.text ?? 'Loading model...');
    },
  });
  loadedWebLlmModelId = modelId;
}

export function unloadWebLlmModel(): void {
  activeWebLlmEngine = null;
  loadedWebLlmModelId = null;
}

export function getLoadedWebLlmModelId(): string | null {
  return loadedWebLlmModelId;
}

export async function fetchLocalServerModels(baseUrl: string): Promise<string[]> {
  const clean = baseUrl.trim().replace(/\/+$/, '');
  const resp = await fetch(`${clean}/models`);
  if (!resp.ok) throw new Error(`HTTP ${resp.status} from ${clean}/models`);
  const json = await resp.json();
  const data = Array.isArray(json.data) ? json.data : [];
  return data.map((m: { id?: string }) => m.id).filter(Boolean).sort();
}

export async function streamAiCompletion(
  settings: AiSettings,
  systemPrompt: string,
  userPrompt: string,
  onDelta: (chunk: string) => void,
  signal?: AbortSignal
): Promise<string> {
  if (settings.mode === 'DISABLED') return '';

  if (settings.mode === 'ON_DEVICE') {
    if (!activeWebLlmEngine) {
      throw new Error('No in-browser WebGPU model loaded yet. Open Settings -> AI Engine to download/load one, or use Local Server (Ollama).');
    }
    const engine = activeWebLlmEngine as {
      chat: {
        completions: {
          create: (args: unknown) => Promise<AsyncIterable<{ choices: Array<{ delta?: { content?: string } }> }>>;
        };
      };
    };
    const stream = await engine.chat.completions.create({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      stream: true,
      temperature: 0.6,
    });
    let full = '';
    for await (const chunk of stream) {
      if (signal?.aborted) break;
      const delta = chunk.choices?.[0]?.delta?.content ?? '';
      if (delta) {
        full += delta;
        onDelta(delta);
      }
    }
    return full;
  }

  if (settings.mode === 'BYO_API' && settings.cloudPreset === 'ANTHROPIC') {
    const apiKey = loadApiKeyLocal(settings.cloudPreset).trim();
    if (!apiKey) throw new Error('Anthropic API key is missing.');
    const clean = settings.cloudBaseUrl.trim().replace(/\/+$/, '');
    const resp = await fetch(`${clean}/messages`, {
      method: 'POST',
      signal,
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': apiKey,
        'anthropic-version': '2023-06-01',
        'anthropic-dangerous-direct-browser-access': 'true',
      },
      body: JSON.stringify({
        model: settings.cloudModel || 'claude-3-5-haiku-latest',
        max_tokens: 1024,
        stream: true,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      }),
    });
    if (!resp.ok || !resp.body) {
      throw new Error(`Anthropic HTTP ${resp.status}: ${(await resp.text()).slice(0, 200)}`);
    }
    return readSseStream(resp.body, (obj) => {
      const delta = obj.delta as { text?: string } | undefined;
      if (obj?.type === 'content_block_delta') return delta?.text ?? '';
      return '';
    }, onDelta);
  }

  // OpenAI-compatible (Local Server: Ollama/LM Studio OR OpenAI/Gemini/OpenRouter/Groq/Custom)
  const isLocal = settings.mode === 'LOCAL_SERVER';
  const baseUrl = (isLocal ? settings.localServerUrl : settings.cloudBaseUrl).trim().replace(/\/+$/, '');
  const model = (isLocal ? settings.localServerModel : settings.cloudModel).trim();
  const apiKey = isLocal ? '' : loadApiKeyLocal(settings.cloudPreset).trim();

  if (!baseUrl) throw new Error('AI server URL is required.');
  if (!model) throw new Error('Model name is required.');

  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (apiKey) headers['Authorization'] = `Bearer ${apiKey}`;

  const resp = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    signal,
    headers,
    body: JSON.stringify({
      model,
      stream: true,
      temperature: 0.5,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    }),
  });
  if (!resp.ok || !resp.body) {
    throw new Error(`HTTP ${resp.status}: ${(await resp.text()).slice(0, 220)}`);
  }
  return readSseStream(resp.body, (obj) => {
    const choices = obj?.choices as Array<{ delta?: { content?: string }; message?: { content?: string } }> | undefined;
    return choices?.[0]?.delta?.content ?? choices?.[0]?.message?.content ?? '';
  }, onDelta);
}

async function readSseStream(
  body: ReadableStream<Uint8Array>,
  extractText: (parsed: Record<string, unknown>) => string,
  onDelta: (chunk: string) => void
): Promise<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let full = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const rawLine of lines) {
      const trimmed = rawLine.trim();
      if (!trimmed.startsWith('data:')) continue;
      const data = trimmed.slice(5).trim();
      if (data === '[DONE]') return full;
      try {
        const parsed = JSON.parse(data);
        const token = extractText(parsed);
        if (token) {
          full += token;
          onDelta(token);
        }
      } catch {
        // ignore partial SSE JSON frames
      }
    }
  }
  return full;
}

export async function collectAiCompletion(
  settings: AiSettings,
  systemPrompt: string,
  userPrompt: string
): Promise<string> {
  let out = '';
  await streamAiCompletion(settings, systemPrompt, userPrompt, (d) => {
    out += d;
  });
  return out.trim();
}

export function buildNodesContext(board: Board, nodes: CanvasNode[]): string {
  const lines = [`Board: ${board.title}`];
  for (const n of nodes.slice(0, 40)) {
    lines.push(`- [${n.type}] ${n.title}: ${n.content.slice(0, 400)}`);
    if (n.checklist.length > 0) {
      lines.push(
        `  Checklist: ${n.checklist.map((c) => `${c.checked ? '[x]' : '[ ]'} ${c.text}`).join('; ')}`
      );
    }
  }
  return lines.join('\n');
}

export async function requestSemanticTransform(
  settings: AiSettings,
  kind: TransformKind,
  nodes: CanvasNode[]
): Promise<AiStructuredBranch[]> {
  const summary = nodes
    .map((n) => `- id=${n.id} | title=${n.title} | body=${n.content.slice(0, 120)}`)
    .join('\n');
  const raw = await collectAiCompletion(
    settings,
    `Organize these whiteboard cards into a ${kind}. Return ONLY a JSON array of objects: {"nodeId":"...","title":"short clear title","edgeLabel":"short relation"}.`,
    summary
  );
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  if (start < 0 || end <= start) return [];
  return JSON.parse(raw.slice(start, end + 1)) as AiStructuredBranch[];
}

export async function requestExpandIdeas(
  settings: AiSettings,
  node: CanvasNode
): Promise<AiBrainstormIdea[]> {
  const raw = await collectAiCompletion(
    settings,
    'Return ONLY a JSON array of 4 objects with keys "title" and "body" proposing concrete sub-ideas or next steps.',
    `Card Title: ${node.title}\nCard Content: ${node.content}`
  );
  const start = raw.indexOf('[');
  const end = raw.lastIndexOf(']');
  if (start < 0 || end <= start) return [];
  return (JSON.parse(raw.slice(start, end + 1)) as AiBrainstormIdea[]).slice(0, 5);
}
