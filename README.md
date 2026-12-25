<div align="center">
  <img src="public/atlasboard.png" alt="AtlasBoard Icon" width="108" height="108" />
  <h1>AtlasBoard</h1>
  <p><strong>Online collaborative infinite-zoom whiteboard &amp; visual diagramming web app — 100% Free with Google Drive Sync, Email Auth &amp; View/Edit Share Links.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Google%20Drive-Sync-4285F4?style=for-the-badge&logo=googledrive&logoColor=white" alt="Google Drive Sync" />
    <img src="https://img.shields.io/badge/Supabase-Realtime-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase Realtime" />
    <img src="https://img.shields.io/badge/Vercel-Deployed-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
  </p>

  <p>
    <a href="https://atlasboard-black.vercel.app/#/landing"><strong>Open AtlasBoard Landing Page →</strong></a> •
    <a href="https://atlasboard-black.vercel.app/">Live App</a> •
    <a href="#online-architecture--accounts">Online Architecture</a> •
    <a href="#key-features--functions">Features</a> •
    <a href="#controls--keyboard-shortcuts">Shortcuts</a> •
    <a href="#credits">Credits</a>
  </p>
</div>

---

## Live Website

- **Landing Page (direct link):** [https://atlasboard-black.vercel.app/#/landing](https://atlasboard-black.vercel.app/#/landing)
- **Canonical Web App URL:** [https://atlasboard-black.vercel.app/](https://atlasboard-black.vercel.app/)
- **Privacy Policy & Terms:** [`/privacy.html`](https://atlasboard-black.vercel.app/privacy.html) · [`/terms.html`](https://atlasboard-black.vercel.app/terms.html)

---

## Overview

**AtlasBoard** is an online collaborative whiteboard and precision diagramming web application combining **Lucidchart**-grade structured diagrams with **Miro**-style flexible whiteboarding — **100% free** with zero paid plans or feature locks.

> **Online-First Design:** AtlasBoard is an online web app (not strictly offline). It syncs diagrams to **Google Drive**, supports **Google OAuth** and **Email & Password** accounts, streams live multiplayer edits and cursors via **Supabase Realtime** (plus multi-tab `BroadcastChannel`), and generates **Can view only** / **Can view & edit** share links that work directly in any browser without requiring an account for viewers — while keeping fast local **IndexedDB** persistence so your boards remain responsive.

---

## Online Architecture & Accounts

- **Continue with Google:** Live Google Identity Services sign-in + optional **Google Drive (`AtlasBoard/`)** folder auto-sync for `.atlas.json` backups.
- **Email ID & Password Sign Up / Log In:** Dedicated Log In and Sign Up flows on `/#/login` powered by Supabase Auth when configured, with automatic browser-side **PBKDF2-SHA256** (`100,000` iterations + salt) fallback.
- **Share Links with View / Edit Permissions (No Account Needed to View):**
  - Choose **Can view only** (`perm=view`) or **Can view & edit** (`perm=edit`) directly in the Share dialog.
  - Generates self-contained compressed share URLs (`&d=z...`) alongside cloud persistence so recipients can open **Can view only** boards immediately without signing up or logging in (`View only` badge, hidden editing tools, locked dragging/editing).
- **Real-Time Live Collaboration:** Shared collaborator cursors, live canvas sync, countdown timer (`Alt+5`), dot voting (`Shift+V`), and pinned canvas comments (`C`).

---

## Key Features & Functions

### Infinite Canvas & Precision Workspace (`5%`–`500%` Zoom)
- **Canvas-Only Smooth Zoom:** Mouse wheel and pinch zoom scale only the infinite canvas while keeping toolbars, headers, and HUD crisp.
- **Square / Dot / None Grids & Dual Themes:** Toggle between Engineering Square Grid, Dot Grid, or Clean Canvas in **Light Paper** or **Dark Canvas** mode inside **Board Settings**.
- **Draw-to-Place Tool Selectors & Hover Shortcuts:** Hover any tool on the left rail to see its keyboard shortcut (`V`, `N`, `S`, `T`, `A`, `F`, `P`, `B`, `E`, `L`, `C`), and drag/click on the canvas to place items exactly where you want.
- **Element-Specific Floating Toolbars:** Selecting any item opens only the contextual controls relevant to that item directly beneath it.

### Diagrams, Text Boxes, Shapes & Connectors
- **Text Boxes (`T`) with Direct Inline Typing & Shape Swap (`Shape ⇄`):**
  - Placing a Text Box immediately focuses the inline editor; clicking a selected Text Box, pressing **Edit**, or double-clicking edits text inline, and pressing `Escape` or clicking outside commits changes cleanly.
  - Convert any Text Box or Shape on the fly via **`Shape ⇄`** into 16 vector shapes or a Sticky Note without losing text.
- **16+ Vector Flowchart Shapes (`R`, `D`, `O`, etc.):**
  - Process, Rounded Rectangle, Decision Diamond, Terminator Pill, Circle, Database, Document/Subroutine, Parallelogram, Hexagon, Octagon, Cloud, Star, Arrows, Callout, and Brace.
  - Independent **Fill Color** (including transparent) and **Border Color** pickers, border width/style, rotation, resize handles, and font controls.
- **Freestanding & Node-Attached Lines (`A`):**
  - Draw lines directly across the canvas or snap between shape edge ports with draggable endpoint handles.
  - Full **Line Contextual Toolbar:** **Line Type** (*Straight, Elbow, Bendy, Cyclical, Sketch*), **Line Color**, **Stroke Width** (`1px–8px`), **Line Style** popover (6 dash/dot patterns, Double Line, Text Pill, Line Jump, and Endpoint Size `0.5x–2x`), independent **Left & Right Endpoint Arrowheads**, **Swap Endpoints**, **Label Editor**, **Lock Line**, and **Delete**.

### Rich Whiteboarding, Organization & Exports
- **Sticky Notes (`N`):** 24-color Miro palette + Bulk Sticky Note creator.
- **Frames & Nested Sub-Boards (`F`):** Standard Frames with auto **Grid layout**, Swimlanes, Multi-lane Pools, Tables, Timelines, and Text Pads — double-click a Frame to enter its nested Sub-Board.
- **Rich Media Cards:** Image & clipboard screenshot paste (`Ctrl+V`), inline **PDF Viewer** cards with fullscreen reader, syntax-highlighted **Code Snippet** cards, and **Voice Recording** cards.
- **Freehand Tools:** Smooth Pen (`P`), Highlighter (`B`), Eraser (`E`), and Laser Pointer (`L`).
- **One-Click Selection Transforms:** Select 2+ items to auto-arrange into a **Mind Map**, **Flowchart**, or **Prezi-style Slide Presentation** (`F5`).
- **Power Productivity:** Multi-page document tabs (`Page 1`, `+`), **Version Snapshots** history, cross-board **Backlinks**, **Focus Spotlight** mode, **Global Search (`Ctrl+F`)**, and **Export** to `.atlas` (`.zip`), PNG, PDF, and Markdown.

---

## Controls & Keyboard Shortcuts

| Action | Control / Shortcut |
| :--- | :--- |
| **Select / Box Marquee** | Left-click / Left-click drag |
| **Move / Pan Canvas** | **Right-click drag** or `Space + Drag` or Middle-click drag |
| **Zoom Canvas (5%–500%)** | Mouse Wheel / `Ctrl + Scroll` / `+` / `-` / `0` (100%) / `1` (Fit) |
| **Undo / Redo** | `Ctrl+Z` / `Ctrl+Y` (`Ctrl+Shift+Z`) |
| **Search / Delete / Duplicate** | `Ctrl+F` / `Delete` / `Ctrl+D` |
| **Sticky / Text / Shape / Line / Frame** | `N` / `T` / `R` · `D` · `O` / `A` / `F` |
| **Pen / Highlighter / Eraser / Laser / Comment** | `P` / `B` / `E` / `L` / `C` |
| **Present Mode / Settings / Help** | `F5` / `Ctrl+,` / `?` |

---

## Tech Stack & Cloud Setup

- **Frontend:** React 19, TypeScript 5.8, Vite 6, Tailwind CSS 4, Lucide Icons, `pdfjs-dist`, `jspdf`, `jszip`
- **Hosted on:** Vercel (`https://atlasboard-black.vercel.app/`)
- **Optional Environment Variables (Vercel):**
  - `VITE_GOOGLE_CLIENT_ID` — Enables live Google OAuth popup & Google Drive `AtlasBoard/` sync.
  - `VITE_SUPABASE_URL` & `VITE_SUPABASE_ANON_KEY` — Enables cross-device Email & Password auth + Supabase Realtime cursor/board sync (apply [`supabase_schema.sql`](supabase_schema.sql) once in Supabase SQL Editor).

```bash
npm install
npm run dev      # Start local Vite dev server
npm run build    # Type-check with tsc and build production bundle into dist/
```

---

## Credits

Created & maintained by **Subrata Das** — [github.com/hexcrest](https://github.com/hexcrest) · [AtlasBoard Repository](https://github.com/hexcrest/AtlasBoard)
