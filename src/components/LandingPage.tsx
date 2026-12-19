import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  ChevronDown,
  Lock,
  MousePointer2,
  Play,
  Plus,
  Search,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react';
import { AuthProviderKind } from '../types';
import { STARTER_TEMPLATES } from '../utils/templates';
import { GoogleIcon, LucidProductMark, LucidWordmark, MicrosoftIcon } from './LucidBrand';

interface LandingPageProps {
  onGoLogin: (initialEmail?: string) => void;
  onQuickProviderLogin: (provider: AuthProviderKind) => void;
  onOpenTemplateAfterAuth: (templateId: string) => void;
}

const USE_CASES = [
  {
    id: 'flowcharts',
    title: 'Process maps and flowcharts',
    desc: 'Document complex workflows cleanly with smart connectors, auto-layout, and decision diamonds.',
    bullets: ['Smart orthogonal & curved connectors', 'Automatic flowchart & mind-map layout', 'Live alignment guides & snap-to-grid'],
    tools: ['Jira', 'Confluence', 'Slack'],
  },
  {
    id: 'ai',
    title: 'AI-generated diagrams',
    desc: 'Turn text prompts or messy sticky notes into structured diagrams in seconds using built-in AI.',
    bullets: ['Prompt-to-diagram process design', 'Zero-account hybrid AI (WebGPU / Ollama / BYO Key)', 'One-click selection summarize & expand'],
    tools: ['ChatGPT', 'Copilot', 'Claude'],
  },
  {
    id: 'org',
    title: 'Org and team planning',
    desc: 'Align teams around clear hierarchies, weekly planners, roadmaps, and Kanban boards.',
    bullets: ['Switch Canvas, Kanban & Table views', 'Nested Sub-Board frames for deep planning', 'Interactive checklists & tags'],
    tools: ['Notion', 'Asana', 'Google Workspace'],
  },
  {
    id: 'tech',
    title: 'Technical diagrams',
    desc: 'Visualize code snippets, APIs, database schemas, and UML flows side by side.',
    bullets: ['Syntax-highlighted Code Snippet cards', 'Embedded PDF & architecture specs', 'Cross-board bi-directional backlinks'],
    tools: ['GitHub', 'GitLab', 'Linear'],
  },
  {
    id: 'systems',
    title: 'Systems and architecture',
    desc: 'Design cloud topologies, microservices, and data pipelines with confidence.',
    bullets: ['Database, container & shape libraries', 'Version Snapshots time-travel restore', 'Portable .atlas, PNG, PDF & Markdown exports'],
    tools: ['AWS', 'Azure', 'GCP'],
  },
];

