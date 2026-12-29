<div align="center">

# Plainform<span style="color:#C6A86B">.</span>

### *The art of preserving intelligence.*

Nothing lost. Everything refined.  
Turn copied responses from ChatGPT and other AI assistants into clean, editable, ready-to-share documents and PDFs — with headings, tables, charts, images, and formatting kept intact.

<br>

[![Open Live Demo](https://img.shields.io/badge/Live%20Demo-Open%20Plainform-C6A86B?style=for-the-badge&labelColor=141416)](https://arpittiwari1674.github.io/plainform/)

<br>

<img src="docs/assets/landing-desktop.png" alt="Plainform landing page" width="880">

</div>

---

## Why Plainform

Copying AI-generated answers into Word, Google Docs, or Notes usually breaks everything — tables fall apart, spacing disappears, headings turn flat, and formulas turn into raw text.

**Plainform** fixes that in seconds:

1. **Copy** any response from ChatGPT or another AI assistant.
2. **Paste** it into Plainform — headings, tables, callouts, charts, images, code, and formulas arrange themselves automatically.
3. **Organize & Edit** — keep everything in folders, reorder freely, rename inline, and adjust paper style, font size, and page size.
4. **Export** — download a clean PDF, print to selectable vector PDF, save pages as PNG/JPEG, or copy clean text.

---

## Who It's For

- **Work & business** — turn rough outlines, summaries, meeting notes, and quarterly reviews into polished reports.
- **Students & learners** — organize explanations, study guides, comparisons, and formulas into clean, readable notes.
- **Writers & researchers** — keep long-form drafts, references, charts, and images neatly structured in one place.
- **Developers** — save guides, documentation, comparison tables, and code snippets without broken formatting.

---

## Highlights

### Clean, Readable Documents
- **Instant formatting** — Markdown headings, bold/italic, nested lists, exact blank-line spacing, ruled tables, fenced code blocks (untouched), and highlight boxes (`Key result`, `Summary`, `Note`, `Example`, `Definition`, `Important`).
- **Images, charts & figures** — drag and drop PNG, JPEG, WebP, GIF, or SVG right into your document and keep them attached when saving or exporting.
- **Formulas built in** — when your notes include math or technical notation, inline and display formulas render cleanly instead of breaking into raw code.
- **Three paper themes** — the workspace stays calm and dark while only the document changes:
  - **Classic** — warm ivory paper for comfortable reading
  - **Dark Classic** — pure black paper for night mode
  - **Essential** — crisp white paper ready for printing

### Simple Workspace & Organization
- **Folders & subfolders** — collapsible inline folder tree (up to 3 levels) with clean guide lines, active highlights, and a `+` button on every folder.
- **Drag-and-drop reordering** — arrange files and folders however you like (or use **Move up / Move down** in `...` on touch and keyboard). Your order persists across reloads.
- **Library, Recent & Bin** — switch between your custom folder order, recently edited notes with search, and the Recovery Bin with one-click **Restore** or **Delete forever**.
- **Safe editing** — live autosave, **Undo / Redo**, inline rename (double-click or `F2`), `Alt+N` new note, `Ctrl+S` save, `Ctrl+E` export, unsaved-change prompts, and Undo toasts on delete.
- **Private & offline-first** — no sign-up, no cloud upload. Everything stays in your browser's IndexedDB, with full **JSON Backup & Restore** (notes, folders, images, and order).

### Flexible Export
- **Download PDF** — fast paginated PDF in **A3, A4, A5, Letter, or Legal** (Portrait or Landscape).
- **Print / Save as PDF** — crisp **selectable vector text** directly from your browser's print dialog.
- **PNG / JPEG pages** & **Copy text** — share individual pages as images or copy clean readable text.

---

## Preview

<table>
  <tr>
    <td width="50%">
      <img src="docs/assets/workspace-business-classic.png" alt="Plainform workspace in Classic theme">
      <p align="center"><sub><b>Classic</b> — Warm paper with charts &amp; tables</sub></p>
    </td>
    <td width="50%">
      <img src="docs/assets/workspace-dark-classic.png" alt="Plainform workspace in Dark Classic theme">
      <p align="center"><sub><b>Dark Classic</b> — Pure black paper, dark workspace</sub></p>
    </td>
  </tr>
</table>

<p align="center">
  <img src="docs/assets/mobile-preview.png" alt="Plainform mobile view" width="240"><br>
  <sub><b>Responsive everywhere</b> — Edit, Preview, and Both views on desktop, tablet, and mobile</sub>
</p>

---

## Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `Alt + N` | New note |
| `Ctrl + S` | Save note |
| `Ctrl + E` | Export PDF |
| `Ctrl + B` | Toggle sidebar |
| `F2` | Rename selected file or folder |
| `Ctrl + Z` / `Ctrl + Y` | Undo / Redo |
| `?` | Open shortcuts panel |

---

## Run Locally (Optional)

Use the **[Live Demo](https://arpittiwari1674.github.io/plainform/)** directly in your browser, or open `index.html` offline.

For **native headless-Chrome vector PDF downloads** locally (requires Node.js + Chrome or Edge):

```bash
node server.mjs
```

Then visit `http://127.0.0.1:4173` (or run `start-plainform.bat` on Windows).

### Tests

```bash
npm test
```

---

<div align="center">
  <sub><b>Plainform.</b> — Built for the way you think.</sub>
</div>
