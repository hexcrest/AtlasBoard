<div align="center">
  <img src="public/atlasboard.png" alt="AtlasBoard Icon" width="108" height="108" />
  <h1>AtlasBoard</h1>
  <p><strong>Offline-first infinite zoom whiteboard & visual thinking web workspace — deployed on Vercel.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/PWA-Offline%20First-10B981?style=for-the-badge" alt="Offline-First PWA" />
    <img src="https://img.shields.io/badge/Vercel-Deployed-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
  </p>

  <p>
    <a href="https://atlasboard-black.vercel.app"><strong>Launch Live App →</strong></a> •
    <a href="#key-features">Features</a> •
    <a href="#zero-account-hybrid-ai-engine">Hybrid AI Engine</a> •
    <a href="#controls--shortcuts">Controls</a> •
    <a href="#local-development">Local Development</a>
  </p>
</div>

---

## Overview

**AtlasBoard** is an offline-first infinite canvas visual thinking web application inspired by Miro and AtlasCanvas, built with **React, TypeScript, Tailwind CSS, IndexedDB, and an offline Service Worker (PWA)**.

### Privacy & Offline-First Guarantees
- **No Accounts, No Login, No Telemetry:** Opens immediately with zero sign-up, zero cloud sync, and zero analytics.
- **Strictly On-Demand Network:** When AI is set to **Disabled** (default), AtlasBoard makes **zero external network requests** after the app shell caches offline. Network calls only occur when you explicitly load an in-browser WebGPU model or trigger a Local Server / BYO API prompt.
- **100% Local IndexedDB Storage:** Boards, nested sub-boards, cards, coordinates, connectors, freehand strokes, cross-board backlinks, snapshots, and media blobs (images, PDFs, voice memos) live locally inside browser IndexedDB.

---

## Key Features

### Infinite Zoom & Pan Canvas (5%–500%)
- **Adaptive Dot-Grid Canvas:** Smooth wheel zoom toward cursor, `Space+Drag` / middle-click / background pan, and two-finger touch pinch-to-zoom.
- **Tabbed Boards & Nested Sub-Boards:** Browser-style top tabs plus double-click **Sub-Board Frames** to drill into nested child canvases with breadcrumb navigation.
- **Smart Connectors & Selection:** Box/marquee multi-select, edge-port drag-to-connect **Bezier** or **Orthogonal** arrows with labels, alignment guides, snap-to-grid, Undo/Redo (`Ctrl+Z` / `Ctrl+Y`), and a collapsible bottom-right **Minimap** with Fit-to-Screen and Reset Zoom (100%).
- **Freehand Ink:** Pen and highlighter tools with quadratic Bezier stroke smoothing.

### 6 Connected Rich Content Node Types
1. **Rich Notes & Sticky Cards:** Colored header bars, Markdown body, interactive checkboxes toggleable on canvas, and `#tags`.
2. **Images & Screenshots:** Drag-and-drop files onto the canvas, file picker, or `Ctrl+V` clipboard paste stored in IndexedDB.
3. **PDF Viewer Cards:** Local `.pdf` rendering via `pdfjs-dist` with inline page preview, prev/next controls, and a full-screen reader modal.
4. **Code Snippet Cards:** Syntax highlighting (`TypeScript`, `JavaScript`, `Kotlin`, `Python`, `HTML`, `CSS`, `JSON`, `SQL`, `Bash`), language badge, 1-tap Copy, and optional AI Explain/Refactor.
5. **Voice Recording Cards:** Browser `MediaRecorder` audio capture straight onto the canvas with waveform visualization and playback scrubber.
6. **Diagrams & Frames:** Rectangles, decision diamonds, circles, and nested Sub-Board frames.

### One-Click Auto-Transform Selection
Select **2 or more cards** to reveal the floating **Transform Selection** bar — works **100% deterministically offline**, and upgrades semantically when an AI provider is active:
- **→ Mind Map:** Places a central root hub and arranges selected cards radially with color-coded curved branches.
- **→ Flowchart:** Organizes cards into a clean DAG/pipeline with directional arrows and decision diamonds.
- **→ Slides (Presentation Mode):** Numbers Slide 1, 2, 3… and launches **Prezi-style Presentation Mode** flying from card to card.

### Offline Power Features
- **Bi-Directional Links & Backlinks Panel:** Link any card across boards and jump straight to referenced cards.
- **Instant Full-Text Offline Search (`Ctrl+F`):** Search across all boards, notes, checklists, code snippets, and tags.
- **Kanban & Sortable Table Views:** Switch between Canvas, Kanban (*To Do / Doing / Done / Backlog*), and Table views seamlessly.
- **Focus Spotlight Mode:** Long-press or tap Spotlight to dim unrelated nodes and isolate connected branches.
- **Version Snapshots, 5 Starter Templates, `.atlas` Archives & Exports:** Save/restore snapshots, apply built-in templates (*System Architecture*, *Weekly Study Planner*, *App Roadmap*, *Cornell Notes*, *SWOT Matrix*), export/import portable `.atlas` (`.zip`) backups, and export **PNG**, **PDF**, or **Markdown**.

---

## Zero-Account Hybrid AI Engine

Configure inside **AI Engine Settings**:
- **Disabled (Default / Pure Offline):** Zero network requests; all deterministic features remain active.
- **In-Browser WebGPU (WebLLM):** Download and run compact models (*SmolLM2 360M*, *Qwen 2.5 1.5B*, *Gemma 2 2B*) directly in browser GPU memory + cache.
- **Local AI Server:** Connect to **Ollama** (`localhost:11434/v1`), **LM Studio** (`localhost:1234/v1`), or a LAN OpenAI-compatible server with `/models` auto-fetch.
- **BYO Cloud API Key:** Use your own key for **OpenAI**, **Google Gemini**, **Anthropic Claude**, **OpenRouter**, **Groq**, or Custom URL (stored strictly locally in browser storage).

---

## Controls & Shortcuts

| Action | Shortcut / Gesture |
| :--- | :--- |
| **Zoom Canvas (5%–500%)** | Mouse Wheel / Two-finger Pinch |
| **Pan Canvas** | `Space + Drag` / Middle-Click / Background Drag |
| **Undo / Redo** | `Ctrl+Z` / `Ctrl+Y` (`Ctrl+Shift+Z`) |
| **Global Search** | `Ctrl+F` |
| **Select All / Delete** | `Ctrl+A` / `Delete` |
| **Paste Clipboard Image** | `Ctrl+V` |
| **Enter Sub-Board / Edit Card** | Double-click Frame or Card |
| **Focus Spotlight** | Long-press Card / Spotlight Button |

---

## Local Development

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # Type-check and build production dist/
```

---

## License

Licensed under the [MIT License](LICENSE).
