<div align="center">

# Plainform<span style="color:#C6A86B">.</span>

### *The art of preserving intelligence.*

**Nothing lost. Everything refined.**

A calm, editorial document refinement and publishing workspace for AI-generated content.  
Paste raw Markdown, LaTeX equations, tables, and figures from ChatGPT or other AI assistants — edit freely, choose your paper, and export faithful PDFs.

<br>

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Open%20Plainform-C6A86B?style=for-the-badge&labelColor=141416)](https://arpittiwari1674.github.io/plainform/)

<br>

[![Offline Ready](https://img.shields.io/badge/Offline-Ready-C6A86B?style=flat-square&labelColor=141416)](./vendor)
[![No Account Required](https://img.shields.io/badge/Privacy-100%25%20Local-8FB89B?style=flat-square&labelColor=141416)](#-privacy--local-storage)
[![Dual PDF Engine](https://img.shields.io/badge/PDF-Vector%20%2B%20Paginated%20Client-F2F0EB?style=flat-square&labelColor=141416)](#-dual-pdf-engine)
[![Zero Build Step](https://img.shields.io/badge/Build-Zero%20Step-85817B?style=flat-square&labelColor=141416)](#-quick-start)

<br>

<img src="docs/assets/landing-desktop.png" alt="Plainform landing page featuring the live Gaussian integral transformation exhibit" width="900">

</div>

---

## Why Plainform?

When you copy an answer from ChatGPT or another AI assistant into a normal editor, formatting breaks: fractions turn into raw LaTeX, tables collapse, row breaks like `\\[4pt]` error out, and dark themes bleed into the entire interface.

**Plainform.** bridges that gap in one quiet instrument:

```text
ChatGPT / AI answer  →  Paste  →  Clean & interpret  →  Edit live  →  Customize paper  →  Export faithful PDF
```

---

## Highlights

- **Preserves Structure & Meaning** — Headings, nested lists, code blocks, ruled tables, callout boxes (`Definition`, `Key result`, `Note`, `Example`, `Important`), figures, and mathematical notation all stay intact.
- **Reliable Math Rendering** — Powered by locally bundled MathJax 3 (`tex-svg-full.js`) with an LRU equation cache, currency-safe `$20 and $5` parsing, table-cell `\|` normalization, and automatic repair of corrupted `\\[4pt]` row-spacing breaks inside `cases`, `aligned`, and `matrix` environments.
- **Built-in Business Study Sample** — Load **Q4 Business Review — Northstar Coffee Co.** with 3 theme-adaptive SVG charts, 3 financial tables, callout boxes, and unit-economics formulas to explore immediately.
- **Three Isolated Document Themes** — Only the **paper** changes; the workspace chrome stays dark and calm:
  - **Classic** — warm archival ivory (`#F8F4EA`)
  - **Dark Classic** — true pure black (`#000000`)
  - **Essential** — clean printer-ready white (`#FFFFFF`)
- **Full Source Ownership** — Editable monospace editor with a 120-step **Undo / Redo** stack, **Select All (`Ctrl+A`)**, **Image** insertion & drag-and-drop, **Clean**, **Clear**, and **Reset** controls, plus a collapsible **Saved Notes** rail backed by IndexedDB.
- **Offline-Ready** — MathJax, Marked, DOMPurify, html2canvas, and jsPDF are all pinned locally inside `vendor/`.

---

## Screenshots

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/workspace-business-classic.png" alt="Plainform workspace showing the Q4 Business Review sample on Classic warm paper">
      <p align="center"><sub><b>Workspace · Classic</b> — Business study sample with adaptive SVG charts, tables, and live 40:60 split</sub></p>
    </td>
    <td width="50%">
      <img src="docs/assets/workspace-dark-classic.png" alt="Plainform workspace showing pure black Dark Classic paper while the app chrome stays dark">
      <p align="center"><sub><b>Workspace · Dark Classic</b> — Pure <code>#000000</code> paper theme, textbook math &amp; boxes</sub></p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/mobile-preview.png" alt="Plainform responsive mobile preview mode" width="260"><br>
  <sub><b>Responsive Mobile Mode</b> — Dedicated Edit / Preview / Both tabs</sub>
</p>

---

## Dual PDF Engine

| Mode | How it runs | Output |
|---|---|---|
| **Client Paginated PDF** | Static site / GitHub Pages / opening `index.html` directly | Direct PDF download with lossless PNG pages, pre-rasterized 3.5× MathJax SVGs (zero equation duplication), real DOM pagination, orphan-heading guards, and repeated table headers. |
| **Vector PDF Engine** | Optional zero-dependency `node server.mjs` | Native selectable, searchable vector PDFs via installed Chrome/Edge CDP (`Page.printToPDF`) — ~0.7–1.0s per multi-page document with exact A3 / A4 / A5 / Letter / Legal dimensions and pure `#000000` backgrounds. |

Also included: **PNG / JPEG** multi-page image export, browser **Print** stylesheet, and clean **Copy** (Markdown source or Unicode plain text).

---

## Quick Start

### Option 1 — Static / Offline
Open `index.html` directly in any modern browser. All core rendering and client-side PDF libraries are bundled inside `vendor/`.

### Option 2 — Local Server with Native Vector PDFs
Requires Node.js 22+ and Google Chrome or Microsoft Edge:

```bash
node server.mjs
```

Then open **`http://127.0.0.1:4173`** (or double-click `start-plainform.bat` on Windows).

---

## Keyboard Shortcuts

| Shortcut | Action |
|---|---|
| `Ctrl / ⌘ + S` | Save current note to IndexedDB |
| `Ctrl / ⌘ + E` | Export PDF directly |
| `Ctrl / ⌘ + N` | Start a new note (with unsaved check) |
| `Ctrl / ⌘ + B` | Toggle saved notes rail |
| `Ctrl / ⌘ + A` | Select all text in editor |
| `Ctrl / ⌘ + Z` / `Ctrl + Y` | Undo / Redo (120-step history) |
| `Esc` | Close menus, dialogs, or mobile rail |
| `?` | Open shortcut guide |

---

## Project Structure

```text
plainform/
├── index.html                    # Landing page (#cover) & workspace shell (#app)
├── styles.css                    # Tokenized design system & isolated paper themes
├── app.js                        # State store, IndexedDB, parser, MathJax cache, composer & export
├── server.mjs                    # Zero-dependency local server + Chrome/Edge CDP vector PDF engine
├── start-plainform.bat           # Windows one-click launcher
├── vendor/                       # Offline pinned bundles (MathJax, Marked, DOMPurify, html2canvas, jsPDF)
├── docs/assets/                  # README preview screenshots
├── .github/workflows/pages.yml   # GitHub Pages deployment workflow (static site)
└── tests/                        # Automated headless Chrome CDP regression suite
```

---

## Privacy & Local Storage

- Notes, drafts, preferences, and attached images stay **locally on your device** in IndexedDB and `localStorage`.
- No accounts, no backend database, no analytics, and no document data sent to third parties.

---

<div align="center">
  <sub><b>Plainform.</b> — Built for the way you think.</sub>
</div>