const CAPABILITIES = [
  {
    id: 'ai',
    label: 'Lucid AI',
    headline: 'Accelerate diagramming with intelligent prompts',
    body: 'Generate flowcharts, summarize selections, expand brainstorm branches, and ask questions directly about your active canvas.',
  },
  {
    id: 'data',
    label: 'Data linking',
    headline: 'Connect cards across boards with bi-directional links',
    body: 'Link any shape, note, or PDF card across multiple documents and fly directly between linked nodes with one click.',
  },
  {
    id: 'conditional',
    label: 'Conditional formatting',
    headline: 'Highlight status, priority, and spotlight branches',
    body: 'Color-code cards by Kanban status, tags, or spotlight mode to isolate dependencies during design reviews.',
  },
  {
    id: 'uml',
    label: 'UML markup',
    headline: 'Built-in code blocks and technical shape libraries',
    body: 'Combine syntax-highlighted code snippets, database cylinders, decision diamonds, and structured connectors.',
  },
  {
    id: 'layers',
    label: 'Layers',
    headline: 'Organize complexity with nested Sub-Boards & Snapshots',
    body: 'Double-click any Frame container to drill into its own dedicated sub-canvas and save version snapshots anytime.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  onGoLogin,
  onQuickProviderLogin,
  onOpenTemplateAfterAuth,
}) => {
  const [activeUseCase, setActiveUseCase] = useState(0);
  const [activeCapability, setActiveCapability] = useState('ai');
  const [showDemoModal, setShowDemoModal] = useState(false);

  const curCap = CAPABILITIES.find((c) => c.id === activeCapability) ?? CAPABILITIES[0];

  return (
    <div className="w-full h-full overflow-y-auto bg-white text-[#282C33] font-sans">
      {/* Tier 1 + Tier 2 Sticky Header */}
      <header className="sticky top-0 z-40 bg-white border-b border-[#DFE3E8]">
        {/* Global Top Bar */}
        <div className="max-w-[1320px] mx-auto px-6 h-14 flex items-center justify-between">
          <div className="flex items-center gap-7">
            <LucidWordmark />
            <nav className="hidden md:flex items-center gap-5 text-[14px] font-medium text-[#282C33]">
              {['Products', 'Solutions', 'Resources', 'Company'].map((item) => (
                <button
                  key={item}
                  onClick={() => onGoLogin()}
                  className="flex items-center gap-1 hover:text-[#AB4200] transition-colors"
                >
                  {item} <ChevronDown className="w-3.5 h-3.5 opacity-60" />
                </button>
              ))}
              <button onClick={() => onGoLogin()} className="hover:text-[#AB4200] transition-colors">
                Enterprise
              </button>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-[14px] shrink-0">
            <button
              onClick={() => onGoLogin()}
              className="px-3 py-1.5 font-medium text-[#282C33] hover:text-[#AB4200] whitespace-nowrap shrink-0"
            >
              Log in
            </button>
            <button
              onClick={() => setShowDemoModal(true)}
              className="hidden sm:inline-flex px-3.5 py-1.5 rounded border border-[#CED4DB] font-medium text-[#282C33] hover:bg-[#FAFBFC] whitespace-nowrap shrink-0"
            >
              Contact sales
            </button>
            <button
              onClick={() => onGoLogin()}
              className="px-4 py-1.5 rounded bg-[#282C33] text-white font-semibold hover:bg-[#1a1d22] transition-colors whitespace-nowrap shrink-0"
            >
              Sign up free
            </button>
          </div>
        </div>

        {/* Product Sub-bar */}
        <div className="border-t border-[#F2F3F5] bg-white">
          <div className="max-w-[1320px] mx-auto px-6 h-11 flex items-center justify-between text-[13px]">
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2 font-bold text-[#282C33]">
                <LucidProductMark size={18} />
                <span>Lucidchart</span>
              </div>
              <a href="#capabilities" className="hidden sm:inline text-[#4B5563] hover:text-[#AB4200]">
                Features
              </a>
              <a href="#use-cases" className="hidden sm:inline text-[#4B5563] hover:text-[#AB4200] flex items-center gap-1">
                Use cases
              </a>
              <a href="#templates" className="hidden sm:inline text-[#4B5563] hover:text-[#AB4200]">
                Templates
              </a>
            </div>
            <button
              onClick={() => setShowDemoModal(true)}
              className="text-[#282C33] font-medium hover:text-[#AB4200] flex items-center gap-1.5"
            >
              <Play className="w-3.5 h-3.5 fill-current" /> Watch a demo
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <section className="max-w-[1320px] mx-auto px-6 py-14 lg:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
        {/* Left CTA Column */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          <h1 className="text-4xl sm:text-[46px] font-extrabold tracking-tight leading-[1.1] text-[#282C33]">
            Diagramming powered by intelligence
          </h1>
          <p className="text-[17px] text-[#4B5563] leading-relaxed">
            Turn complex ideas into clear flowcharts, system architectures, and interactive visual workspaces — with built-in AI, folders, and offline-ready speed.
          </p>

          <div className="flex flex-col gap-3 max-w-md pt-1">
            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => onGoLogin()}
                className="py-3 rounded bg-[#282C33] text-white font-semibold text-[15px] hover:bg-[#1b1e24] transition-colors shadow-sm"
              >
                Sign up free
              </button>
              <button
                onClick={() => onGoLogin()}
                className="py-3 rounded border-2 border-[#282C33] bg-white text-[#282C33] font-semibold text-[15px] hover:bg-[#FAFBFC] transition-colors"
              >
                Log in
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <button
                onClick={() => onQuickProviderLogin('google')}
                className="py-2.5 px-3 rounded border border-[#CED4DB] bg-white hover:bg-[#FAFBFC] flex items-center justify-center gap-2 text-sm font-medium text-[#282C33]"
              >
                <GoogleIcon /> Google
              </button>
              <button
                onClick={() => onQuickProviderLogin('microsoft')}
                className="py-2.5 px-3 rounded border border-[#CED4DB] bg-white hover:bg-[#FAFBFC] flex items-center justify-center gap-2 text-sm font-medium text-[#282C33]"
              >
                <MicrosoftIcon /> Microsoft
              </button>
            </div>

            <p className="text-[11.5px] text-[#6B7280] leading-normal">
              By signing up, you agree to the{' '}
              <button onClick={() => onGoLogin()} className="text-[#AB4200] underline">
                Terms of Service
              </button>{' '}
              and acknowledge the{' '}
              <button onClick={() => onGoLogin()} className="text-[#AB4200] underline">
                Privacy Policy
              </button>
              .
            </p>
          </div>
        </div>

        {/* Right Interactive Editor Mockup */}
        <div className="lg:col-span-7">
          <div
            onClick={() => onGoLogin()}
            className="rounded-xl border border-[#DFE3E8] bg-white shadow-2xl overflow-hidden cursor-pointer group hover:border-[#FA7811] transition-colors"
          >
            {/* Mock Editor Header */}
            <div className="h-11 px-3 border-b border-[#DFE3E8] flex items-center justify-between bg-white">
              <div className="flex items-center gap-2.5 text-xs">
                <LucidProductMark size={18} />
                <span className="font-semibold text-[#282C33]">Blank document</span>
                <span className="px-1.5 py-0.5 rounded bg-[#F2F3F5] text-[10px] text-[#6B7280]">Saved</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="w-6 h-6 rounded-full bg-[#635DFF] text-white text-[10px] font-bold flex items-center justify-center">
                  L
                </span>
                <span className="px-2.5 py-1 rounded bg-[#282C33] text-white text-[11px] font-semibold flex items-center gap-1">
                  <Share2 className="w-3 h-3" /> Share
                </span>
              </div>
            </div>

            {/* Mock Formatting Bar */}
            <div className="h-9 px-3 border-b border-[#F2F3F5] bg-[#FAFBFC] flex items-center gap-3 text-[11px] text-[#4B5563]">
              <span className="font-medium">Inter</span>
              <span>12px</span>
              <span className="font-bold">B</span>
              <span className="italic">I</span>
              <span className="underline">U</span>
              <span className="w-3.5 h-3.5 rounded border border-[#CED4DB] bg-[#FA7811]" />
              <span className="w-3.5 h-3.5 rounded border border-[#CED4DB] bg-[#635DFF]" />
              <Lock className="w-3.5 h-3.5 ml-auto opacity-60" />
            </div>

            {/* Mock Canvas Area */}
            <div className="relative h-[320px] bg-[#FAFBFC] flex">
              {/* Left Tool Rail */}
              <div className="w-11 border-r border-[#DFE3E8] bg-white py-2.5 flex flex-col items-center gap-2.5">
                <div className="w-7 h-7 rounded bg-[#282C33] text-white flex items-center justify-center">
                  <Search className="w-3.5 h-3.5" />
                </div>
                <div className="w-7 h-7 rounded bg-[#2888FA]/10 text-[#2888FA] flex items-center justify-center">
                  <Sparkles className="w-3.5 h-3.5" />
                </div>
                <MousePointer2 className="w-4 h-4 text-[#282C33]" />
                <div className="w-4 h-4 border-2 border-[#282C33] rounded-sm" />
                <div className="w-4 h-4 border-2 border-[#282C33] rotate-45 scale-75" />
              </div>

              {/* Diagram Preview */}
              <div
                className="flex-1 relative overflow-hidden p-6"
                style={{
                  backgroundImage: 'radial-gradient(#CED4DB 1px, transparent 1px)',
                  backgroundSize: '20px 20px',
                }}
              >
                <svg className="w-full h-full" viewBox="0 0 520 260">
                  {/* Connectors */}
                  <path d="M 140 60 L 210 60" stroke="#64748B" strokeWidth="2" markerEnd="url(#hero-arrow)" />
                  <path d="M 270 100 L 270 140" stroke="#64748B" strokeWidth="2" />
                  <path d="M 330 60 L 400 60" stroke="#10B981" strokeWidth="2" />
                  <path d="M 330 185 L 400 185" stroke="#635DFF" strokeWidth="2" />

                  {/* Start Pill */}
                  <rect x="20" y="36" width="120" height="48" rx="24" fill="#FFF7ED" stroke="#FA7811" strokeWidth="2" />
                  <text x="80" y="64" textAnchor="middle" fontSize="12" fontWeight="700" fill="#282C33">
                    Trigger Idea
                  </text>

                  {/* Decision Diamond */}
                  <polygon points="270,22 335,60 270,98 205,60" fill="#EEF2FF" stroke="#635DFF" strokeWidth="2" />
                  <text x="270" y="64" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#282C33">
                    AI Assist?
                  </text>

                  {/* Node Right Top */}
                  <rect x="400" y="36" width="110" height="48" rx="8" fill="#ECFDF5" stroke="#10B981" strokeWidth="2" />
                  <text x="455" y="64" textAnchor="middle" fontSize="11.5" fontWeight="700" fill="#282C33">
                    Auto-Layout
                  </text>

                  {/* Node Bottom */}
                  <rect x="205" y="155" width="130" height="58" rx="8" fill="#FFFFFF" stroke="#2888FA" strokeWidth="2" />
                  <text x="270" y="188" textAnchor="middle" fontSize="12" fontWeight="700" fill="#282C33">
                    Build Diagram
                  </text>

                  {/* Collaborator Cursor */}
                  <g transform="translate(360, 118)">
                    <path d="M0 0 L12 6 L7 8 L5 13 Z" fill="#635DFF" />
                    <rect x="10" y="8" width="38" height="18" rx="9" fill="#635DFF" />
                    <text x="29" y="20" textAnchor="middle" fontSize="10" fontWeight="700" fill="#FFFFFF">
                      Leo
                    </text>
                  </g>
                </svg>

                <div className="absolute bottom-3 right-3 px-3 py-1.5 rounded-full bg-[#282C33] text-white text-xs font-semibold opacity-95 group-hover:bg-[#FA7811] transition-colors flex items-center gap-1.5">
                  Try interactive canvas <ArrowRight className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>

            {/* Bottom Page Tabs */}
            <div className="h-8 px-3 border-t border-[#DFE3E8] bg-white flex items-center justify-between text-[11px] text-[#4B5563]">
              <div className="flex items-center gap-2">
                {['Page 1', 'Page 2', 'Page 3'].map((p, idx) => (
                  <span
                    key={p}
                    className={`px-2 py-0.5 rounded ${
                      idx === 0 ? 'border-t-2 border-[#FA7811] font-bold text-[#282C33]' : 'opacity-70'
                    }`}
                  >
                    {p}
                  </span>
                ))}
                <Plus className="w-3.5 h-3.5 opacity-60" />
              </div>
              <span>- 100% +</span>
            </div>
          </div>
        </div>
      </section>

      {/* Customer Logo Strip */}
      <section className="bg-[#F7F4E4] py-8 border-y border-[#ECE7CE]">
        <div className="max-w-[1200px] mx-auto px-6 flex flex-wrap items-center justify-around gap-8 text-[#525866] font-bold tracking-widest uppercase text-sm opacity-75">
          <span>SONOS</span>
          <span>AMAZON</span>
          <span>SIEMENS</span>
          <span>HYUNDAI</span>
          <span>MCDONALD&apos;S</span>
          <span>B BRAUN</span>
        </div>
      </section>

      {/* Dark Feature Section: See your work take shape */}
      <section className="bg-[#282C33] text-white py-20">
        <div className="max-w-[1320px] mx-auto px-6 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-5 flex flex-col gap-7">
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tight">See your work take shape</h2>
            <div className="flex flex-col gap-5">
              <div className="border-l-2 border-[#FA7811] pl-4">
                <h3 className="font-bold text-lg">See your work take shape</h3>
                <p className="text-sm text-slate-300 mt-1">
                  Start from blank documents, smart shapes, or AI prompts to map processes clearly.
                </p>
              </div>
              <div className="border-l-2 border-slate-600 pl-4">
                <h3 className="font-bold text-lg text-slate-200">Align people and priorities</h3>
                <p className="text-sm text-slate-400 mt-1">
                  Organize work into folders, sub-boards, Kanban columns, and presentation slides.
                </p>
              </div>
              <div className="border-l-2 border-slate-600 pl-4">
                <h3 className="font-bold text-lg text-slate-200">Take action on insights</h3>
                <p className="text-sm text-slate-400 mt-1">
                  Synthesize notes, link cards across documents, and export to PNG, PDF, Markdown, or .atlas.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="rounded-xl border border-slate-600 bg-[#1E2126] p-5 shadow-2xl">
              <div className="rounded-lg bg-white text-[#282C33] p-5 shadow-lg max-w-md mx-auto">
                <div className="flex items-center gap-2 font-bold text-sm mb-3">
                  <Sparkles className="w-4 h-4 text-[#2888FA]" />
                  <span>Lucid AI</span>
                  <span className="ml-auto px-2 py-0.5 rounded bg-[#EEF2FF] text-[#635DFF] text-[10px] font-bold">
                    AGENTIC
                  </span>
                </div>
                <div className="rounded border border-[#DFE3E8] bg-[#FAFBFC] p-3 text-xs text-[#4B5563] mb-3">
                  &ldquo;Design a customer onboarding process with automated verification and fallback review&rdquo;
                </div>
                <div className="text-[11px] font-semibold text-[#6B7280] mb-2">Try these first:</div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={() => onGoLogin()}
                    className="px-2.5 py-1.5 rounded border border-[#DFE3E8] hover:border-[#FA7811] text-xs font-medium flex items-center gap-1.5"
                  >
                    Design a process <span className="text-[9px] px-1 rounded bg-[#FA7811]/15 text-[#CC4E00] font-bold">AGENTIC</span>
                  </button>
                  <button
                    onClick={() => onGoLogin()}
                    className="px-2.5 py-1.5 rounded border border-[#DFE3E8] hover:border-[#FA7811] text-xs font-medium"
                  >
                    Summarize selection
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Mint Use-Case Carousel */}
      <section id="use-cases" className="bg-[#B8F5ED] py-20">
        <div className="max-w-[1320px] mx-auto px-6">
          <h2 className="text-3xl font-extrabold text-[#282C33] text-center max-w-2xl mx-auto mb-10">
            How teams use Lucidchart to create diagrams with intelligence
          </h2>

          <div className="flex flex-wrap justify-center gap-2 mb-8">
            {USE_CASES.map((u, idx) => (
              <button
                key={u.id}
                onClick={() => setActiveUseCase(idx)}
                className={`px-4 py-2 rounded-full text-xs font-semibold transition-all ${
                  activeUseCase === idx
                    ? 'bg-[#282C33] text-white shadow'
                    : 'bg-white/80 text-[#282C33] hover:bg-white'
                }`}
              >
                {u.title}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {USE_CASES.slice(0, 3).map((u, i) => {
              const isActive = i === activeUseCase % 3;
              return (
                <div
                  key={u.id}
                  onClick={() => setActiveUseCase(i)}
                  className={`rounded-xl bg-white p-6 flex flex-col gap-4 cursor-pointer transition-all ${
                    isActive ? 'border-2 border-[#CC4E00] shadow-lg' : 'border border-[#DFE3E8]'
                  }`}
                >
                  <h3 className="font-bold text-lg text-[#282C33]">{u.title}</h3>
                  <p className="text-sm text-[#4B5563]">{u.desc}</p>
                  <ul className="flex flex-col gap-2 text-xs text-[#282C33]">
                    {u.bullets.map((b) => (
                      <li key={b} className="flex items-start gap-2">
                        <Check className="w-4 h-4 text-[#CC4E00] shrink-0" />
                        <span>{b}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-auto pt-3 border-t border-[#F2F3F5] flex items-center justify-between">
                    <span className="text-[11px] text-[#6B7280]">{u.tools.join(' • ')}</span>
                    <button onClick={() => onGoLogin()} className="text-xs font-bold text-[#AB4200] hover:underline flex items-center gap-1 whitespace-nowrap shrink-0">
                      Learn more <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Beige Templates Gallery */}
      <section id="templates" className="bg-[#F7F4E4] py-20">
        <div className="max-w-[1320px] mx-auto px-6">
          <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="text-3xl font-extrabold text-[#282C33]">Where seeing becomes doing, faster</h2>
              <p className="text-sm text-[#4B5563] mt-1">Jumpstart your workspace with ready-to-customize diagram templates.</p>
            </div>
            <button onClick={() => onGoLogin()} className="text-sm font-bold text-[#AB4200] hover:underline flex items-center gap-1">
              Explore templates <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {STARTER_TEMPLATES.map((t) => (
              <div
                key={t.id}
                onClick={() => onOpenTemplateAfterAuth(t.id)}
                className="rounded-xl border border-[#DFE3E8] bg-white p-5 hover:border-[#CC4E00] hover:shadow-md transition-all cursor-pointer flex flex-col gap-3"
              >
                <div className="h-28 rounded-lg bg-[#FAFBFC] border border-[#F2F3F5] flex items-center justify-center relative overflow-hidden">
                  <div className="flex items-center gap-3">
                    <span className="w-16 h-9 rounded border-2" style={{ borderColor: t.accentHex, backgroundColor: `${t.accentHex}18` }} />
                    <span className="w-5 h-0.5 bg-slate-400" />
                    <span className="w-10 h-10 rotate-45 border-2" style={{ borderColor: '#635DFF', backgroundColor: '#635DFF18' }} />
                    <span className="w-5 h-0.5 bg-slate-400" />
                    <span className="w-16 h-9 rounded-full border-2 border-emerald-500 bg-emerald-50" />
                  </div>
                </div>
                <div className="font-bold text-sm text-[#282C33]">{t.name}</div>
                <p className="text-xs text-[#4B5563]">{t.subtitle}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Capabilities Tabs */}
      <section id="capabilities" className="bg-white py-20">
        <div className="max-w-[1100px] mx-auto px-6">
          <h2 className="text-3xl font-extrabold text-center text-[#282C33] mb-8">
            Capabilities for next-generation diagramming
          </h2>
          <div className="flex flex-wrap justify-center gap-6 border-b border-[#DFE3E8] mb-8">
            {CAPABILITIES.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveCapability(c.id)}
                className={`pb-3 text-sm font-semibold border-b-2 transition-colors ${
                  activeCapability === c.id
                    ? 'border-[#FA7811] text-[#CC4E00]'
                    : 'border-transparent text-[#4B5563] hover:text-[#282C33]'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          <div className="rounded-2xl border border-[#DFE3E8] bg-[#FAFBFC] p-8 grid grid-cols-1 md:grid-cols-2 gap-8 items-center">
            <div>
              <span className="px-2.5 py-1 rounded bg-[#FA7811]/15 text-[#CC4E00] text-xs font-bold">{curCap.label}</span>
              <h3 className="text-2xl font-extrabold mt-3 text-[#282C33]">{curCap.headline}</h3>
              <p className="text-sm text-[#4B5563] mt-3 leading-relaxed">{curCap.body}</p>
              <button
                onClick={() => onGoLogin()}
                className="mt-5 px-5 py-2.5 rounded bg-[#282C33] text-white text-sm font-semibold hover:bg-[#1a1d22]"
              >
                Try in workspace
              </button>
            </div>
            <div className="h-52 rounded-xl bg-white border border-[#DFE3E8] shadow-inner flex flex-col items-center justify-center p-4 gap-3">
              <Users className="w-10 h-10 text-[#635DFF]" />
              <div className="text-xs font-semibold text-[#282C33]">Interactive Diagramming Canvas Ready</div>
              <div className="text-[11px] text-[#6B7280] text-center">
                Full shape library, folders, multi-page tabs, and offline IndexedDB persistence.
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Final CTA & Footer */}
      <section className="bg-[#282C33] text-white py-16 text-center px-6">
        <h2 className="text-3xl font-extrabold mb-3">Ready to map out your next big idea?</h2>
        <p className="text-sm text-slate-300 mb-6">Sign up free or log in to access your documents workspace.</p>
        <button
          onClick={() => onGoLogin()}
          className="px-7 py-3 rounded bg-[#FA7811] text-white font-bold text-sm hover:bg-[#EB5A00] transition-colors"
        >
          Sign up free
        </button>
      </section>

      <footer className="bg-[#1E2126] text-slate-400 py-12 px-6 text-xs">
        <div className="max-w-[1320px] mx-auto grid grid-cols-2 sm:grid-cols-5 gap-8">
          <div className="col-span-2 sm:col-span-1">
            <LucidWordmark dark />
            <p className="mt-3 text-[11px] leading-relaxed">
              Visual collaboration & intelligent diagramming for modern teams.
            </p>
          </div>
          {[
            ['Product', ['Lucidchart', 'Flowcharts', 'Org Charts', 'Templates']],
            ['Use Cases', ['Systems Architecture', 'Process Mapping', 'Mind Mapping', 'AI Diagrams']],
            ['Workspace', ['Documents Home', 'Folders & Sharing', 'Version Snapshots', 'Offline Mode']],
            ['Account', ['Log in', 'Sign up free', 'Enter Join ID', 'Privacy & Security']],
          ].map(([heading, links]) => (
            <div key={heading as string}>
              <div className="font-bold text-white mb-3">{heading as string}</div>
              <ul className="flex flex-col gap-2">
                {(links as string[]).map((l) => (
                  <li key={l}>
                    <button onClick={() => onGoLogin()} className="hover:text-white">
                      {l}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </footer>

      {/* Watch Demo / Contact Modal */}
      {showDemoModal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4" onClick={() => setShowDemoModal(false)}>
          <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-xl max-w-md w-full p-6 shadow-2xl">
            <h3 className="font-extrabold text-lg text-[#282C33]">Start Diagramming Instantly</h3>
            <p className="text-sm text-[#4B5563] mt-2">
              Create your free workspace account or sign in with Google/Microsoft to open the full interactive Lucidchart workspace.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button onClick={() => setShowDemoModal(false)} className="px-4 py-2 rounded border border-[#CED4DB] text-xs font-semibold">
                Close
              </button>
              <button
                onClick={() => {
                  setShowDemoModal(false);
                  onGoLogin();
                }}
                className="px-4 py-2 rounded bg-[#282C33] text-white text-xs font-semibold"
              >
                Open Workspace →
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
