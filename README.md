<div align="center">
  <img src="public/atlasboard.png" alt="AtlasBoard Icon" width="108" height="108" />
  <h1>AtlasBoard</h1>
  <p><strong>Real-time collaborative infinite zoom whiteboard &amp; intelligent diagramming workspace — 100% Free with Google Drive Sync.</strong></p>

  <p>
    <img src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=black" alt="React 19" />
    <img src="https://img.shields.io/badge/TypeScript-5.8-3178C6?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white" alt="Vite" />
    <img src="https://img.shields.io/badge/Google%20Drive-Sync-4285F4?style=for-the-badge&logo=googledrive&logoColor=white" alt="Google Drive Sync" />
    <img src="https://img.shields.io/badge/Supabase-Realtime-3ECF8E?style=for-the-badge&logo=supabase&logoColor=white" alt="Supabase Realtime" />
    <img src="https://img.shields.io/badge/Vercel-Deployed-000000?style=for-the-badge&logo=vercel&logoColor=white" alt="Vercel" />
  </p>

  <p>
    <a href="https://atlasboard-black.vercel.app"><strong>Launch Live App →</strong></a> •
    <a href="#key-features">Features</a> •
    <a href="#google-login--google-drive-setup">Google Drive Setup</a> •
    <a href="#supabase-realtime-setup">Realtime Setup</a> •
    <a href="#controls--shortcuts">Controls</a>
  </p>
</div>

---

## Overview

**AtlasBoard** combines **Miro** real-time collaborative whiteboarding with **Lucidchart** precision diagramming — completely free with zero paid tiers or subscription walls.

### Online-First Collaboration & Storage
- **Google OAuth Sign-In + Google Drive Folder Storage:** Sign in with your Google account to auto-create an `AtlasBoard/` folder in your Google Drive and sync `.atlas.json` diagrams directly across browsers and devices.
- **Real-Time Multiplayer Cursors & Facilitation:** Live collaborator cursors, laser pointer trails, animated emoji reactions, shared countdown timer, dot voting, and pinned canvas comment threads.
- **100% Free Feature Access:** Unlimited documents, folders, shapes, AI diagramming, version snapshots, and PNG/PDF/Markdown/`.atlas` exports.

---

## Key Features

### Lucidchart + Miro Canvas Parity (5%–500% Zoom)
- **Engineering Square Grid & Dark/Light Modes:** Crisp major/minor square engineering grid, toggleable Dot Grid, and Dark Canvas mode.
- **Left Vertical Tool Dock:** Global Search (`Ctrl+F`), Atlas AI, Cursor, Miro Sticky Notes (24 colors + Bulk Mode), Flowchart Shapes Drawer, Text Tool (`T`), Smart Connectors (`Curved`, `Orthogonal`, `Straight`, `Sketch`), Sub-Board Frames, Media Uploads, Freehand Pen / Highlighter / Eraser / Laser Pointer, and Pinned Comments (`💬`).
- **Multi-Page Documents & Sub-Boards:** Bottom page tabs (`Page 1`, `Page 2`, `+`) plus double-click nested Sub-Board frames.
- **One-Click Selection Transform:** Convert 2+ selected nodes into a **Mind Map**, **Flowchart**, or **Prezi-style Slide Presentation**.
- **Multiple Views:** Switch between **Canvas**, **Kanban** (*To Do / Doing / Done*), and **Table** views anytime.

---

## Google Login & Google Drive Setup

To enable the live Google Sign-In popup and `AtlasBoard/` Google Drive folder sync on your deployment:
1. Create a free **OAuth 2.0 Web Application Client ID** in [Google Cloud Console](https://console.cloud.google.com/apis/credentials) with the **Google Drive API** enabled.
2. Add your deployment origin (e.g., `https://atlasboard-black.vercel.app`) to **Authorized JavaScript origins**.
3. Set `VITE_GOOGLE_CLIENT_ID` in Vercel Environment Variables (or paste it directly inside **Sign In → Setup** or **Cloud Settings** in the app).

---

## Supabase Realtime Setup

Same-browser multi-tab live collaboration works out of the box via `BroadcastChannel`. To sync live cursors, reactions, timer, comments, and shared board links (`/#/document/<id>?share=1` or Join ID) across devices:
1. Run `supabase_schema.sql` in your Supabase SQL Editor.
2. Set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in Vercel Environment Variables (or paste them inside **Cloud Settings** in the app).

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
| **Edit Text / Sticky / Sub-Board** | Double-click Card or Frame |
| **Focus Spotlight** | Long-press Card / Spotlight Button |

---

## Local Development

```bash
npm install
npm run dev      # Start Vite dev server
npm run build    # Type-check and build production dist/
```
