<div align="center">

# Plainform<span style="color:#C6A86B">.</span>

### *The art of preserving intelligence.*

Nothing lost. Everything refined.  
Turn copied responses from ChatGPT and other AI assistants into clean, editable, beautifully typeset documents — and export them without losing a single equation, table, or line break.

<br>

[![Open Live Demo](https://img.shields.io/badge/Live%20Demo-Open%20Plainform-C6A86B?style=for-the-badge&labelColor=141416)](https://arpittiwari1674.github.io/plainform/)

<br>

<img src="docs/assets/landing-desktop.png" alt="Plainform landing page" width="880">

</div>

---

## Why Plainform

Copying AI-generated notes into a normal document editor usually breaks formatting — fractions flatten, matrices split, tables collapse, and spacing disappears.

**Plainform** keeps your content intact from paste to PDF:

1. **Copy** any answer from ChatGPT or another AI assistant.
2. **Paste** it into Plainform — headings, LaTeX equations, matrices, tables, code blocks, callouts, and images render automatically.
3. **Organize & Edit** — keep notes in folders, reorder freely, rename inline, tweak typography and paper style.
4. **Export** — download as a paginated PDF, vector PDF via Print, PNG/JPEG pages, or plain text.

---

## Who It's For

- **Students & exam prep** — turn explanations, derivations, and probability/math solutions into compact textbook-style notes.
- **Researchers & developers** — preserve equations, algorithms, code blocks, and comparison tables in one clean document.
- **Business & study reports** — refine structured summaries, metrics, and charts into polished, shareable PDFs.

---

## Highlights

### Refinement & Typesetting
- **Faithful math rendering** — inline & display equations, fractions, roots, integrals, summations, aligned derivations, cases, matrices (including inline matrices), conditional probability, and boxed answers.
- **Readable error handling** — invalid LaTeX displays clearly as raw source instead of turning into a black box, while the rest of the document renders normally.
- **Structured layouts** — ruled Markdown & HTML tables, fenced code blocks (untouched), nested lists, exact blank-line spacing, and textbook boxes (`Definition`, `Theorem`, `Important`, `Key result`, `Note`, `Example`).
- **Three document themes** — the workspace stays calm and dark while only the paper changes:
  - **Classic** — warm ivory paper for long reading
  - **Dark Classic** — pure black paper for night study
  - **Essential** — crisp white academic paper for printing

### Workspace & Organization
- **Folders & subfolders** — collapsible inline folder tree (up to 3 levels) with clean guide lines, active highlights, and per-folder `+` buttons.
- **Drag-and-drop & reordering** — drag files and folders to reorder or move between folders (plus **Move up / Move down** in `...` for keyboard and touch). Your custom order persists across reloads.
- **Library, Recent & Bin** — three clean sidebar tabs to browse your order, jump to recently edited notes with search, or restore / permanently delete from the Recovery Bin.
- **Safe editing** — live autosave, **Undo / Redo**, inline rename (double-click or `F2`), `Alt+N` new note, `Ctrl+S` save, `Ctrl+E` export, unsaved-change prompts, and Undo toasts on delete.
- **Private & offline-first** — no account, no cloud upload. Everything lives locally in your browser's IndexedDB, with full **JSON Backup & Restore** (notes, folders, images, and order).

### Export Options
- **Download PDF** — fast paginated client-side PDF in **A3, A4, A5, Letter, or Legal** (Portrait or Landscape).
- **Print / Save as PDF** — crisp **selectable vector text** straight from your browser's print dialog.
- **PNG / JPEG pages** & **Copy text** — share pages as images or copy clean readable text.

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
